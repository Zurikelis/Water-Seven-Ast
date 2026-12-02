import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { conflictoDuplicado, mensajeDuplicadoGenerico, restriccionesConCampo } from '../src/errors/duplicados.js';
import { SecurityRepository, type SqlPool } from '../src/security/repository.js';
import { abonadoBody, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

/** B2 (QA M-09): 409 de duplicado con details.campo solo en operaciones autenticadas; rutas públicas genéricas. */
describe('B2 · mapeo de restricciones únicas', () => {
  it('cada restricción del diccionario existe en la referencia DBA development', () => {
    const schema = readFileSync(new URL('../src/db/generated-development/schema.ts', import.meta.url), 'utf8');
    for (const nombre of restriccionesConCampo) expect(schema, nombre).toContain(`"${nombre}"`);
  });

  it('con detalle: mensaje y campo; restricción desconocida: genérico sin details', () => {
    expect(conflictoDuplicado('ux_usuarios_correo_norm', true)).toMatchObject({ statusCode: 409, details: { campo: 'email' } });
    expect(conflictoDuplicado('ux_pagos_recibo', true)).toMatchObject({ details: { campo: 'numeroRecibo' } });
    const desconocida = conflictoDuplicado('zz_inventada', true);
    expect(desconocida.message).toBe(mensajeDuplicadoGenerico);
    expect(desconocida.details).toBeUndefined();
  });

  it('sin detalle (rutas públicas): respuestas idénticas a las previas, nunca details', () => {
    for (const nombre of ['ux_usuarios_correo_norm', 'ux_usuarios_usuario_norm', 'uq_roles_junta_codigo', undefined]) {
      const error = conflictoDuplicado(nombre, false);
      expect(error.message).toBe(mensajeDuplicadoGenerico);
      expect(error.details).toBeUndefined();
    }
    expect(conflictoDuplicado('ux_usuarios_dni', false).details).toBeUndefined();
  });

  it('transaction solo detalla cuando withActor lo pide', async () => {
    const pool: SqlPool = {
      query: async () => ({ rows: [] }),
      connect: async () => ({ release() {}, query: async (sql: string) => {
        if (sql === 'BEGIN' || sql === 'ROLLBACK') return { rows: [] };
        throw Object.assign(new Error('duplicate'), { code: '23505', constraint: 'ux_usuarios_correo_norm' });
      } }),
    };
    const repository = new SecurityRepository(pool);
    const work = (tx: { rows: (q: string) => Promise<unknown> }) => tx.rows('INSERT');
    await expect(repository.transaction(work)).rejects.toMatchObject({ message: mensajeDuplicadoGenerico, details: undefined });
    await expect(repository.transaction(work, { detalleDuplicado: true })).rejects.toMatchObject({ details: { campo: 'email' } });
  });
});

describe('B2 · HTTP autenticado', () => {
  let f: Fixture;
  let ids: SeedIds;
  beforeAll(async () => { f = await startFixture(); }, 60000);
  beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
  afterAll(async () => { await f?.close(); });

  const nuevaCuenta = (overrides: Record<string, unknown>) => ({ dni: '0801200000777', username: 'cuenta.nueva', email: 'cuenta.nueva@example.test',
    firstName: 'Cuenta', lastName: 'Nueva', password: 'Temporal.Duplicado.2026!', roleIds: [3], ...overrides });

  it('alta de cuenta: usuario (mayúsculas y espacios), correo y DNI duplicados → 409 con su campo y sin auditoría', async () => {
    const admin = await f.token();
    const existente = (await f.db.query<{ dni: string }>("SELECT dni FROM usuarios WHERE usuario='demo.tesorero'")).rows[0]!;
    const casos: [Record<string, unknown>, string][] = [
      [{ username: ' DEMO.Tesorero ' }, 'username'],
      [{ email: 'Demo.Tesorero@Example.test' }, 'email'],
      [{ dni: existente.dni }, 'dni'],
    ];
    for (const [overrides, campo] of casos) {
      const response = await f.req('POST', '/juntas/1/usuarios', admin, nuevaCuenta(overrides), 409);
      expect(response.json().error, campo).toMatchObject({ code: 'CONFLICT', details: { campo } });
    }
    expect((await f.db.query("SELECT 1 FROM bitacora WHERE accion='CREAR_USUARIO'")).rows).toEqual([]);
  });

  it('edición de cuenta con correo de otra cuenta → 409 email', async () => {
    const admin = await f.token();
    const id = (await f.req('POST', '/juntas/1/usuarios', admin, nuevaCuenta({}), 201)).json().id as number;
    const response = await f.req('PATCH', `/juntas/1/usuarios/${id}`, admin, { email: 'demo.tesorero@example.test' }, 409);
    expect(response.json().error.details).toEqual({ campo: 'email' });
  });

  it('código de rol y DNI de abonado repetidos → 409 con su campo', async () => {
    const admin = await f.token();
    expect((await f.req('POST', '/roles', admin, { juntaId: 1, code: 'tesorero_j1', name: 'Repetido' }, 409)).json().error.details).toEqual({ campo: 'code' });
    const primero = (await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids), 201)).json();
    const dni = (await f.db.query<{ dni: string }>('SELECT dni FROM abonados WHERE abonado_id=$1', [primero.abonadoId])).rows[0]!.dni;
    expect((await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids, { dni }), 409)).json().error.details).toEqual({ campo: 'dni' });
  });
});
