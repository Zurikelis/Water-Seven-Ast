import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../src/errors/app-error.js';
import { mapearErrorConciliacion } from '../src/modules/conciliaciones/conciliaciones.errores.js';
import { generarConciliacionSql, type ArgsGenerarConciliacion } from '../src/modules/conciliaciones/conciliaciones.generacion.repository.js';
import { registerConciliacionesGeneracion } from '../src/modules/conciliaciones/conciliaciones.generacion.routes.js';
import { crearRutaConciliaciones } from '../src/modules/conciliaciones/conciliaciones.guard.js';
import type { SecurityService } from '../src/security/service.js';
import type { SecurityTx } from '../src/security/repository.js';
import type { CabeceraConciliacion } from '../src/modules/conciliaciones/conciliaciones.contrato.js';
import { startFixture, type Fixture } from './helpers-integration.js';

/**
 * Paso 2c: POST de generación. La función 028 de 9 parámetros aún no está en la referencia de develop,
 * por eso la ruta se prueba con un doble de `generar` que vive solo en este archivo (guía §4.8).
 */
const ID = '9007199254740993';
const cabecera: CabeceraConciliacion = {
  conciliacionId: ID, desde: '2026-10-01', hasta: '2026-10-31',
  origen: { tipo: 'cuenta', cuentaId: 15 }, cuentas: [],
  totalDebe: '1234.50', totalHaber: '0.00', saldoFinal: '1234.50', diferencia: null,
  generadoPor: { primerNombre: 'Prueba', primerApellido: 'Integración', rol: null },
  generadoEn: '2026-11-23T00:00:00Z', estado: 'vigente', cambiosPosteriores: null, reemplazadaPor: null,
};
type Respuesta = { conciliacionId: string; repetida: boolean };
let respuestaGenerar: Respuesta | Error = { conciliacionId: ID, repetida: false };
let argsRecibidos: ArgsGenerarConciliacion[] = [];
let fallarCabecera = false;
let auditoriasVistasEnCabecera: number | null = null;

let f: Fixture;
let service: SecurityService;
beforeAll(async () => {
  f = await startFixture((app, s) => {
    service = s;
    app.register(async api => {
    registerConciliacionesGeneracion(crearRutaConciliaciones(api, s), {
      generar: async (_tx, args) => {
        argsRecibidos.push(args);
        if (respuestaGenerar instanceof Error) throw respuestaGenerar;
        return respuestaGenerar;
      },
      obtenerCabecera: async (tx, juntaId, conciliacionId) => {
        // Si ve la auditoría sin confirmar, comparte la transacción del POST.
        auditoriasVistasEnCabecera = Number((await tx.rows<{ n: string }>(
          "SELECT count(*)::text AS n FROM public.bitacora WHERE accion='CREAR_CONCILIACION' AND registro_id=$1::bigint", [conciliacionId]))[0]!.n);
        if (fallarCabecera) throw new AppError('NOT_FOUND', 'Conciliación no encontrada');
        return { ...cabecera, conciliacionId };
      },
    });
    }, { prefix: '/prueba' });
  });
}, 60000);
beforeEach(async () => {
  await f.reset();
  respuestaGenerar = { conciliacionId: ID, repetida: false };
  argsRecibidos = []; fallarCabecera = false; auditoriasVistasEnCabecera = null;
});
afterAll(async () => { await f?.close(); });

const cuerpo = (extra: Record<string, unknown> = {}) => ({
  desde: '2026-10-01', hasta: '2026-10-31', origen: { tipo: 'cuenta', cuentaId: 15 },
  saldosReales: [{ cuentaId: 15, saldoReal: '1234.50' }], ...extra,
});
const generar = async (usuario = 'demo.admin_a', payload: object = cuerpo(), clave = randomUUID()) =>
  f.app.inject({ method: 'POST', url: '/prueba/juntas/1/conciliaciones', payload,
    headers: { authorization: `Bearer ${await f.token(usuario)}`, 'idempotency-key': clave } });
const auditorias = async () => (await f.db.query<{ id: string; detalle: Record<string, unknown> }>(
  "SELECT registro_id::text AS id, detalle FROM public.bitacora WHERE accion='CREAR_CONCILIACION'")).rows;

