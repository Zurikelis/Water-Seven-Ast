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
import { crearCuenta, hoyMas, movimiento, saldoCorte, seedCategorias } from './finanzas-fixture.js';

let db: PGlite, app: FastifyInstance, hash: string;
const password = 'Temporal.segura.2026!';
beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } }); await initializeDevelopmentFixture(db); hash = await hashPassword(password);
  const service = await SecurityService.create(new SecurityRepository(poolDePruebas(db)), 'testing-secret-with-at-least-thirty-two-bytes', { async sendReset() {} });
  app = await buildApp(testConfig(), { security: { service, secureCookie: false, sameSite: 'lax', allowedOrigins: ['http://localhost:5173'], rateLimitMax: 1000 } });
  await app.ready();
}, 60000);
beforeEach(async () => { await reiniciarDatosDePrueba(db); await seedDevelopmentFixture(db, hash); await seedCategorias(db); });
afterAll(async () => { await app?.close(); await db?.close(); });

async function token(user = 'demo.admin_a') {
  const r = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: user, password } });
  expect(r.statusCode, r.body).toBe(200); return r.json().accessToken as string;
}
async function req(method: HTTPMethods, url: string, access: string, payload?: object, status = 200) {
  const response = await app.inject({ method, url, headers: { authorization: `Bearer ${access}` }, ...(payload ? { payload } : {}) });
  expect(response.statusCode, response.body).toBe(status); return response;
}

it('trimestral: trimestre cerrado con diferencia, aislamiento y año sin datos', async () => {
  const c = await crearCuenta(db, { juntaId: 1, alias: 'Caja', saldoInicial: '1000.00' });
  await movimiento(db, { cuentaId: c, categoria: 'Mensualidades', fecha: '2025-02-10', monto: '300.00' });
  await movimiento(db, { cuentaId: c, categoria: 'Otros ingresos', fecha: '2025-03-01', monto: '50.00' });
  await movimiento(db, { cuentaId: c, categoria: 'Mantenimiento', fecha: '2025-03-15', monto: '120.00' });
  await saldoCorte(db, { cuentaId: c, fechaCorte: '2025-03-31', saldo: '1200.00' });
  const otra = await crearCuenta(db, { juntaId: 2, saldoInicial: '5.00' });
  await movimiento(db, { cuentaId: otra, categoria: 'Mantenimiento', fecha: '2025-02-01', monto: '1.00' });
  const a = await token();
  const trimestres = (await req('GET', '/juntas/1/informes/resumen-trimestral?anio=2025', a)).json();
  expect(trimestres).toEqual([
    ...[4, 3, 2].map(trimestre => ({ anio: 2025, trimestre, inicio: `2025-${String((trimestre-1)*3+1).padStart(2,'0')}-01`,
      fin: `2025-${String(trimestre*3).padStart(2,'0')}-${trimestre===4?'31':'30'}`, saldoInicial: '1230.00', ingresosMensualidades: '0.00', otrosIngresos: '0.00', gastos: '0.00', saldoCalculado: '1230.00', saldoRegistrado: '1200.00', diferencia: '-30.00' })),
    { anio: 2025, trimestre: 1, inicio: '2025-01-01', fin: '2025-03-31',
      saldoInicial: '1000.00', ingresosMensualidades: '300.00', otrosIngresos: '50.00', gastos: '120.00', saldoCalculado: '1230.00', saldoRegistrado: '1200.00', diferencia: '-30.00' }]);
  expect((await req('GET', '/juntas/1/informes/resumen-trimestral?anio=2024', a)).json()).toEqual([]);
});

it('trimestral: el trimestre abierto no trae saldo registrado ni diferencia; año por defecto = actual', async () => {
  const c = await crearCuenta(db, { juntaId: 1 });
  const hoy = await hoyMas(db);
  await movimiento(db, { cuentaId: c, categoria: 'Mensualidades', fecha: hoy, monto: '10.00' });
  await saldoCorte(db, { cuentaId: c, fechaCorte: hoy, saldo: '10.00' });
  const r = (await req('GET', '/juntas/1/informes/resumen-trimestral', await token())).json();
  expect(r).toHaveLength(1);
  expect(r[0]).toMatchObject({ anio: Number(hoy.slice(0, 4)), saldoRegistrado: null, diferencia: null, saldoCalculado: '10.00', gastos: '0.00' });
});

