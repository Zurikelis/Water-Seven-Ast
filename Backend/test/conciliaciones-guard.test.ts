import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { crearRutaConciliaciones } from '../src/modules/conciliaciones/conciliaciones.guard.js';
import type { SecurityTx } from '../src/security/repository.js';
import { startFixture, type Fixture } from './helpers-integration.js';

/**
 * Paso 2b: guardia de conciliaciones. Las rutas de este archivo son dobles de prueba registrados
 * solo aquí; las rutas reales llegan con los registradores de lectura y generación.
 */
type Fallo = { code: string } | null;
let fallosLectura: Fallo[] = [];
let fallosGeneracion: Fallo[] = [];
let repetida = false;
let llamadasLectura = 0;
let llamadasGeneracion = 0;

const ajuste = async (tx: SecurityTx, nombre: string) =>
  (await tx.rows<Record<string, string>>(`SHOW ${nombre}`))[0]![nombre];
const lanzar = (fallo: Fallo) => { if (fallo) throw Object.assign(new Error('sql'), fallo); };

const cuerpoGeneracion = z.strictObject({ cuentaId: z.number().int().positive() });
const respuestaLectura = z.object({ registroId: z.string().nullable(), aislamiento: z.string(), ruta: z.string() });
const respuestaGeneracion = z.object({ conciliacionId: z.string(), lockTimeout: z.string() });

let f: Fixture;
beforeAll(async () => {
  f = await startFixture((app, service) => {
    app.register(async api => {
    const ruta = crearRutaConciliaciones(api, service);
    ruta.lectura({
      url: '/conciliaciones/estatica', summary: 'Doble de prueba: ruta estática', response: respuestaLectura,
      work: async ({ tx }) => ({ registroId: null, aislamiento: await ajuste(tx, 'transaction_isolation'), ruta: 'estatica' }),
    });
    ruta.lectura({
      url: '/conciliaciones/:registroId', summary: 'Doble de prueba: lectura', response: respuestaLectura,
      work: async ({ tx, registroId }) => {
        llamadasLectura += 1;
        lanzar(fallosLectura.shift() ?? null);
        return { registroId: registroId ?? null, aislamiento: await ajuste(tx, 'transaction_isolation'), ruta: 'dinamica' };
      },
    });
    ruta.generacion({
      url: '/conciliaciones', summary: 'Doble de prueba: generación', body: cuerpoGeneracion, response: respuestaGeneracion,
      work: async ({ tx }) => {
        llamadasGeneracion += 1;
        lanzar(fallosGeneracion.shift() ?? null);
        return { cabecera: { conciliacionId: '9007199254740993', lockTimeout: await ajuste(tx, 'lock_timeout') }, repetida };
      },
    });
    }, { prefix: '/prueba' });
  });
}, 60000);
beforeEach(async () => {
  await f.reset();
  fallosLectura = []; fallosGeneracion = []; repetida = false; llamadasLectura = 0; llamadasGeneracion = 0;
});
afterAll(async () => { await f?.close(); });

const leer = (url: string, token?: string) =>
  f.app.inject({ method: 'GET', url: `/prueba${url}`, headers: token ? { authorization: `Bearer ${token}` } : {} });
const generar = (token: string, headers: Record<string, string | string[]> = { 'idempotency-key': randomUUID() }, payload: unknown = { cuentaId: 15 }) =>
  f.app.inject({ method: 'POST', url: '/prueba/juntas/1/conciliaciones', headers: { authorization: `Bearer ${token}`, ...headers }, payload: payload as object });

