import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';
const { talonarioSchema } = await import(new URL('../../Frontend/src/lib/modulos/contratos-talonario.ts', import.meta.url).href);

let f: Fixture, ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => {
  await f.reset(); ids = await seedOperacion(f.db);
  await f.db.exec("CREATE OR REPLACE FUNCTION public.fn_hoy() RETURNS date LANGUAGE sql STABLE AS $$ SELECT date '2026-06-15' $$");
});
afterAll(async () => { await f.close(); });
const url = (id: number, suffix = '?anio=2026') => `/juntas/1/conexiones/${id}/talonario${suffix}`;
async function setup() {
  const a = await f.token(), { conexionId } = await conexionActiva(f, a, ids);
  await adelantarAlta(f.db, conexionId);
  return { a, conexionId };
}
async function cargo(c: number, month: number, tipo = 'mensualidad', monto = '150.00') {
  return (await f.db.query<{ id: number }>(`INSERT INTO cargos(junta_id,conexion_id,tipo,periodo,monto,fecha_emision,fecha_vencimiento,usuario_id)
    VALUES(1,$1,$2::text,CASE WHEN $2::text='mensualidad' THEN make_date(2026,$3,1) END,$4::numeric,make_date(2026,$3,1),make_date(2026,$3,10),2) RETURNING cargo_id::int AS id`, [c, tipo, month, monto])).rows[0]!.id;
}
async function pago(c: number, cargoId: number, amount: string, action?: 'rechazar' | 'anular') {
  await f.db.exec('BEGIN');
  try {
  const id = (await f.db.query<{ id: number }>(`INSERT INTO pagos(junta_id,conexion_id,serie,numero_recibo,fecha_pago,total,metodo,referencia_comprobante,estado_verificacion,usuario_id,cuenta_id)
    SELECT 1,$1,'TST',$2,'2026-06-10',$3::numeric,'transferencia','REF','pendiente',2,cuenta_id FROM cuentas_bancarias WHERE junta_id=1 RETURNING pago_id::int AS id`, [c, `REC-${cargoId}`, amount])).rows[0]!.id;
  await f.db.query('INSERT INTO pago_detalle(pago_id,cargo_id,conexion_id,monto_aplicado) VALUES($1,$2,$3,$4::numeric)', [id, cargoId, c, amount]);
  if (action === 'rechazar') await f.db.query('SELECT sp_pago_verificar($1,2,false)', [id]);
  if (action === 'anular') await f.db.query("SELECT sp_anular_pago($1,'Prueba',2)", [id]);
  await f.db.exec('COMMIT');
  return id;
  } catch (error) { await f.db.exec('ROLLBACK'); throw error; }
}

