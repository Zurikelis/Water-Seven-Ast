import type { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { crearCuentaBanco } from './conciliaciones-fixture.js';
import { seedCategorias } from './finanzas-fixture.js';
import { startFixture, type Fixture } from './helpers-integration.js';

const client = await import(new URL('../../Frontend/src/lib/modulos/contratos-conciliaciones.ts', import.meta.url).href);
let f: Fixture;
beforeAll(async () => { f = await startFixture(); await f.reset(); await seedCategorias(f.db as unknown as PGlite); }, 60000);
afterAll(async () => { await f?.close(); });

it('los contratos Frontend aceptan las respuestas reales de la API 028 sin convertir dinero ni bigint', async () => {
  const cuentaId = await crearCuentaBanco(f.db, { juntaId: 1 });
  const token = await f.token();
  const post = await f.app.inject({ method: 'POST', url: '/juntas/1/conciliaciones',
    headers: { authorization: `Bearer ${token}`, 'idempotency-key': randomUUID() },
    payload: { desde: '2025-01-01', hasta: '2025-01-31', origen: { tipo: 'cuenta', cuentaId }, saldosReales: [{ cuentaId, saldoReal: '0.00' }] } });
  expect(post.statusCode, post.body).toBe(201);
  const c = client.cabeceraConciliacionSchema.parse(post.json());
  expect(typeof c.conciliacionId).toBe('string');
  expect(typeof c.saldoFinal).toBe('string');
  for (const [path, schema] of [
    ['/conciliaciones', client.historialConciliacionesRespuestaSchema],
    [`/conciliaciones/${c.conciliacionId}/detalle`, client.detalleConciliacionRespuestaSchema],
    [`/conciliaciones/previa?desde=2025-02-01&hasta=2025-02-28&tipoOrigen=cuenta&cuentaId=${cuentaId}`, client.previaConciliacionRespuestaSchema],
    ['/conciliaciones/reportes?anio=2025', client.reporteConciliacionesRespuestaSchema],
  ] as const) {
    const r = await f.req('GET', '/juntas/1'+path, token);
    expect(() => schema.parse(r.json()), path).not.toThrow();
  }
});