describe('generarConciliacionSql · firma 028 de 9 parámetros', () => {
  it('envía los 9 argumentos parametrizados y con montos en texto', async () => {
    let consulta = '';
    let valores: unknown[] = [];
    const tx = { rows: async (q: string, a: unknown[]) => { consulta = q; valores = a; return [{ conciliacionId: ID, repetida: true }]; } } as unknown as SecurityTx;
    const clave = randomUUID();
    const r = await generarConciliacionSql(tx, { juntaId: 1, usuarioId: 2, desde: '2026-10-01', hasta: '2026-10-31',
      cuentaId: null, banco: 'Banco X', saldosReales: [{ cuentaId: 15, saldoReal: '1234.50' }], reemplazaId: '11', claveIdempotencia: clave });
    expect(consulta).toMatch(/fn_generar_conciliacion\(\$1::integer, ?\$2::integer, ?\$3::date, ?\$4::date, ?\$5::integer, ?\$6::varchar, ?\$7::jsonb, ?\$8::bigint, ?\$9::uuid\)/);
    expect(valores).toEqual([1, 2, '2026-10-01', '2026-10-31', null, 'Banco X', '[{"cuentaId":15,"saldoReal":"1234.50","nota":null}]', '11', clave]);
    expect(r).toEqual({ conciliacionId: ID, repetida: true });
  });
});

describe('mapearErrorConciliacion · errores reales de PostgreSQL', () => {
  const errorReal = async (codigo: string, detalle: string | null) => service.withActor(
    await service.identity(await f.token()),
    (tx) => tx.rows(`DO $$ BEGIN RAISE EXCEPTION 'mensaje interno 0801-1999-00001' USING ERRCODE = '${codigo}'${detalle === null ? '' : `, DETAIL = '${detalle}'`}; END $$`),
  ).catch((e: unknown) => e);
  const mapear = (error: unknown) => { try { mapearErrorConciliacion(error); } catch (e) { return e; } return undefined; };

  it('CO006 conserva pagoIds exactos como texto, sin el mensaje del SQL', async () => {
    const e = mapear(await errorReal('CO006', '{"pagoIds":[9007199254740993,5]}')) as AppError;
    expect(e).toMatchObject({ code: 'CONCILIACION_PAGOS_PENDIENTES', statusCode: 409, details: { pagoIds: ['9007199254740993', '5'] } });
    expect(e.message).not.toContain('0801');
  });

  it('CO010 expone vigenteId en texto', async () => {
    expect(mapear(await errorReal('CO010', '{"vigenteId":10}'))).toMatchObject({ code: 'CONCILIACION_REQUIERE_REEMPLAZO', details: { vigenteId: '10' } });
  });

  it('CO002 deja solo las claves de la lista blanca', async () => {
    const e = mapear(await errorReal('CO002', '{"cuentaId":15,"motivo":"hueco","desde":"2026-09-01"}')) as AppError;
    expect(e).toMatchObject({ code: 'CONCILIACION_SIN_CONTINUIDAD' });
    expect(e.details).toEqual({ motivo: 'hueco' });
  });

  it.each([['sin DETAIL', null], ['DETAIL no JSON', 'texto libre'], ['DETAIL sin claves permitidas', '{"banco":"X"}']])('%s → sin details', async (_c, detalle) => {
    const e = mapear(await errorReal('CO004', detalle)) as AppError;
    expect(e).toMatchObject({ code: 'CONCILIACION_SALDOS_INVALIDOS', statusCode: 400 });
    expect(e.details).toBeUndefined();
  });

  it('CO008 → FORBIDDEN', async () => {
    expect(mapear(await errorReal('CO008', null))).toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
  });

  it('un error que no es CO se relanza tal cual', async () => {
    const original = await errorReal('22012', null);
    expect(mapear(original)).toBe(original);
  });
});

