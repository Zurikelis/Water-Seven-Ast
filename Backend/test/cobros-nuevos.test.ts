import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f?.close(); });

it('A1: cargos globales, resumen independiente de filtros y detalle de aplicaciones registradas', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' });
  const pago = (await f.req('POST', '/juntas/1/pagos', access, { conexionId, monto: '50.00', metodo: 'efectivo' }, 201)).json();
  const result = (await f.req('GET', '/juntas/1/cargos?estado=pendiente,parcial&q=ana', access)).json();
  expect(result.total).toBe(1);
  expect(result.resumen).toMatchObject({ pendiente: '100.00', cobrado: '50.00', vencidos: { cantidad: 1, monto: '100.00' } });
  expect(result.items[0]).toMatchObject({ conexionCodigo: 'C-001', abonadoNombre: 'Ana Lopez', saldo: '100.00', anulado: null });
  const empty = (await f.req('GET', '/juntas/1/cargos?q=ausente&offset=99', access)).json();
  expect(empty).toEqual({ items: [], total: 0, resumen: result.resumen });
  const detail = (await f.req('GET', `/juntas/1/cargos/${result.items[0].cargoId}`, access)).json();
  expect(detail.aplicaciones).toEqual([{ pagoId: pago.pagoId, numeroRecibo: pago.numeroRecibo, fechaPago: pago.fechaPago, montoAplicado: '50.00' }]);
  await f.req('GET', `/juntas/2/cargos/${detail.cargoId}`, await f.token('demo.root'), undefined, 404);
  await f.req('GET', '/juntas/1/cargos?estado=incorrecto', access, undefined, 400);
  await f.req('GET', '/juntas/1/cargos?desde=2026-02-01&hasta=2026-01-01', access, undefined, 400);
});