describe('guardia · lectura', () => {
  it('sin token → 401', async () => {
    expect((await leer('/juntas/1/conciliaciones/15')).statusCode).toBe(401);
  });

  it('sin finanzas.ver → 403 y no ejecuta el trabajo', async () => {
    const r = await leer('/juntas/1/conciliaciones/15', await f.token('demo.tesorero'));
    expect(r.statusCode).toBe(403);
    expect(llamadasLectura).toBe(0);
  });

  it('junta ajena → 403', async () => {
    expect((await leer('/juntas/1/conciliaciones/15', await f.token('demo.admin_b'))).statusCode).toBe(403);
  });

  it('cuenta desactivada con sesión abierta → 401 en lectura y generación', async () => {
    const token = await f.token();
    await f.db.query("UPDATE public.usuarios SET estado='inactivo' WHERE usuario='demo.admin_a'");
    expect((await leer('/juntas/1/conciliaciones/15', token)).statusCode).toBe(401);
    expect((await generar(token)).statusCode).toBe(401);
    expect(llamadasLectura + llamadasGeneracion).toBe(0);
  });

  it('sesión revocada → 401', async () => {
    const token = await f.token();
    await f.db.query("UPDATE public.auth_sesiones SET revocada_en=now()");
    expect((await leer('/juntas/1/conciliaciones/15', token)).statusCode).toBe(401);
    expect(llamadasLectura).toBe(0);
  });

  it('rol desactivado → 403 en lectura y generación', async () => {
    const token = await f.token();
    await f.db.query("UPDATE public.roles SET estado='inactivo' WHERE codigo='admin_j1'");
    expect((await leer('/juntas/1/conciliaciones/15', token)).statusCode).toBe(403);
    expect((await generar(token)).statusCode).toBe(403);
    expect(llamadasLectura + llamadasGeneracion).toBe(0);
  });

  it('superadmin puede leer', async () => {
    expect((await leer('/juntas/1/conciliaciones/15', await f.token('demo.root'))).statusCode).toBe(200);
  });

  it.each(['abc', '0', '015', '-1', '9223372036854775808'])('registroId "%s" → 400', async (id) => {
    const r = await leer(`/juntas/1/conciliaciones/${id}`, await f.token());
    expect(r.statusCode).toBe(400);
    expect(llamadasLectura).toBe(0);
  });

  it('registroId mayor que MAX_SAFE_INTEGER llega exacto como texto', async () => {
    const r = await leer('/juntas/1/conciliaciones/9007199254740993', await f.token());
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().registroId).toBe('9007199254740993');
  });

  it('lee en REPEATABLE READ, con no-store', async () => {
    const r = await leer('/juntas/1/conciliaciones/15', await f.token());
    expect(r.json().aislamiento).toBe('repeatable read');
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('la ruta estática no la captura /:registroId', async () => {
    const r = await leer('/juntas/1/conciliaciones/estatica', await f.token());
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json().ruta).toBe('estatica');
  });

  it('40001 una vez → reintenta completo y responde 200', async () => {
    fallosLectura = [{ code: '40001' }];
    const r = await leer('/juntas/1/conciliaciones/15', await f.token());
    expect(r.statusCode, r.body).toBe(200);
    expect(llamadasLectura).toBe(2);
  });

  it('40001 dos veces → 409 LECTURA_EN_CONFLICTO', async () => {
    fallosLectura = [{ code: '40001' }, { code: '40001' }];
    const r = await leer('/juntas/1/conciliaciones/15', await f.token());
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe('LECTURA_EN_CONFLICTO');
    expect(llamadasLectura).toBe(2);
  });
});

describe('guardia · generación', () => {
  it('sin Idempotency-Key → 400', async () => {
    expect((await generar(await f.token(), {})).statusCode).toBe(400);
    expect(llamadasGeneracion).toBe(0);
  });

  it.each([['inválida', 'no-es-uuid'], ['duplicada', [randomUUID(), randomUUID()]]])('Idempotency-Key %s → 400', async (_caso, valor) => {
    expect((await generar(await f.token(), { 'idempotency-key': valor })).statusCode).toBe(400);
    expect(llamadasGeneracion).toBe(0);
  });

  it('sin finanzas.editar → 403', async () => {
    expect((await generar(await f.token('demo.tesorero'))).statusCode).toBe(403);
    expect(llamadasGeneracion).toBe(0);
  });

  it('superadmin → 403 sin ejecutar el trabajo (también cubre el replay)', async () => {
    const r = await generar(await f.token('demo.root'));
    expect(r.statusCode).toBe(403);
    expect(llamadasGeneracion).toBe(0);
  });

  it('cuerpo estricto: "cuentaId" en texto → 400', async () => {
    expect((await generar(await f.token(), undefined, { cuentaId: '15' })).statusCode).toBe(400);
    expect(llamadasGeneracion).toBe(0);
  });

  it('alta nueva → 201 sin cabecera de replay, con lock_timeout de 5 s', async () => {
    const r = await generar(await f.token());
    expect(r.statusCode, r.body).toBe(201);
    expect(r.headers['idempotent-replayed']).toBeUndefined();
    expect(r.json()).toEqual({ conciliacionId: '9007199254740993', lockTimeout: '5s' });
    expect(r.headers['cache-control']).toBe('no-store');
  });

  it('replay (repetida) → 200 con Idempotent-Replayed: true', async () => {
    repetida = true;
    const r = await generar(await f.token());
    expect(r.statusCode, r.body).toBe(200);
    expect(r.headers['idempotent-replayed']).toBe('true');
  });

  it.each(['55P03', '40P01'])('%s → 409 OPERACION_EN_CURSO sin reintento', async (code) => {
    fallosGeneracion = [{ code }];
    const r = await generar(await f.token());
    expect(r.statusCode).toBe(409);
    expect(r.json().error.code).toBe('OPERACION_EN_CURSO');
    expect(llamadasGeneracion).toBe(1);
  });
});
