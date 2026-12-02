import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { adelantarAlta, conexionActiva, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });

async function conDeuda(admin: string, periodos: string[] = ['2026-01-01', '2026-02-01']) {
  const { conexionId } = await conexionActiva(f, admin, ids);
  await adelantarAlta(f.db, conexionId);
  for (const periodo of periodos) await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo });
  return conexionId;
}
const cargos = async (admin: string, conexionId: number) => (await f.req('GET', `/juntas/1/cargos?conexionId=${conexionId}`, admin)).json().items as { estado: string; saldo: string; pagado: string }[];

it('E5: pendientes filtra en servidor y resume numeric antes de paginar, con aislamiento y validación',async()=>{
  const admin=await f.token(),conexionId=await conDeuda(admin);
  await f.db.exec("INSERT INTO cuentas_bancarias(junta_id,tipo,banco,numero_cuenta,alias) VALUES(1,'corriente','Banco','001','Banco de prueba')");
  for(const [metodo,fecha,referenciaComprobante,monto] of [['deposito','2026-01-10','BUSCAR-A','10.10'],['deposito','2026-01-11','BUSCAR-B','20.20'],['transferencia','2026-02-01','BUSCAR-C','30.30']] as const){
    await f.req('POST','/juntas/1/pagos',admin,{conexionId,metodo,fecha,referenciaComprobante,monto},201);
  }
  const url='/juntas/1/pagos/por-verificar?q=buscar&desde=2026-01-01&hasta=2026-01-31&metodo=deposito&limit=1';
  const first=(await f.req('GET',url,admin)).json();
  expect(first.total).toBe(2);expect(first.items).toHaveLength(1);
  expect(first.resumen).toMatchObject({cantidad:2,total:'30.30',depositos:{cantidad:2,total:'30.30'},transferencias:{cantidad:0,total:'0.00'}});
  const second=(await f.req('GET',url+'&offset=1',admin)).json();expect(second.items[0].pagoId).not.toBe(first.items[0].pagoId);expect(second.resumen).toEqual(first.resumen);
  const outside=(await f.req('GET',url+'&offset=99',admin)).json();expect(outside.items).toEqual([]);expect(outside.total).toBe(2);expect(outside.resumen).toEqual(first.resumen);
  const empty=(await f.req('GET','/juntas/2/pagos/por-verificar',await f.token('demo.root'))).json();expect(empty.resumen).toMatchObject({cantidad:0,total:'0.00'});
  await f.req('GET',url,await f.token('demo.tesorero'),undefined,403);
  await f.req('GET','/juntas/2/pagos/por-verificar',admin,undefined,403);
  for(const query of ['limit=101','offset=-1','metodo=bitcoin','desde=2026-02-30','desde=2026-02-01&hasta=2026-01-01','q='])await f.req('GET','/juntas/1/pagos/por-verificar?'+query,admin,undefined,400);
});

it('registra un pago parcial: aplica al cargo más viejo, deja parcial, genera recibo y detalle', async () => {
  const admin = await f.token();
  const conexionId = await conDeuda(admin);
  const pago = (await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '100.00', metodo: 'efectivo', descripcion: 'Abono' }, 201)).json();
  expect(pago).toMatchObject({ conexionId, serie: 'SIS', numeroRecibo: 'SIS-000001', total: '100.00', metodo: 'efectivo', estado: 'registrado', estadoVerificacion: 'no_requerida' });
  expect(pago.detalle).toEqual([expect.objectContaining({ tipo: 'mensualidad', periodo: '2026-01-01', montoAplicado: '100.00' })]);
  const list = await cargos(admin, conexionId);
  expect(list.map((c) => c.estado)).toEqual(['pendiente', 'parcial']);
  expect(list[1]).toMatchObject({ saldo: '50.00' });
  const second = (await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '200.00', metodo: 'efectivo' }, 201)).json();
  expect(second.numeroRecibo).toBe('SIS-000002');
  expect((await cargos(admin, conexionId)).every((c) => c.estado === 'pagado')).toBe(true);
});

it('rechaza pago que excede la deuda, método sin referencia, monto inválido y serie inválida', async () => {
  const admin = await f.token();
  const conexionId = await conDeuda(admin);
  const exceso = (await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '999.00', metodo: 'efectivo' }, 409)).json();
  expect(exceso.error.message).toContain('sobra');
  await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '50.00', metodo: 'transferencia' }, 400);
  await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '0', metodo: 'efectivo' }, 400);
  await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: 12.345, metodo: 'efectivo' }, 400);
  await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '50.00', metodo: 'efectivo', serie: 'x; drop' }, 400);
  await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '50.00', metodo: 'bitcoin' }, 400);
  expect((await cargos(admin, conexionId)).every((c) => c.estado === 'pendiente')).toBe(true);
});

