import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import type { FastifyInstance, HTTPMethods } from 'fastify';
import { initializeDevelopmentFixture, seedDevelopmentFixture } from '../scripts/development-fixture.js';
import { poolDePruebas } from './pg-tipos.js';
import { buildApp } from '../src/app.js';
import { SecurityRepository } from '../src/security/repository.js';
import { SecurityService } from '../src/security/service.js';
import { hashPassword } from '../src/security/crypto.js';
import { reiniciarDatosDePrueba, testConfig } from './helpers.js';
import { pagarDeuda, seedConexion } from './cobros-fixture.js';

let db: PGlite, app: FastifyInstance, hash: string;
const password = 'Temporal.segura.2026!';
beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } }); await initializeDevelopmentFixture(db); hash = await hashPassword(password);
  const service = await SecurityService.create(new SecurityRepository(poolDePruebas(db)), 'testing-secret-with-at-least-thirty-two-bytes', { async sendReset() {} });
  app = await buildApp(testConfig(), { security: { service, secureCookie: false, sameSite: 'lax', allowedOrigins: ['http://localhost:5173'], rateLimitMax: 1000 } });
  await app.ready();
}, 60000);
beforeEach(async () => { await reiniciarDatosDePrueba(db); await seedDevelopmentFixture(db, hash); });
afterAll(async () => { await app?.close(); await db?.close(); });

async function token(user = 'demo.admin_a') {
  const r = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: user, password } });
  expect(r.statusCode, r.body).toBe(200); return r.json().accessToken as string;
}
async function req(method: HTTPMethods, url: string, access: string, payload?: object, status = 200) {
  const response = await app.inject({ method, url, headers: { authorization: `Bearer ${access}` }, ...(payload ? { payload } : {}) });
  expect(response.statusCode, response.body).toBe(status); return response;
}

it('morosos: aislamiento, resumen sin filtros, DNI enmascarado y paginación', async () => {
  const a = await token();
  await seedConexion(db, { juntaId: 1, codigo: 'A-1', mesesVencidos: 3, dni: '0801199012345' });
  await seedConexion(db, { juntaId: 1, codigo: 'A-2', mesesVencidos: 1 });
  await seedConexion(db, { juntaId: 2, codigo: 'B-1', mesesVencidos: 5 });
  const r = (await req('GET', '/juntas/1/morosos', a)).json();
  expect(r.total).toBe(2);
  expect(r.items.map((i: { codigo: string }) => i.codigo)).toEqual(['A-1', 'A-2']);
  expect(r.items[0]).toMatchObject({ dni: '0801-••••-•••••', deudaTotal: '300.00', deudaOtros: '0.00', mesesAdeudados: 3, umbralMeses: 3, candidataSuspension: true, sector: 'Centro', calle: null });
  expect(r.resumen).toEqual({ conexiones: 2, deudaTotal: '400.00', candidatas: 1 });
  const filtrado = (await req('GET', '/juntas/1/morosos?candidataSuspension=true', a)).json();
  expect(filtrado.total).toBe(1);
  expect(filtrado.resumen).toEqual(r.resumen);
  expect((await req('GET', '/juntas/1/morosos?q=a-2', a)).json().items.map((i: { codigo: string }) => i.codigo)).toEqual(['A-2']);
  expect((await req('GET', '/juntas/1/morosos?limit=1', a)).json()).toMatchObject({ total: 2, items: [{ codigo: 'A-1' }] });
  expect((await req('GET', '/juntas/1/morosos?offset=10', a)).json()).toMatchObject({ items: [], total: 2 });
  expect((await req('GET', '/juntas/1/morosos?q=%25', a)).json().total).toBe(0);
  expect((await req('GET', '/juntas/1/morosos?q=_', a)).json().total).toBe(0);
});

it('morosos: filtro por sector de la junta; sector ajeno → 404', async () => {
  const a = await token();
  const norte = await seedConexion(db, { juntaId: 1, sector: 'Norte', codigo: 'A-1', mesesVencidos: 2 });
  await seedConexion(db, { juntaId: 1, sector: 'Sur', codigo: 'A-2', mesesVencidos: 2 });
  const ajeno = await seedConexion(db, { juntaId: 2, sector: 'Otro', codigo: 'B-1', mesesVencidos: 2 });
  expect((await req('GET', `/juntas/1/morosos?sectorId=${norte.sectorId}`, a)).json()).toMatchObject({ total: 1, items: [{ codigo: 'A-1' }] });
  await req('GET', `/juntas/1/morosos?sectorId=${ajeno.sectorId}`, a, undefined, 404);
});