it('trimestral: negativas', async () => {
  expect((await app.inject('/juntas/1/informes/resumen-trimestral')).statusCode).toBe(401);
  await req('GET', '/juntas/1/informes/resumen-trimestral', await token('demo.tesorero'), undefined, 403);
  const a = await token();
  await req('GET', '/juntas/2/informes/resumen-trimestral', a, undefined, 403);
  await req('GET', '/juntas/1/informes/resumen-trimestral?anio=1990', a, undefined, 400);
  await req('GET', '/juntas/1/informes/resumen-trimestral?otro=1', a, undefined, 400);
});

it('saldos: alta feliz auditada sin monto, normalización y lista filtrada', async () => {
  const a = await token();
  const c = await crearCuenta(db, { juntaId: 1, alias: null });
  const s = (await req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: c, fechaCorte: '2025-03-31', saldo: '-0.50' }, 201)).json();
  expect(s).toEqual({ saldoId: expect.any(Number), cuentaId: c, cuentaAlias: null, fechaCorte: '2025-03-31', saldo: '-0.50', usuarioId: 2 });
  const audit = (await db.query<{ n: number; detalle: string; registro: string; tabla: string; junta: number }>(
    "SELECT count(*) OVER ()::int AS n, detalle::text AS detalle, registro_id::text AS registro, tabla, junta_id AS junta FROM bitacora WHERE accion='REGISTRAR_SALDO_CORTE'")).rows;
  expect(audit).toHaveLength(1);
  expect(audit[0]).toMatchObject({ registro: String(s.saldoId), tabla: 'saldos_bancarios', junta: 1 });
  expect(audit[0]!.detalle).not.toMatch(/0\.5/);
  await req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: c, fechaCorte: '2025-04-30', saldo: '0.00' }, 201);
  expect((await req('GET', `/juntas/1/saldos-bancarios?cuentaId=${c}&desde=2025-04-01&hasta=2025-04-30`, a)).json().map((x: { saldo: string }) => x.saldo)).toEqual(['0.00']);
  expect((await req('GET', '/juntas/1/saldos-bancarios', a)).json().map((x: { fechaCorte: string }) => x.fechaCorte)).toEqual(['2025-04-30', '2025-03-31']);
  expect((await req('GET', '/juntas/1/saldos-bancarios?desde=2025-04-01', a)).json()).toHaveLength(1);
  expect((await req('GET', '/juntas/1/saldos-bancarios?hasta=2025-03-31', a)).json()).toHaveLength(1);
});

it('saldos: duplicado 409, fecha futura 400, hoy aceptado, inactiva 409, ajena 404', async () => {
  const a = await token();
  const c = await crearCuenta(db, { juntaId: 1 });
  const inactiva = await crearCuenta(db, { juntaId: 1, estado: 'inactivo' });
  const ajena = await crearCuenta(db, { juntaId: 2 });
  await req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: c, fechaCorte: '2025-03-31', saldo: '10.00' }, 201);
  expect((await req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: c, fechaCorte: '2025-03-31', saldo: '11.00' }, 409)).json().error.message)
    .toEqual(expect.any(String));
  expect((await req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: c, fechaCorte: await hoyMas(db, 1), saldo: '1.00' }, 400)).json().error.message)
    .toEqual(expect.any(String));
  await req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: c, fechaCorte: await hoyMas(db), saldo: '1.00' }, 201);
  expect((await req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: inactiva, fechaCorte: '2025-03-31', saldo: '1.00' }, 409)).json().error.message)
    .toEqual(expect.any(String));
  expect((await req('POST', '/juntas/1/saldos-bancarios', a, { cuentaId: ajena, fechaCorte: '2025-03-31', saldo: '1.00' }, 404)).json().error.message)
    .toEqual(expect.any(String));
  await req('GET', `/juntas/1/saldos-bancarios?cuentaId=${ajena}`, a, undefined, 404);
  expect((await db.query('SELECT count(*)::int AS n FROM saldos_bancarios WHERE cuenta_id=$1', [ajena])).rows[0]).toEqual({ n: 0 });
});