describe('POST /juntas/:juntaId/conciliaciones', () => {
  it('alta nueva → 201, una auditoría sin montos, en la misma transacción que la cabecera', async () => {
    const clave = randomUUID();
    const r = await generar('demo.admin_a', cuerpo(), clave);
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json()).toEqual(cabecera);
    expect(auditoriasVistasEnCabecera).toBe(1);
    const filas = await auditorias();
    expect(filas).toHaveLength(1);
    expect(filas[0]!.id).toBe(ID);
    expect(filas[0]!.detalle).toEqual({ desde: '2026-10-01', hasta: '2026-10-31', cuentas: 1, reemplazaId: null, module: 'finanzas' });
    expect(JSON.stringify(filas[0]!.detalle)).not.toContain('1234.50');
    expect(argsRecibidos[0]).toMatchObject({ juntaId: 1, cuentaId: 15, banco: null, reemplazaId: null, claveIdempotencia: clave,
      saldosReales: [{ cuentaId: 15, saldoReal: '1234.50' }] });
  });

  it('origen banco envía banco y cuentaId null', async () => {
    const r = await generar('demo.admin_a', cuerpo({ origen: { tipo: 'banco', banco: 'Banco X' }, reemplazaId: '10' }));
    expect(r.statusCode, r.body).toBe(201);
    expect(argsRecibidos[0]).toMatchObject({ cuentaId: null, banco: 'Banco X', reemplazaId: '10' });
  });

  it('replay (repetida) → 200 con Idempotent-Replayed y sin auditoría nueva', async () => {
    respuestaGenerar = { conciliacionId: ID, repetida: true };
    const r = await generar();
    expect(r.statusCode, r.body).toBe(200);
    expect(r.headers['idempotent-replayed']).toBe('true');
    expect(await auditorias()).toHaveLength(0);
  });

  it('error CO del SQL → HTTP seguro y sin auditoría', async () => {
    respuestaGenerar = Object.assign(new Error('Hay 1 pago(s) pendiente(s)'), { code: 'CO006', detail: '{"pagoIds":[7]}' });
    const r = await generar();
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toMatchObject({ code: 'CONCILIACION_PAGOS_PENDIENTES', details: { pagoIds: ['7'] } });
    expect(r.body).not.toContain('pendiente(s)');
    expect(await auditorias()).toHaveLength(0);
  });

  it('si falla obtenerCabecera después de auditar, se revierte la auditoría (V7)', async () => {
    fallarCabecera = true;
    const r = await generar();
    expect(r.statusCode).toBe(404);
    expect(auditoriasVistasEnCabecera).toBe(1);
    expect(await auditorias()).toHaveLength(0);
  });

  it('superadmin → 403 sin llamar a la función', async () => {
    expect((await generar('demo.root')).statusCode).toBe(403);
    expect(argsRecibidos).toHaveLength(0);
  });

  it('cuerpo con campos de versiones antiguas (cuentaIds, pendientes) → 400', async () => {
    const r = await generar('demo.admin_a', { ...cuerpo(), cuentaIds: [15], pendientes: 'dejar_fuera' });
    expect(r.statusCode).toBe(400);
    expect(argsRecibidos).toHaveLength(0);
  });
});

describe('OpenAPI · POST /juntas/{juntaId}/conciliaciones', () => {
  it('documenta seguridad, cabecera obligatoria, cuerpo estricto y respuestas', async () => {
    const spec = (await f.app.inject('/docs/json')).json();
    const post = spec.paths['/prueba/juntas/{juntaId}/conciliaciones']?.post;
    expect(post, 'ruta publicada en OpenAPI').toBeDefined();
    expect(post.tags).toEqual(['Conciliaciones']);
    expect(post.security).toEqual([{ bearerAuth: [] }]);
    const clave = post.parameters.find((p: { in: string; name: string }) => p.in === 'header' && p.name === 'idempotency-key');
    expect(clave).toMatchObject({ required: true, schema: { format: 'uuid' } });
    expect(post.requestBody.required).toBe(true);
    expect(post.requestBody.content['application/json'].schema.additionalProperties).toBe(false);
    for (const codigo of ['200', '201', '400', '401', '403', '404', '409']) expect(post.responses[codigo], codigo).toBeDefined();
  });
});

// Los recorridos reales de SQL 028 viven en conciliaciones-sql-integration.test.ts.
