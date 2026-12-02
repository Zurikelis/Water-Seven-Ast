import { afterAll, beforeAll, expect, it } from 'vitest';
import { startFixture, seedOperacion, type Fixture } from './helpers-integration.js';
let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
afterAll(async () => { await f?.close(); });
it('V10,V25: helper reconstruye y reinicia PostgreSQL embebido sin conservar datos de otra prueba', async () => {
  await f.reset();
  const access = await f.token();
  await f.req('GET', '/juntas/1/sectores', access);
  const ids = await seedOperacion(f.db);
  expect(ids.generalId).toBeGreaterThan(0);
  expect(ids.terceraEdadId).not.toBe(ids.generalId);
  expect(ids.sectorId).toBeGreaterThan(0);
  await f.reset();
  const fresh = await f.token();
  expect((await f.req('GET', '/juntas/1/sectores', fresh)).json()).toEqual([]);
  await f.req('GET', '/juntas/2/sectores', fresh, undefined, 403);
});