it('saldos: si falla la auditoría no queda el saldo', async () => {
  const a = await token();
  const c = await crearCuenta(db, { juntaId: 1 });
  await db.exec("ALTER TABLE bitacora ADD CONSTRAINT t_falla CHECK (accion <> 'REGISTRAR_SALDO_CORTE') NOT VALID");
  try {
    const r = await app.inject({ method: 'POST', url: '/juntas/1/saldos-bancarios', headers: { authorization: `Bearer ${a}` }, payload: { cuentaId: c, fechaCorte: '2025-03-31', saldo: '10.00' } });
    expect(r.statusCode, r.body).toBe(400);
    expect(r.json().error.message).toBe('Los valores no cumplen las restricciones del registro');
    expect(r.body).not.toMatch(/t_falla|bitacora|violates/i);
  } finally {
    await db.exec('ALTER TABLE bitacora DROP CONSTRAINT t_falla');
  }
  expect((await db.query('SELECT count(*)::int AS n FROM saldos_bancarios')).rows[0]).toEqual({ n: 0 });
});

it('saldos: negativas', async () => {
  const c = await crearCuenta(db, { juntaId: 1 });
  const payload = { cuentaId: c, fechaCorte: '2025-03-31', saldo: '10.00' };
  expect((await app.inject('/juntas/1/saldos-bancarios')).statusCode).toBe(401);
  expect((await app.inject({ method: 'POST', url: '/juntas/1/saldos-bancarios', payload })).statusCode).toBe(401);
  const t = await token('demo.tesorero');
  await req('GET', '/juntas/1/saldos-bancarios', t, undefined, 403);
  await req('POST', '/juntas/1/saldos-bancarios', t, payload, 403);
  const a = await token();
  await req('POST', '/juntas/2/saldos-bancarios', a, payload, 403);
  await req('GET', '/juntas/2/saldos-bancarios', a, undefined, 403);
  await req('POST', '/juntas/1/saldos-bancarios', a, { ...payload, extra: 1 }, 400);
  await req('POST', '/juntas/1/saldos-bancarios', a, { ...payload, saldo: '1.234' }, 400);
  await req('GET', '/juntas/1/saldos-bancarios?desde=2025-04-01&hasta=2025-03-01', a, undefined, 400);
  expect((await db.query('SELECT count(*)::int AS n FROM saldos_bancarios')).rows[0]).toEqual({ n: 0 });
});

it('conciliación: calculado hasta la fecha, registrado exacto y solo cuentas activas', async () => {
  const a = await token();
  const c1 = await crearCuenta(db, { juntaId: 1, alias: 'Caja', saldoInicial: '1000.00' });
  const c2 = await crearCuenta(db, { juntaId: 1, alias: null, saldoInicial: '50.00' });
  const inactiva = await crearCuenta(db, { juntaId: 1, alias: 'Vieja', estado: 'inactivo' });
  const ajena = await crearCuenta(db, { juntaId: 2, alias: 'Ajena', saldoInicial: '7.00' });
  await movimiento(db, { cuentaId: c1, categoria: 'Mensualidades', fecha: '2025-02-10', monto: '300.00' });
  await movimiento(db, { cuentaId: c1, categoria: 'Mantenimiento', fecha: '2025-03-15', monto: '120.00' });
  await movimiento(db, { cuentaId: c1, categoria: 'Otros ingresos', fecha: '2025-03-20', monto: '999.00', estado: 'anulado' });
  await movimiento(db, { cuentaId: c1, categoria: 'Otros ingresos', fecha: '2025-04-05', monto: '70.00' });
  await saldoCorte(db, { cuentaId: c1, fechaCorte: '2025-03-31', saldo: '1150.00' });
  await saldoCorte(db, { cuentaId: c2, fechaCorte: '2025-03-30', saldo: '50.00' });
  await saldoCorte(db, { cuentaId: inactiva, fechaCorte: '2025-03-31', saldo: '1.00' });
  await saldoCorte(db, { cuentaId: ajena, fechaCorte: '2025-03-31', saldo: '7.00' });
  expect((await req('GET', '/juntas/1/saldos-bancarios/conciliacion?fechaCorte=2025-03-31', a)).json()).toEqual([
    { cuentaId: c1, alias: 'Caja', saldoRegistrado: '1150.00', saldoCalculado: '1180.00', diferencia: '-30.00' },
    { cuentaId: c2, alias: null, saldoRegistrado: null, saldoCalculado: '50.00', diferencia: null },
  ]);
  expect((await req('GET', '/juntas/1/saldos-bancarios/conciliacion?fechaCorte=2025-04-30', a)).json()[0])
    .toMatchObject({ cuentaId: c1, saldoCalculado: '1250.00', saldoRegistrado: null });
});

