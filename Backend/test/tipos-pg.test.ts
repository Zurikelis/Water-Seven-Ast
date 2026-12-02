import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

// B56: `pg` entrega bigint y numeric como texto y PGlite como número, así que un 500 de serialización solo aparecía en
// Neon. Esta prueba corre siempre con tipos de texto: cada lectura con ids bigint o dinero numeric debe seguir en 200.
let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(undefined, {}, { tiposPg: 'texto' }); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });

it('las lecturas con ids bigint y dinero numeric responden 200 con los tipos de texto de pg (B56)', async () => {
  const admin = await f.token();
  await f.db.exec("INSERT INTO public.categorias_financieras(nombre,tipo) VALUES ('Gasto de prueba','egreso')");
  const categoriaId = (await f.db.query<{ id: number }>("SELECT categoria_id AS id FROM public.categorias_financieras WHERE nombre='Gasto de prueba'")).rows[0]!.id;
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' });
  const pago = (await f.req('POST', '/juntas/1/pagos', admin, { conexionId, monto: '100.00', metodo: 'efectivo' }, 201)).json();
  const cuenta = (await f.req('POST', '/juntas/1/cuentas-bancarias', admin,
    { alias: 'Cuenta de prueba', tipo: 'corriente', banco: 'Banco', numeroCuenta: '123456', saldoInicial: '1000.00' }, 201)).json();
  const gasto = (await f.req('POST', '/juntas/1/movimientos', admin, { categoriaId, cuentaId: cuenta.cuentaId, monto: '250.50', descripcion: 'Compra' }, 201)).json();

  // Finanzas: movimientos con movimiento_id y pago_id bigint (el 500 original).
  const lista = (await f.req('GET', '/juntas/1/movimientos', admin)).json();
  expect(lista.total).toBeGreaterThanOrEqual(2);
  expect(lista.items.every((m: { movimientoId: unknown }) => typeof m.movimientoId === 'number')).toBe(true);
  expect((await f.req('GET', `/juntas/1/movimientos/${gasto.movimientoId}`, admin)).json()).toMatchObject({ movimientoId: gasto.movimientoId });

  // Cobros: pagos (pago_id bigint), cargos (cargo_id bigint) y sus resúmenes numeric.
  expect((await f.req('GET', '/juntas/1/pagos', admin)).json().items).toEqual(expect.arrayContaining([expect.objectContaining({ pagoId: pago.pagoId })]));
  expect((await f.req('GET', `/juntas/1/pagos/${pago.pagoId}`, admin)).json().detalle.length).toBeGreaterThan(0);
  expect((await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}`, admin)).json().items.length).toBeGreaterThan(0);
  await f.req('GET', '/juntas/1/pagos/por-verificar', admin);
  await f.req('GET', '/juntas/1/morosos', admin);
  await f.req('GET', '/juntas/1/suspensiones', admin);
  await f.req('GET', `/juntas/1/conexiones/${conexionId}/talonario?anio=2026`, admin);
  await f.req('GET', '/juntas/1/mensualidades/previa?periodo=2026-03-01', admin);
  await f.req('GET', '/juntas/1/cobros/conexiones', admin);

  // Resúmenes y tableros con conteos bigint (meses adeudados, vencidos).
  await f.req('GET', '/juntas/1/dashboard', admin);
  await f.req('GET', '/juntas/1/saldos-bancarios', admin);
  await f.req('GET', '/juntas/1/informes/resumen-mensual?desde=2026-01-01&hasta=2026-12-31', admin);
  await f.req('GET', '/juntas/1/invitaciones', admin);
});
