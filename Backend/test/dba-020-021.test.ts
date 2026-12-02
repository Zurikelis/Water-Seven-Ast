import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture, ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });

it('020: rechazar transferencia libera cargo, meses, morosos y detalle; permite cobrarlo de nuevo', async () => {
  const a = await f.token();
  const { conexionId } = await conexionActiva(f, a, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', a, { periodo: '2026-01-01' });
  await f.db.exec("INSERT INTO cuentas_bancarias(junta_id,tipo,banco,numero_cuenta,alias) VALUES(1,'corriente','Banco','001','Banco')");
  const p = (await f.req('POST', '/juntas/1/pagos', a, { conexionId, monto: '150.00', metodo: 'transferencia', referenciaComprobante: 'RECHAZAR' }, 201)).json();
  expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, a)).json()).toMatchObject({ totalPagado: '150.00', saldoPendiente: '0.00' });
  await f.req('POST', `/juntas/1/pagos/${p.pagoId}/verificacion`, a, { aprobado: false });
  expect((await f.db.query('SELECT estado FROM cargos')).rows).toEqual([{ estado: 'pendiente' }]);
  expect((await f.db.query('SELECT fn_meses_adeudados($1) AS meses', [conexionId])).rows).toEqual([{ meses: 1 }]);
  expect((await f.req('GET', '/juntas/1/morosos', a)).json().items).toEqual([expect.objectContaining({ conexionId, deudaMensualidades: '150.00' })]);
  expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, a)).json()).toMatchObject({ totalPagado: '0.00', saldoPendiente: '150.00', mesesAdeudados: 1 });
  const cargoId = p.detalle[0].cargoId;
  expect((await f.req('GET', `/juntas/1/cargos/${cargoId}`, a)).json()).toMatchObject({ saldo: '150.00', aplicaciones: [] });
  expect((await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}`, a)).json()).toMatchObject({ resumen: { pendiente: '150.00', cobrado: '0.00' } });
  expect((await f.req('GET', '/juntas/1/cobros/conexiones', a)).json()).toEqual([expect.objectContaining({ conexionId, deudaTotal: '150.00' })]);
  await f.req('POST', '/juntas/1/pagos', a, { conexionId, monto: '150.00', metodo: 'efectivo' }, 201);
  expect((await f.db.query('SELECT estado FROM cargos')).rows).toEqual([{ estado: 'pagado' }]);
});

it('020: meses no consecutivos contra umbral y fn_hoy coinciden en morosos, dashboard y suspensión', async () => {
  const a = await f.token();
  const { conexionId } = await conexionActiva(f, a, ids);
  await adelantarAlta(f.db, conexionId);
  await f.db.query(`INSERT INTO cargos(junta_id,conexion_id,tipo,periodo,monto,fecha_emision,fecha_vencimiento,usuario_id)
    SELECT 1,$1,'mensualidad',p,100,p,p+9,2 FROM (SELECT (date_trunc('month',fn_hoy())-make_interval(months=>n))::date p FROM (VALUES(1),(3)) v(n)) x`, [conexionId]);
  expect((await f.req('GET', '/juntas/1/morosos', a)).json().items).toEqual([expect.objectContaining({ conexionId, mesesAdeudados: 2, candidataSuspension: true })]);
  const dashboard = (await f.req('GET', '/juntas/1/dashboard', a)).json();
  expect(dashboard.indicadores.debenSuspenderse).toBe(1);
  expect(dashboard.morosos).toEqual([expect.objectContaining({ conexionId, marca: 'debe_suspenderse' })]);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, a, {});
  expect((await f.db.query('SELECT estado FROM conexiones WHERE conexion_id=$1', [conexionId])).rows).toEqual([{ estado: 'suspendida' }]);
});

it('021: trimestre sin movimientos aparece y una cuenta sin corte deja saldo registrado y diferencia null', async () => {
  await f.db.exec("UPDATE juntas SET fecha_creacion='2025-01-01' WHERE junta_id=1; INSERT INTO saldos_bancarios(cuenta_id,fecha_corte,saldo,usuario_id) SELECT cuenta_id,'2025-03-31',0,2 FROM cuentas_bancarias WHERE junta_id=1; INSERT INTO cuentas_bancarias(junta_id,tipo,alias) VALUES(1,'caja','Sin corte')");
  await f.db.exec(`INSERT INTO movimientos(categoria_id,cuenta_id,fecha,monto,descripcion,usuario_id)
    SELECT mc.categoria_id,cb.cuenta_id,'2025-02-01',10,'Inicio del historial',2 FROM mapeo_cargo_categoria mc,cuentas_bancarias cb WHERE mc.tipo_cargo='mensualidad' AND cb.alias='Caja'`);
  const rows = (await f.req('GET', '/juntas/1/informes/resumen-trimestral?anio=2025', await f.token())).json();
  expect(rows).toHaveLength(4);
  expect(rows).toEqual(expect.arrayContaining([expect.objectContaining({ anio: 2025, trimestre: 2, ingresosMensualidades: '0.00', otrosIngresos: '0.00', gastos: '0.00', saldoRegistrado: null, diferencia: null })]));
});
