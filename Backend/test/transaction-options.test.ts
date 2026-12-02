import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SecurityRepository, type SecurityTx, type SqlPool } from '../src/security/repository.js';
import type { SecurityService } from '../src/security/service.js';
import { startFixture, type Fixture } from './helpers-integration.js';

/** Paso 2a de conciliaciones: opciones de transacción y auditoría con id bigint en texto (guía §4.7). */
let f: Fixture;
let service: SecurityService;
beforeAll(async () => { f = await startFixture((_app, s) => { service = s; }); }, 60000);
beforeEach(async () => { await f.reset(); });
afterAll(async () => { await f?.close(); });

async function identidad() {
  return service.identity(await f.token());
}
const mostrar = async (tx: SecurityTx, ajuste: string) =>
  (await tx.rows<Record<string, string>>(`SHOW ${ajuste}`))[0]![ajuste];

/** Pool falso: registra cada consulta y lanza `error` en la consulta de trabajo. */
function poolFalso(error?: unknown) {
  const consultas: string[] = [];
  let conexiones = 0;
  const pool: SqlPool = {
    query: async () => ({ rows: [] }),
    connect: async () => {
      conexiones += 1;
      return { release() {}, query: async (sql: string) => {
        consultas.push(sql);
        if (sql === 'TRABAJO' && error) throw error;
        return { rows: [] };
      } };
    },
  };
  return { pool, consultas, conexiones: () => conexiones };
}

describe('transaction · opciones', () => {
  it('sin opciones conserva READ COMMITTED y el lock_timeout por defecto', async () => {
    const valores = await service.withActor(await identidad(), async (tx) =>
      [await mostrar(tx, 'transaction_isolation'), await mostrar(tx, 'lock_timeout')]);
    expect(valores).toEqual(['read committed', '0']);
  });

  it('repeatable_read se aplica desde el inicio de la transacción', async () => {
    const nivel = await service.withActor(await identidad(), (tx) => mostrar(tx, 'transaction_isolation'),
      false, { isolation: 'repeatable_read' });
    expect(nivel).toBe('repeatable read');
  });

  it('lockTimeoutMs vale solo dentro de su transacción', async () => {
    const dentro = await service.withActor(await identidad(), (tx) => mostrar(tx, 'lock_timeout'), false, { lockTimeoutMs: 5000 });
    const despues = await service.withActor(await identidad(), (tx) => mostrar(tx, 'lock_timeout'));
    expect(dentro).toBe('5s');
    expect(despues).toBe('0');
  });

  it.each([0, -1, 1.5, Number.NaN, 60001])('lockTimeoutMs inválido (%s) falla antes de abrir conexión', async (valor) => {
    const falso = poolFalso();
    await expect(new SecurityRepository(falso.pool).transaction(async () => 'x', { lockTimeoutMs: valor }))
      .rejects.toThrow(/lockTimeoutMs/);
    expect(falso.conexiones()).toBe(0);
  });

  it('withActor con opciones conserva el 409 con details.campo de duplicados', async () => {
    const id = await identidad();
    const error = await service.withActor(id, (tx) => tx.rows(
      "INSERT INTO public.usuarios (junta_id,dni,usuario,correo,contrasena_hash,primer_nombre,primer_apellido) SELECT junta_id,dni,usuario,correo,contrasena_hash,primer_nombre,primer_apellido FROM public.usuarios LIMIT 1"),
    false, { isolation: 'repeatable_read' }).catch((e: unknown) => e);
    expect(error).toMatchObject({ statusCode: 409 });
    expect((error as { details?: { campo?: string } }).details?.campo).toBeTypeOf('string');
  });

  it.each([
    ['serialización', { code: '40001' }],
    ['lock_timeout', { code: '55P03' }],
    ['regla del DBA', { code: 'CO001' }],
  ])('deja pasar sin convertir el error de %s', async (_nombre, propiedades) => {
    const original = Object.assign(new Error('sql'), propiedades);
    const falso = poolFalso(original);
    await expect(new SecurityRepository(falso.pool).transaction((tx) => tx.rows('TRABAJO'))).rejects.toBe(original);
    expect(falso.consultas.at(-1)).toBe('ROLLBACK');
  });
});

describe('SecurityTx.audit · registroId bigint en texto', () => {
  it('guarda exactamente un id mayor que MAX_SAFE_INTEGER', async () => {
    await service.withActor(await identidad(), (tx, actor) =>
      tx.audit(actor.id, actor.juntaId, 'PRUEBA_BIGINT', 'conciliaciones', '9007199254740993', {}, 'finanzas'));
    const fila = (await f.db.query<{ id: string }>(
      "SELECT registro_id::text AS id FROM public.bitacora WHERE accion='PRUEBA_BIGINT'")).rows[0];
    expect(fila?.id).toBe('9007199254740993');
  });

  it('sigue aceptando ids numéricos como antes', async () => {
    await service.withActor(await identidad(), (tx, actor) =>
      tx.audit(actor.id, actor.juntaId, 'PRUEBA_NUMERO', 'conciliaciones', 15, {}, 'finanzas'));
    const fila = (await f.db.query<{ id: string }>(
      "SELECT registro_id::text AS id FROM public.bitacora WHERE accion='PRUEBA_NUMERO'")).rows[0];
    expect(fila?.id).toBe('15');
  });

  it.each(['abc', '0', '-5', '015', '9223372036854775808', ''])('rechaza "%s" antes de escribir', async (valor) => {
    const error = await service.withActor(await identidad(), (tx, actor) =>
      tx.audit(actor.id, actor.juntaId, 'PRUEBA_INVALIDA', 'conciliaciones', valor, {}, 'finanzas')).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/registroId/);
    const filas = (await f.db.query("SELECT 1 FROM public.bitacora WHERE accion='PRUEBA_INVALIDA'")).rows;
    expect(filas).toHaveLength(0);
  });
});