it('V64: contrato anual con pagados, parciales, pendientes, anulados, sin emitir, estimados y otros cargos', async () => {
  const { a, conexionId: c } = await setup();
  const jan = await cargo(c, 1), feb = await cargo(c, 2), mar = await cargo(c, 3), apr = await cargo(c, 4);
  const may = await cargo(c, 5);
  await f.db.query("UPDATE cargos SET estado='anulado',anulado_por=2,anulado_en=now(),motivo_anulacion='Prueba' WHERE cargo_id=$1", [apr]);
  const janPago = await pago(c, jan, '150.00'); await pago(c, feb, '50.00');
  await pago(c, mar, '150.00', 'rechazar'); await pago(c, may, '150.00', 'anular');
  const pegue = await cargo(c, 1, 'pegue', '1000.00'), reconexion = await cargo(c, 3, 'reconexion', '200.00'), multa = await cargo(c, 4, 'multa', '25.00');
  await pago(c, pegue, '100.00');
  const before = (await f.db.query('SELECT count(*)::int AS n FROM bitacora')).rows;
  const r = await f.req('GET', url(c), a), t = talonarioSchema.parse(r.json());
  expect(t.conexion).toEqual({ conexionId: c, codigo: 'C-001', abonadoNombre: 'Ana Lopez', direccion: 'Barrio Centro, casa 1', sector: 'Centro', calle: null, estado: 'activa' });
  expect(t.anio).toBe(2026); expect(t.tarifa).toEqual({ nombre: 'General', montoMensual: '150.00' });
  expect(t.meses).toHaveLength(12);
  expect(t.meses.map((m: { estado: string }) => m.estado)).toEqual(['pagado', 'parcial', 'pendiente', 'anulado', 'pendiente', 'sin_emitir', ...Array(6).fill('estimado')]);
  expect(t.meses[0]).toEqual({ periodo: '2026-01', cargoId: jan, monto: '150.00', fechaVencimiento: '2026-01-10', estado: 'pagado', montoPagado: '150.00', saldo: '0.00', montoEstimado: null,
    pagos: [{ pagoId: janPago, serie: 'TST', numeroRecibo: `REC-${jan}`, fechaPago: '2026-06-10', montoAplicado: '150.00' }] });
  expect(t.meses[1]).toMatchObject({ montoPagado: '50.00', saldo: '100.00' });
  for (const i of [2, 4]) expect(t.meses[i]).toMatchObject({ montoPagado: '0.00', saldo: '150.00', pagos: [] });
  expect(t.meses[5]).toEqual({ periodo: '2026-06', cargoId: null, monto: null, fechaVencimiento: null, estado: 'sin_emitir', montoPagado: '0.00', saldo: null, montoEstimado: null, pagos: [] });
  expect(t.meses[11]).toEqual({ periodo: '2026-12', cargoId: null, monto: null, fechaVencimiento: null, estado: 'estimado', montoPagado: '0.00', saldo: null, montoEstimado: '150.00', pagos: [] });
  expect(t.otrosCargos).toEqual([
    { cargoId: pegue, tipo: 'pegue', descripcion: null, monto: '1000.00', estado: 'parcial', fechaVencimiento: '2026-01-10', montoPagado: '100.00' },
    { cargoId: reconexion, tipo: 'reconexion', descripcion: null, monto: '200.00', estado: 'pendiente', fechaVencimiento: '2026-03-10', montoPagado: '0.00' },
    { cargoId: multa, tipo: 'multa', descripcion: null, monto: '25.00', estado: 'pendiente', fechaVencimiento: '2026-04-10', montoPagado: '0.00' },
  ]);
  expect(t.totales).toEqual({ cargado: '1825.00', pagado: '300.00', saldo: '1525.00' });
  expect(Object.keys(t).sort()).toEqual(['anio', 'conexion', 'meses', 'otrosCargos', 'tarifa', 'totales']);
  expect((await f.db.query('SELECT count(*)::int AS n FROM bitacora')).rows).toEqual(before);
});

it('V64: fn_hoy define año por defecto, año vacío y futuro; sin tarifa nulos explícitos', async () => {
  const { a, conexionId: c } = await setup();
  expect((await f.req('GET', url(c, ''), a)).json().anio).toBe(2026);
  const old = (await f.req('GET', url(c, '?anio=2025'), a)).json();
  expect(old.meses).toHaveLength(12); expect(old.meses.every((m: { estado: string }) => m.estado === 'sin_emitir')).toBe(true);
  expect(old.otrosCargos).toEqual([]); expect(old.totales).toEqual({ cargado: '0.00', pagado: '0.00', saldo: '0.00' });
  await f.db.exec('UPDATE tarifas SET vigente_hasta=\'2026-01-31\'');
  const future = (await f.req('GET', url(c, '?anio=2027'), a)).json();
  expect(future.tarifa).toEqual({ nombre: 'General', montoMensual: null });
  expect(future.meses.every((m: { estado: string; montoEstimado: null }) => m.estado === 'estimado' && m.montoEstimado === null)).toBe(true);
});

it('V64: sin permiso, sesión ausente/inactiva, junta y conexión ajenas, query inválida, OpenAPI', async () => {
  const { a, conexionId: c } = await setup();
  await f.req('GET', url(c), await f.token('demo.tesorero'), undefined, 403);
  await f.db.exec("INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos WHERE codigo='cobros.ver'");
  expect((await f.req('GET', url(c), await f.token('demo.tesorero'))).json().conexion.conexionId).toBe(c);
  expect((await f.app.inject(url(c))).statusCode).toBe(401);
  await f.req('GET', `/juntas/2/conexiones/${c}/talonario`, a, undefined, 403);
  await f.req('GET', `/juntas/2/conexiones/${c}/talonario`, await f.token('demo.root'), undefined, 404);
  await f.req('GET', url(9999), a, undefined, 404);
  for (const query of ['?anio=foo', '?anio=1990', '?anio=2026.5', '?otro=1']) await f.req('GET', url(c, query), a, undefined, 400);
  const path = (await f.app.inject('/docs/json')).json().paths['/juntas/{juntaId}/conexiones/{registroId}/talonario'];
  expect(path.get.security).toEqual([{ bearerAuth: [] }]); expect(path.get.responses['200']).toBeDefined();
  await f.db.exec("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=2");
  await f.req('GET', url(c), a, undefined, 401);
});