it('morosos: negativas', async () => {
  expect((await app.inject('/juntas/1/morosos')).statusCode).toBe(401);
  await req('GET', '/juntas/1/morosos', await token('demo.tesorero'), undefined, 403);
  const a = await token();
  await req('GET', '/juntas/2/morosos', a, undefined, 403);
  await req('GET', '/juntas/1/morosos?limit=500', a, undefined, 400);
  await req('GET', '/juntas/1/morosos?otro=1', a, undefined, 400);
});

it('suspensiones: historial abiertas/cerradas con los POST de operación', async () => {
  const a = await token();
  const { conexionId } = await seedConexion(db, { juntaId: 1, codigo: 'A-1', mesesVencidos: 3 });
  const s = (await req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, a, {})).json();
  const h = (await req('GET', '/juntas/1/suspensiones?abiertas=true', a)).json();
  expect(h).toMatchObject({ total: 1, items: [{ suspensionId: s.suspensionId, conexionId, conexionCodigo: 'A-1', mesesAdeudados: 3, fechaReconexion: null, usuarioId: 2, usuarioReconexionId: null, cargoReconexionId: null, motivo: 'Mora de 3 meses' }] });
  expect(h.items[0].fechaSuspension).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect((await req('GET', '/juntas/1/suspensiones?abiertas=false', a)).json()).toEqual({ items: [], total: 0 });
  await pagarDeuda(db, conexionId);
  expect((await req('POST', `/juntas/1/conexiones/${conexionId}/reconexion`, a)).json().reconectada).toBe(true);
  const cerradas = (await req('GET', '/juntas/1/suspensiones?abiertas=false', a)).json();
  expect(cerradas).toMatchObject({ total: 1, items: [{ suspensionId: s.suspensionId, usuarioReconexionId: 2 }] });
  expect(cerradas.items[0].fechaReconexion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect((await req('GET', `/juntas/1/suspensiones?conexionId=${conexionId}&limit=1`, a)).json().total).toBe(1);
});

it('suspensiones: aislamiento y negativas', async () => {
  const ajena = await seedConexion(db, { juntaId: 2, codigo: 'B-1', mesesVencidos: 3 });
  await req('POST', `/juntas/2/conexiones/${ajena.conexionId}/suspension`, await token('demo.admin_b'), {});
  expect((await app.inject('/juntas/1/suspensiones')).statusCode).toBe(401);
  await req('GET', '/juntas/1/suspensiones', await token('demo.tesorero'), undefined, 403);
  const a = await token();
  await req('GET', '/juntas/2/suspensiones', a, undefined, 403);
  expect((await req('GET', '/juntas/1/suspensiones', a)).json()).toEqual({ items: [], total: 0 });
  expect((await req('GET', `/juntas/1/suspensiones?conexionId=${ajena.conexionId}`, a)).json()).toEqual({ items: [], total: 0 });
  await req('GET', '/juntas/1/suspensiones?abiertas=si', a, undefined, 400);
  await req('GET', '/juntas/1/suspensiones?otro=1', a, undefined, 400);
});

it('cobros: OpenAPI publica las 2 lecturas y la suspensión sigue siendo una sola ruta (la de operación)', async () => {
  const spec = (await app.inject('/docs/json')).json();
  expect(spec.paths['/juntas/{juntaId}/morosos'].get.security).toEqual([{ bearerAuth: [] }]);
  expect(spec.paths['/juntas/{juntaId}/morosos'].get.tags).toEqual(['Cobros']);
  expect(spec.paths['/juntas/{juntaId}/suspensiones'].get.tags).toEqual(['Cobros']);
  expect(Object.keys(spec.paths).filter(p => p.endsWith('/suspension'))).toEqual(['/juntas/{juntaId}/conexiones/{registroId}/suspension']);
  const r = await app.inject('/juntas/1/no-existe');
  expect(r.statusCode).toBe(404);
  expect(r.json().error.message.startsWith('Ruta no encontrada:')).toBe(true);
});

it('revisión: q no permite adivinar el DNI por prefijo; solo coincide el DNI exacto', async () => {
  const a = await token();
  await seedConexion(db, { juntaId: 1, codigo: 'A-1', mesesVencidos: 3, dni: '0801199012345' });
  expect((await req('GET', '/juntas/1/morosos?q=0801', a)).json().total).toBe(0);
  expect((await req('GET', '/juntas/1/morosos?q=08011990', a)).json().total).toBe(0);
  expect((await req('GET', '/juntas/1/morosos?q=0801199012345', a)).json().total).toBe(1);
});