it('conciliación: fecha por defecto = último fin de mes; hoy aceptado; futura 400; junta sin cuentas []', async () => {
  const a = await token();
  const c = await crearCuenta(db, { juntaId: 1, saldoInicial: '20.00' });
  const finMes = (await db.query<{ d: string }>("SELECT (date_trunc('month', fn_hoy())::date - 1)::text AS d")).rows[0]!.d;
  await saldoCorte(db, { cuentaId: c, fechaCorte: finMes, saldo: '25.00' });
  expect((await req('GET', '/juntas/1/saldos-bancarios/conciliacion', a)).json())
    .toEqual([{ cuentaId: c, alias: 'Caja de prueba', saldoRegistrado: '25.00', saldoCalculado: '20.00', diferencia: '5.00' }]);
  expect((await req('GET', `/juntas/1/saldos-bancarios/conciliacion?fechaCorte=${await hoyMas(db)}`, a)).json()).toHaveLength(1);
  expect((await req('GET', `/juntas/1/saldos-bancarios/conciliacion?fechaCorte=${await hoyMas(db, 1)}`, a, undefined, 400)).json().error.message)
    .toEqual(expect.any(String));
  expect((await req('GET', '/juntas/2/saldos-bancarios/conciliacion', await token('demo.admin_b'))).json()).toEqual([]);
});

it('conciliación: negativas', async () => {
  expect((await app.inject('/juntas/1/saldos-bancarios/conciliacion')).statusCode).toBe(401);
  await req('GET', '/juntas/1/saldos-bancarios/conciliacion', await token('demo.tesorero'), undefined, 403);
  const a = await token();
  await req('GET', '/juntas/2/saldos-bancarios/conciliacion', a, undefined, 403);
  await req('GET', '/juntas/1/saldos-bancarios/conciliacion?fechaCorte=2025-02-30', a, undefined, 400);
  await req('GET', '/juntas/1/saldos-bancarios/conciliacion?otro=1', a, undefined, 400);
});

it('finanzas: OpenAPI publica las 4 rutas protegidas; una ruta inexistente conserva "Ruta no encontrada:"', async () => {
  const paths = (await app.inject('/docs/json')).json().paths;
  const rutas = [['get', '/juntas/{juntaId}/informes/resumen-trimestral'], ['get', '/juntas/{juntaId}/saldos-bancarios'],
    ['post', '/juntas/{juntaId}/saldos-bancarios'], ['get', '/juntas/{juntaId}/saldos-bancarios/conciliacion']] as const;
  for (const [m, p] of rutas) {
    expect(paths[p]?.[m]?.security, `${m} ${p}`).toEqual([{ bearerAuth: [] }]);
    expect(paths[p][m].tags).toEqual(['Finanzas']);
  }
  expect(paths['/juntas/{juntaId}/saldos-bancarios'].post.responses['201']).toBeDefined();
  const r = await app.inject('/juntas/1/informes/no-existe');
  expect(r.statusCode).toBe(404);
  expect(r.json().error.message.startsWith('Ruta no encontrada:')).toBe(true);
});