it('pago por transferencia queda pendiente de verificación y se verifica una sola vez', async () => {
  const admin = await f.token();
  const conexionId = await conDeuda(admin);
  await f.db.exec("INSERT INTO cuentas_bancarias(junta_id,tipo,banco,numero_cuenta,alias) VALUES (1,'corriente','Banco X','001-001','Cta')");
  const pago = (await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '150.00', metodo: 'transferencia', referenciaComprobante: 'TRX-9' }, 201)).json();
  expect(pago).toMatchObject({ estadoVerificacion: 'pendiente', referenciaComprobante: 'TRX-9' });
  const verified = (await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/verificacion`, admin, { aprobado: true })).json();
  expect(verified.estadoVerificacion).toBe('verificado');
  await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/verificacion`, admin, { aprobado: true }, 409);
});

it('anular un pago devuelve los cargos a pendiente, exige motivo y no se repite', async () => {
  const admin = await f.token();
  const conexionId = await conDeuda(admin);
  const pago = (await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '300.00', metodo: 'efectivo' }, 201)).json();
  await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/anulacion`, admin, {}, 400);
  const cancelled = (await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/anulacion`, admin, { motivo: 'Recibo duplicado' })).json();
  expect(cancelled).toMatchObject({ estado: 'anulado', anulado: { motivo: 'Recibo duplicado' } });
  expect((await cargos(admin, conexionId)).every((c) => c.estado === 'pendiente')).toBe(true);
  await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/anulacion`, admin, { motivo: 'Otra vez' }, 409);
  const actions = (await f.db.query<{ accion: string }>("SELECT accion FROM bitacora WHERE tabla='pagos' ORDER BY bitacora_id")).rows.map((r) => r.accion);
  expect(actions).toEqual(['PAGO_REGISTRADO', 'PAGO_ANULADO']);
});

it('anticipar paga meses futuros; sin anticipar se rechaza pagar de más', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '150.00', metodo: 'efectivo' }, 409);
  const pago = (await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '300.00', metodo: 'efectivo', anticipar: true }, 201)).json();
  expect(pago.detalle).toHaveLength(2);
});

it('lista pagos por conexión y por junta con filtros; detalle de pago ajeno responde 404', async () => {
  const admin = await f.token();
  const conexionId = await conDeuda(admin);
  const pago = (await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '100.00', metodo: 'efectivo' }, 201)).json();
  expect((await f.req('GET', `/juntas/1/pagos?conexionId=${conexionId}`, admin)).json().items).toHaveLength(1);
  expect((await f.req('GET', '/juntas/1/pagos?estado=anulado', admin)).json().items).toEqual([]);
  expect((await f.req('GET', '/juntas/1/pagos?metodo=efectivo&desde=2020-01-01&hasta=2099-01-01', admin)).json().items).toHaveLength(1);
  await f.req('GET', '/juntas/1/pagos?desde=2026-02-30', admin, undefined, 400);
  expect((await f.req('GET', `/juntas/1/pagos/${pago.pagoId}`, admin)).json().detalle).toHaveLength(1);
  await f.req('GET', `/juntas/2/pagos/${pago.pagoId}`, await f.token('demo.root'), undefined, 404);
  await f.req('GET', '/juntas/1/pagos/9999', admin, undefined, 404);
});

it('V4/V23: permisos, junta ajena y conexión de otra junta', async () => {
  const admin = await f.token();
  const conexionId = await conDeuda(admin);
  const treasurer = await f.token('demo.tesorero');
  await f.req('POST', `/juntas/1/pagos`, treasurer, { conexionId: conexionId,  monto: '10.00', metodo: 'efectivo' }, 403);
  await f.req('GET', '/juntas/1/pagos', treasurer, undefined, 403);
  await f.req('POST', `/juntas/1/pagos`, await f.token('demo.admin_b'), { conexionId: conexionId,  monto: '10.00', metodo: 'efectivo' }, 403);
  await f.req('POST', `/juntas/2/pagos`, await f.token('demo.root'), { conexionId: conexionId,  monto: '10.00', metodo: 'efectivo' }, 404);
  expect((await f.app.inject({ method: 'POST', url: `/juntas/1/pagos`, payload: { conexionId: conexionId,  monto: '10.00', metodo: 'efectivo' } })).statusCode).toBe(401);
});

it('V7: si la función del DBA falla a mitad de camino no queda ningún pago ni movimiento', async () => {
  const admin = await f.token();
  const conexionId = await conDeuda(admin);
  await f.db.exec("UPDATE cuentas_bancarias SET estado='inactivo'");
  await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '50.00', metodo: 'efectivo' }, 409);
  expect((await f.db.query('SELECT 1 FROM pagos')).rows).toHaveLength(0);
  expect((await f.db.query('SELECT 1 FROM movimientos')).rows).toHaveLength(0);
});

it('V7: fallo de auditoría DBA revierte pago, detalle, movimientos y contador de recibos', async () => {
  const access = await f.token();
  const conexionId = await conDeuda(access, ['2026-01-01']);
  await f.db.exec(`CREATE FUNCTION reject_payment_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion='PAGO_REGISTRADO' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_payment_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_payment_audit();`);
  try {
    await f.req('POST', `/juntas/1/pagos`, access, { conexionId: conexionId,  monto: '150.00', metodo: 'efectivo' }, 409);
    for (const table of ['pagos', 'pago_detalle', 'movimientos', 'contadores_recibo'] as const) {
      expect((await f.db.query(`SELECT 1 FROM ${table}`)).rows, table).toHaveLength(0);
    }
    expect((await cargos(access, conexionId))[0]).toMatchObject({ estado: 'pendiente', saldo: '150.00' });
  } finally { await f.db.exec('DROP TRIGGER reject_payment_audit ON bitacora; DROP FUNCTION reject_payment_audit();'); }
  const pago = (await f.req('POST', `/juntas/1/pagos`, access, { conexionId: conexionId,  monto: '150.00', metodo: 'efectivo' }, 201)).json();
  expect(pago.numeroRecibo).toBe('SIS-000001');
});

it('V7: auditoría fallida revierte anulación y verificación sin perder el pago', async () => {
  const access = await f.token();
  const conexionId = await conDeuda(access, ['2026-01-01']);
  await f.db.exec("INSERT INTO cuentas_bancarias(junta_id,tipo,banco,numero_cuenta,alias) VALUES(1,'corriente','Banco de prueba','TEST-001','Banco')");
  const pago = (await f.req('POST', `/juntas/1/pagos`, access, { conexionId: conexionId,  monto: '150.00', metodo: 'transferencia', referenciaComprobante: 'TEST-REF' }, 201)).json();
  await f.db.exec(`CREATE FUNCTION reject_payment_change_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion IN ('PAGO_ANULADO','PAGO_VERIFICADO') THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_payment_change_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_payment_change_audit();`);
  try {
    await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/anulacion`, access, { motivo: 'Prueba rollback' }, 409);
    await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/verificacion`, access, { aprobado: true }, 409);
    expect((await f.req('GET', `/juntas/1/pagos/${pago.pagoId}`, access)).json()).toMatchObject({ estado: 'registrado', estadoVerificacion: 'pendiente' });
    expect((await cargos(access, conexionId))[0]).toMatchObject({ estado: 'pagado', saldo: '0.00' });
  } finally { await f.db.exec('DROP TRIGGER reject_payment_change_audit ON bitacora; DROP FUNCTION reject_payment_change_audit();'); }
});

it('dos envíos simultáneos con el mismo recibo dejan un pago y el segundo revierte completo', async () => {
  const access = await f.token();
  const conexionId = await conDeuda(access);
  const responses = await Promise.all([1, 2].map(() => f.app.inject({ method: 'POST', url: `/juntas/1/pagos`,
    headers: { authorization: `Bearer ${access}` }, payload: { conexionId: conexionId,  monto: '100.00', metodo: 'efectivo', numeroRecibo: 'SIS-DUPLICADO' } })));
  expect(responses.map(response => response.statusCode).sort()).toEqual([201, 409]);
  expect((await f.db.query('SELECT 1 FROM pagos')).rows).toHaveLength(1);
  expect((await cargos(access, conexionId))[1]).toMatchObject({ saldo: '50.00' });
});

it('filtro conexionId acepta texto HTTP; rechaza rangos invertidos, cuenta de otra junta y verifica efectivo solo como conflicto', async () => {
  const access = await f.token();
  const conexionId = await conDeuda(access);
  const pago = (await f.req('POST', `/juntas/1/pagos`, access, { conexionId: conexionId,  monto: '100.00', metodo: 'efectivo' }, 201)).json();
  expect((await f.req('GET', `/juntas/1/pagos?conexionId=${conexionId}`, access)).json().items).toHaveLength(1);
  await f.req('GET', '/juntas/1/pagos?desde=2026-02-01&hasta=2026-01-01', access, undefined, 400);
  const cuenta = (await f.db.query<{ id: number }>("INSERT INTO cuentas_bancarias(junta_id,tipo,alias) VALUES(2,'caja','Otra') RETURNING cuenta_id AS id")).rows[0]!.id;
  await f.req('POST', `/juntas/1/pagos`, access, { conexionId: conexionId,  monto: '10.00', metodo: 'efectivo', cuentaId: cuenta }, 409);
  await f.req('POST', `/juntas/1/pagos/${pago.pagoId}/verificacion`, access, { aprobado: true }, 409);
});