it('A2: previa equivale a generar con edad, vigencia, alta, repetición y anulados, sin escribir', async () => {
  const access = await f.token();
  const first = await conexionActiva(f, access, ids);
  await adelantarAlta(f.db, first.conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' });
  for (const [codigo, fechaNacimiento] of [['NEW', null], ['TER', '1950-01-01']] as const) {
    const connection = await conexionActiva(f, access, ids, { abonado: { fechaNacimiento }, conexion: { codigo } });
    await adelantarAlta(f.db, connection.conexionId);
  }
  await f.db.exec("INSERT INTO tipos_tarifa(junta_id,codigo,nombre,requiere_cisterna) VALUES(1,'CIS','Cisterna',true)");
  const missing = await conexionActiva(f, access, ids, { abonado: {}, conexion: { codigo: 'SIN', tieneCisterna: true } });
  await adelantarAlta(f.db, missing.conexionId);
  await conexionActiva(f, access, ids, { abonado: {}, conexion: { codigo: 'ALTA' } });
  const before = (await f.db.query('SELECT count(*)::int AS n FROM bitacora')).rows;
  const preview = (await f.req('GET', '/juntas/1/mensualidades/previa?periodo=2026-01-17', access)).json();
  expect(preview.resumen).toEqual({ periodo: '2026-01-01', conexionesActivas: 4, porCrear: 2, yaExistentes: 1, sinTarifa: 1, montoEstimado: '225.00' });
  expect(preview.items.find((row: { codigo: string }) => row.codigo === 'C-001').monto).toBeNull();
  expect((await f.db.query('SELECT count(*)::int AS n FROM bitacora')).rows).toEqual(before);
  const filtered = (await f.req('GET', '/juntas/1/mensualidades/previa?periodo=2026-01-01&validacion=lista&q=ausente', access)).json();
  expect(filtered).toEqual({ items: [], total: 0, resumen: preview.resumen });
  const generated = (await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' })).json();
  expect(generated.creadas).toBe(preview.resumen.porCrear);
  const repeated = (await f.req('GET', '/juntas/1/mensualidades/previa?periodo=2026-01-01', access)).json();
  expect(repeated.resumen).toMatchObject({ porCrear: 0, yaExistentes: 3, sinTarifa: 1, montoEstimado: '0.00' });
  const cargo = (await f.req('GET', `/juntas/1/cargos?conexionId=${first.conexionId}`, access)).json().items[0];
  await f.req('POST', `/juntas/1/cargos/${cargo.cargoId}/anulacion`, access, { motivo: 'Reemitir' });
  expect((await f.req('GET', '/juntas/1/mensualidades/previa?periodo=2026-01-01', access)).json().resumen.porCrear).toBe(1);
});

it('A3: pagos por verificar usa la vista por junta, orden antiguo primero y total sin paginación', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' });
  await f.db.exec("INSERT INTO cuentas_bancarias(junta_id,tipo,banco,numero_cuenta) VALUES(1,'corriente','Prueba','TEST')");
  const pago = (await f.req('POST', '/juntas/1/pagos', access, { conexionId, monto: '25.00', metodo: 'transferencia', referenciaComprobante: 'TEST', fecha: '2026-01-02' }, 201)).json();
  const result = (await f.req('GET', '/juntas/1/pagos/por-verificar', access)).json();
  expect(result).toMatchObject({ total: 1, items: [{ pagoId: pago.pagoId, conexion: 'C-001', total: '25.00', fechaPago: '2026-01-02' }] });
  expect((await f.req('GET', '/juntas/1/pagos/por-verificar?offset=99', access)).json()).toEqual({ items: [], total: 1,resumen:{cantidad:1,total:'25.00',depositos:{cantidad:0,total:'0.00'},transferencias:{cantidad:1,total:'25.00'}} });
  await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/verificacion`, access, { aprobado: true });
  expect((await f.req('GET', '/juntas/1/pagos/por-verificar', access)).json()).toEqual({ items: [], total: 0,resumen:{cantidad:0,total:'0.00',depositos:{cantidad:0,total:'0.00'},transferencias:{cantidad:0,total:'0.00'}} });
});

it('A5 (M-10): caja busca el DNI solo completo, lo enmascara como el resto de la API y devuelve tarifa y deuda textuales', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' });
  for (const parcial of ['1990', '0801', '0801199012', '12345']) {
    expect((await f.req('GET', `/juntas/1/cobros/conexiones?q=${parcial}`, access)).json(), parcial).toEqual([]);
  }
  const found = (await f.req('GET', '/juntas/1/cobros/conexiones?q=0801199012345', access)).json();
  expect(found).toEqual([{ conexionId, codigo: 'C-001', abonadoNombre: 'Ana Lopez', dni: '0801-••••-•••••', direccion: 'Barrio Centro, casa 1', estado: 'activa', tarifa: 'GEN', montoMensual: '150.00', mesesAdeudados: 1, deudaTotal: '150.00' }]);
  expect((await f.req('GET', '/juntas/1/cobros/conexiones?q=c-00', access)).json()).toMatchObject([{ conexionId }]);
  expect((await f.req('GET', '/juntas/1/cobros/conexiones?q=ana lo', access)).json()).toMatchObject([{ conexionId, dni: '0801-••••-•••••' }]);
  // Otra junta no ve el DNI exacto de esta.
  expect((await f.req('GET', '/juntas/2/cobros/conexiones?q=0801199012345', await f.token('demo.root'))).json()).toEqual([]);
  expect((await f.req('GET', '/juntas/1/cobros/conexiones?q=%25', access)).json()).toEqual([]);
  await f.req('GET', '/juntas/1/cobros/conexiones?limit=51', access, undefined, 400);
});

it('A6: los cinco endpoints nuevos aíslan lecturas entre juntas incluso con superadmin', async () => {
  const access = await f.token();
  const root = await f.token('demo.root');
  const { conexionId } = await conexionActiva(f, access, ids);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', access, { periodo: '2026-01-01' });
  const cargo = (await f.req('GET', '/juntas/1/cargos', access)).json().items[0];
  await f.req('GET', `/juntas/2/cargos/${cargo.cargoId}`, root, undefined, 404);
  for (const suffix of ['/cargos','/mensualidades/previa?periodo=2026-01-01','/pagos/por-verificar']) {
    expect((await f.req('GET', '/juntas/2' + suffix, root)).json()).toMatchObject({ items: [], total: 0 });
  }
  expect((await f.req('GET', '/juntas/2/cobros/conexiones', root)).json()).toEqual([]);
  const retired = await f.req('GET', `/juntas/1/conexiones/${conexionId}/cargos`, access, undefined, 404);
  expect(retired.json().error.message).toContain('Ruta no encontrada:');
});
