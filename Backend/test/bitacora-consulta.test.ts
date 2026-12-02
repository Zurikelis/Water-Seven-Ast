import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { startFixture, type Fixture } from './helpers-integration.js';

let f: Fixture;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); });
afterAll(async () => { await f?.close(); });
async function seed() {
  await f.db.exec(`INSERT INTO bitacora(junta_id,usuario_id,accion,tabla,registro_id,fecha,detalle) VALUES
    (1,2,'T2_A','pagos',9007199254740993,'2026-01-01T10:00:00-06:00','{"token":"privado","module":"cobros","fields":["estado"]}'),
    (1,2,'T2_B','pagos',9007199254740993,'2026-01-02T10:00:00-06:00','{"monto":"privado"}'),
    (1,1,'T2_A','pagos',7,'2026-01-03T10:00:00-06:00',null),
    (1,null,'T2_A','pagos',8,'2026-01-04T10:00:00-06:00','{}'),
    (1,2,'T2_A','movimientos',9007199254740993,'2026-01-05T10:00:00-06:00','{"module":"finanzas"}'),
    (2,1,'T2_A','pagos',9,'2026-01-06T10:00:00-06:00','{}'),
    (1,2,'T2_A','externa',10,'2026-01-07T10:00:00-06:00','{"module":false}');`);
}
it('conserva el array, combina filtros y consulta bigint sin redondear; detalle seguro', async () => {
  await seed(); const a = await f.token();
  const rows = (await f.req('GET', '/juntas/1/bitacora?usuarioId=2&tabla=pagos&registroId=9007199254740993&modulo=cobros&desde=2026-01-01T00:00:00-06:00&hasta=2026-01-02T23:59:59-06:00', a)).json();
  expect(rows).toHaveLength(2);
  expect(rows.map((r: { accion: string }) => r.accion)).toEqual(['T2_B', 'T2_A']);
  expect(rows[0].registroId).toBe('9007199254740993');
  expect(rows[1].detalle).toEqual({ module: 'cobros', fields: ['estado'] });
  expect(JSON.stringify(rows)).not.toMatch(/privado|token|monto/);
  expect((await f.req('GET', '/juntas/1/bitacora?tabla=pagos&accion=T2_A&limit=1&offset=1', a)).json()).toHaveLength(1);
});
it('clasifica módulo histórico, nulo y desconocido usando el mismo filtro', async () => {
  await seed(); const a = await f.token();
  expect((await f.req('GET', '/juntas/1/bitacora?modulo=cobros', a)).json()).toHaveLength(4);
  expect((await f.req('GET', '/juntas/1/bitacora?modulo=sin_clasificar', a)).json()).toHaveLength(1);
  expect((await f.req('GET', '/juntas/1/bitacora?modulo=no_existe', a)).json()).toEqual([]);
});
it('resumen filtrado cuenta actores, sistema y fechas; pagina actores sin perder totales', async () => {
  await seed(); const a = await f.token();
  const resumen = (await f.req('GET', '/juntas/1/bitacora/resumen?tabla=pagos', a)).json();
  expect(resumen).toMatchObject({ totalEventos: 4, totalActores: 3, porActor: [
    { usuarioId: 2, eventos: 2 }, { usuarioId: 1, eventos: 1 }, { usuarioId: null, eventos: 1 },
  ] });
  expect(Date.parse(resumen.porActor[0].primeraActividad)).toBe(Date.parse('2026-01-01T10:00:00-06:00'));
  expect(Date.parse(resumen.porActor[0].ultimaActividad)).toBe(Date.parse('2026-01-02T10:00:00-06:00'));
  expect((await f.req('GET', '/juntas/1/bitacora/resumen?tabla=pagos&limit=1&offset=30', a)).json())
    .toEqual({ totalEventos: 4, totalActores: 3, porActor: [] });
  expect((await f.req('GET', '/juntas/1/bitacora/resumen?modulo=sin_clasificar', a)).json().totalEventos).toBe(1);
  expect((await f.req('GET', '/juntas/1/bitacora/resumen?tabla=ausente', a)).json())
    .toEqual({ totalEventos: 0, totalActores: 0, porActor: [] });
});
it('rechaza filtros inválidos en lista y resumen', async () => {
  const a = await f.token();
  for (const base of ['/juntas/1/bitacora', '/juntas/1/bitacora/resumen']) {
    for (const query of ['registroId=9223372036854775808', 'registroId=1.5', 'registroId=-1', 'limit=101', 'offset=-1', 'modulo=', 'desde=2026-02-02T00:00:00Z&hasta=2026-01-01T00:00:00Z'])
      await f.req('GET', `${base}?${query}`, a, undefined, 400);
  }
});
it('lista y resumen respetan sesión, permiso, junta y superadmin global', async () => {
  await seed(); const a = await f.token(); const t = await f.token('demo.tesorero');
  for (const suffix of ['', '/resumen']) {
    expect((await f.app.inject(`/juntas/1/bitacora${suffix}`)).statusCode).toBe(401);
    await f.req('GET', `/juntas/1/bitacora${suffix}`, t, undefined, 403);
    await f.req('GET', `/juntas/2/bitacora${suffix}`, a, undefined, 403);
    await f.req('GET', `/bitacora${suffix}`, a, undefined, 403);
  }
  const root = await f.token('demo.root');
  expect((await f.req('GET', '/bitacora/resumen?tabla=pagos', root)).json().totalEventos).toBe(5);
});
it('OpenAPI publica resumen protegido y mantiene esquema array en listas', async () => {
  const paths = (await f.app.inject('/docs/json')).json().paths;
  expect(paths['/juntas/{juntaId}/bitacora/resumen']?.get.security).toEqual([{ bearerAuth: [] }]);
  expect(paths['/bitacora/resumen']?.get.security).toEqual([{ bearerAuth: [] }]);
  expect(paths['/juntas/{juntaId}/bitacora'].get.responses['200'].content['application/json'].schema.type).toBe('array');
});
for (const entidad of ['cuenta', 'rol', 'junta']) it(`resumen niega acceso tras desactivar ${entidad}`, async () => {
  const a = await f.token();
  const cambios = { cuenta: "UPDATE usuarios SET estado='inactivo' WHERE usuario_id=2", rol: "UPDATE roles SET estado='inactivo' WHERE rol_id=2", junta: "UPDATE juntas SET estado='inactivo' WHERE junta_id=1" };
  await f.db.exec(cambios[entidad as keyof typeof cambios]);
  await f.req('GET', '/juntas/1/bitacora/resumen', a, undefined, entidad === 'rol' ? 403 : 401);
});
