import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';

let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); });
afterAll(async () => { await f?.close(); });

it('montaje real: historial y resumen de la junta vacía', async () => {
  const r = await f.req('GET', '/juntas/1/conciliaciones', await f.token());
  expect(r.json()).toEqual({ items: [], total: 0, resumen: {
    ultimoCierre: null, mesesConciliados: 0, mesesConHuecos: [], diferenciaAcumulada: '0.00', porRevisar: 0,
  } });
  expect(r.headers['cache-control']).toBe('no-store');
});

it('montaje real: sin sesión, sin permiso y otra junta se rechazan', async () => {
  expect((await f.app.inject('/juntas/1/conciliaciones')).statusCode).toBe(401);
  await f.req('GET', '/juntas/1/conciliaciones', await f.token('demo.tesorero'), undefined, 403);
  await f.req('GET', '/juntas/2/conciliaciones', await f.token(), undefined, 403);
});

it('montaje real: bigint textual inexistente devuelve 404 y uno fuera de rango devuelve 400', async () => {
  const token = await f.token();
  await f.req('GET', '/juntas/1/conciliaciones/9007199254740993', token, undefined, 404);
  await f.req('GET', '/juntas/1/conciliaciones/9223372036854775808', token, undefined, 400);
});

it('montaje real: superadmin no genera y el POST exige UUID', async () => {
  const payload = { desde: '2025-01-01', hasta: '2025-01-31', origen: { tipo: 'cuenta', cuentaId: 1 },
    saldosReales: [{ cuentaId: 1, saldoReal: '0.00' }] };
  const r = await f.app.inject({ method: 'POST', url: '/juntas/1/conciliaciones', payload,
    headers: { authorization: `Bearer ${await f.token('demo.root')}`, 'idempotency-key': randomUUID() } });
  expect(r.statusCode, r.body).toBe(403);
  const sinClave = await f.app.inject({ method: 'POST', url: '/juntas/1/conciliaciones', payload,
    headers: { authorization: `Bearer ${await f.token()}` } });
  expect(sinClave.statusCode, sinClave.body).toBe(400);
});

it('OpenAPI del servidor publica GET y POST de conciliaciones con seguridad', async () => {
  const spec = (await f.app.inject('/docs/json')).json();
  const paths = spec.paths;
  const base = '/juntas/{juntaId}/conciliaciones';
  for (const path of [base, `${base}/previa`, `${base}/reportes`, `${base}/{registroId}`, `${base}/{registroId}/detalle`]) {
    expect(paths[path]?.get?.security, path).toEqual([{ bearerAuth: [] }]);
  }
  expect(paths[base]?.post?.security).toEqual([{ bearerAuth: [] }]);
});
