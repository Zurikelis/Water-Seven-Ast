import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { abonadoBody, adelantarAlta, conexionActiva, conexionBody, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });

async function abonado(access: string, overrides: Record<string, unknown> = {}) {
  return (await f.req('POST', '/juntas/1/abonados', access, abonadoBody(ids, overrides), 201)).json().abonadoId as number;
}

it('S2 bitácora filtra registro y tabla, pagina y conserva permisos y aislamiento', async () => {
  const admin = await f.token();
  const root = await f.token('demo.root');
  const { conexionId } = await conexionActiva(f, admin, ids);
  const otra = await conexionActiva(f, admin, ids, { abonado: {}, conexion: { codigo: 'OTRA' } });
  await f.req('PATCH', `/juntas/1/conexiones/${conexionId}`, admin, { observaciones: 'Cambio registrado' });
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, admin, { forzar: true, motivo: 'Prueba' });
  const filtro = `registroId=${conexionId}&tabla=conexiones`;
  const eventos = (await f.req('GET', `/juntas/1/bitacora?${filtro}`, admin)).json();
  expect(eventos.map((evento: { accion: string }) => evento.accion))
    .toEqual(['CONEXION_SUSPENDIDA', 'EDITAR_CONEXION', 'ACTIVAR_CONEXION', 'CREAR_CONEXION']);
  expect(eventos.every((evento: { registroId: string; juntaId: number }) => evento.registroId === String(conexionId) && evento.juntaId === 1)).toBe(true);
  expect((await f.req('GET', `/juntas/1/bitacora?${filtro}&limit=1&offset=1`, admin)).json()).toEqual([eventos[1]]);
  const soloRegistro = (await f.req('GET', `/juntas/1/bitacora?registroId=${otra.conexionId}`, admin)).json();
  expect(soloRegistro.length).toBeGreaterThan(0);
  expect(soloRegistro.every((evento: { registroId: string }) => evento.registroId === String(otra.conexionId))).toBe(true);
  expect((await f.req('GET', `/bitacora?${filtro}`, root)).json()).toEqual(eventos);
  expect((await f.req('GET', `/juntas/2/bitacora?${filtro}`, root)).json()).toEqual([]);
  await f.req('GET', `/juntas/1/bitacora?${filtro}`, await f.token('demo.admin_b'), undefined, 403);
  await f.req('GET', `/juntas/1/bitacora?${filtro}`, await f.token('demo.tesorero'), undefined, 403);
  await f.req('GET', `/bitacora?${filtro}`, admin, undefined, 403);
  for (const id of ['0', '-1', '1.5', 'abc', '9223372036854775808']) {
    await f.req('GET', `/juntas/1/bitacora?registroId=${id}`, admin, undefined, 400);
  }
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=$1", [2]);
  await f.req('GET', `/juntas/1/bitacora?${filtro}`, admin, undefined, 401);
});

it('S1 totales exactos de cargos, aplicaciones y anulaciones por conexión', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  async function comprobar(totalCargado: string, totalPagado: string, saldoPendiente: string) {
    const detail = (await f.req('GET', `/juntas/1/conexiones/${conexionId}`, admin)).json();
    expect(detail).toMatchObject({ totalCargado, totalPagado, saldoPendiente });
    expect(BigInt(detail.totalCargado.replace('.', '')) - BigInt(detail.totalPagado.replace('.', '')))
      .toBe(BigInt(detail.saldoPendiente.replace('.', '')));
  }
  await comprobar('0.00', '0.00', '0.00');
  const cargo = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/cargo-pegue`, admin, { monto: '150.25' }, 201)).json();
  await comprobar('150.25', '0.00', '150.25');
  const parcial = (await f.req('POST', '/juntas/1/pagos', admin, { conexionId, monto: '25.50', metodo: 'efectivo' }, 201)).json();
  await comprobar('150.25', '25.50', '124.75');
  const completo = (await f.req('POST', '/juntas/1/pagos', admin, { conexionId, monto: '124.75', metodo: 'efectivo' }, 201)).json();
  await comprobar('150.25', '150.25', '0.00');
  await f.req('POST', `/juntas/1/pagos/${parcial.pagoId}/anulacion`, admin, { motivo: 'Corrección de recibo' });
  await comprobar('150.25', '124.75', '25.50');
  await f.req('POST', `/juntas/1/pagos/${completo.pagoId}/anulacion`, admin, { motivo: 'Corrección de recibo' });
  await comprobar('150.25', '0.00', '150.25');
  await f.req('POST', `/juntas/1/cargos/${cargo.cargoId}/anulacion`, admin, { motivo: 'Cargo incorrecto' });
  await comprobar('0.00', '0.00', '0.00');
  const otra = await conexionActiva(f, admin, ids, { abonado: {}, conexion: { codigo: 'OTRA' } });
  await f.req('POST', `/juntas/1/conexiones/${otra.conexionId}/cargo-pegue`, admin, { monto: '99.99' }, 201);
  await comprobar('0.00', '0.00', '0.00');
  await f.req('GET', `/juntas/2/conexiones/${conexionId}`, await f.token('demo.root'), undefined, 404);
  await f.req('GET', `/juntas/1/conexiones/${conexionId}`, await f.token('demo.tesorero'), undefined, 403);
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=$1", [2]);
  await f.req('GET', `/juntas/1/conexiones/${conexionId}`, admin, undefined, 401);
});

it('crea una conexión solicitada, la edita, la lista y la detalla', async () => {
  const admin = await f.token();
  const a = await abonado(admin);
  const created = (await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(a, ids), 201)).json();
  expect(created).toMatchObject({ juntaId: 1, abonadoId: a, codigo: 'C-001', estado: 'solicitada', fechaAlta: null, tieneCisterna: false });
  await f.req('PATCH', `/juntas/1/conexiones/${created.conexionId}`, admin, { direccion: 'Nueva dirección', bloque: 'B' });
  const list = (await f.req('GET', `/juntas/1/conexiones?abonadoId=${a}&estado=solicitada`, admin)).json().items;
  expect(list).toHaveLength(1);
  const detail = (await f.req('GET', `/juntas/1/conexiones/${created.conexionId}`, admin)).json();
  expect(detail).toMatchObject({ direccion: 'Nueva dirección', bloque: 'B', mesesAdeudados: 0, saldoPendiente: '0.00', suspensionAbierta: null });
});

it('valida pertenencia: abonado, sector y calle ajenos o inexistentes; código duplicado; sin tarifa aplicable', async () => {
  const admin = await f.token();
  const a = await abonado(admin);
  await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(9999, ids), 404);
  await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(a, ids, { sectorId: 9999 }), 404);
  await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(a, ids, { calleId: 9999 }), 404);
  await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(a, ids, { codigo: 'C-LARGO-DEMASIADO' }), 400);
  await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(a, ids, { tieneCisterna: true }), 400);
  await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(a, ids), 201);
  await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(a, ids), 409);
});

it('activar exige requisitos completos y estado solicitada; fija fecha de alta', async () => {
  const admin = await f.token();
  const a = await abonado(admin);
  const sinRequisitos = (await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(a, ids, { codigo: 'C-002', requisitosCompletos: false }), 201)).json();
  await f.req('POST', `/juntas/1/conexiones/${sinRequisitos.conexionId}/activar`, admin, {}, 409);
  const ok = (await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(a, ids), 201)).json();
  const activada = (await f.req('POST', `/juntas/1/conexiones/${ok.conexionId}/activar`, admin, {})).json();
  expect(activada.estado).toBe('activa');
  expect(activada.fechaAlta).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await f.req('POST', `/juntas/1/conexiones/${ok.conexionId}/activar`, admin, {}, 409);
});

it('suspender respeta el umbral de la junta y forzar lo salta; reconectar exige saldar deuda', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, admin, {}, 409);
  await adelantarAlta(f.db, conexionId);
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-01-01' });
  await f.req('POST', '/juntas/1/mensualidades/generar', admin, { periodo: '2026-02-01' });
  const suspended = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, admin, { motivo: 'Mora' })).json();
  expect(suspended).toEqual({ suspensionId: expect.any(Number) });
  const detail = (await f.req('GET', `/juntas/1/conexiones/${conexionId}`, admin)).json();
  expect(detail.mesesAdeudados).toBe(2);
  expect(detail.suspensionAbierta).toMatchObject({ motivo: 'Mora' });
  const first = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/reconexion`, admin, {})).json();
  expect(first).toMatchObject({ reconectada: false, mensualidadesAdeudadas: 2, saldoReconexion: '200.00' });
  expect(first.cargoReconexionId).toEqual(expect.any(Number));
  await f.req('POST', `/juntas/1/pagos`, admin, { conexionId: conexionId,  monto: '500.00', metodo: 'efectivo' }, 201);
  const second = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/reconexion`, admin, {})).json();
  expect(second.reconectada).toBe(true);
  expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, admin)).json().estado).toBe('activa');
});

it('cancelar es terminal y rechaza ediciones y nuevas activaciones', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  const cancelled = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/cancelar`, admin, { motivo: 'Cliente se muda' })).json();
  expect(cancelled.estado).toBe('cancelada');
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/cancelar`, admin, {}, 409);
  await f.req('PATCH', `/juntas/1/conexiones/${conexionId}`, admin, { direccion: 'x' }, 409);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/activar`, admin, {}, 409);
});

it('V4/V23/V7: permisos, aislamiento entre juntas y auditoría de transiciones', async () => {
  const admin = await f.token();
  const { conexionId } = await conexionActiva(f, admin, ids);
  await f.req('GET', '/juntas/1/conexiones', await f.token('demo.tesorero'), undefined, 403);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/cancelar`, await f.token('demo.tesorero'), {}, 403);
  await f.req('GET', '/juntas/1/conexiones', await f.token('demo.admin_b'), undefined, 403);
  await f.req('GET', `/juntas/2/conexiones/${conexionId}`, await f.token('demo.root'), undefined, 404);
  expect((await f.app.inject('/juntas/1/conexiones')).statusCode).toBe(401);
  const actions = (await f.db.query<{ accion: string }>("SELECT accion FROM bitacora WHERE tabla='conexiones' ORDER BY bitacora_id")).rows.map((r) => r.accion);
  expect(actions).toEqual(['CREAR_CONEXION', 'ACTIVAR_CONEXION']);
});

it('reconexión pendiente crea cargo textual y audita el intento sin duplicar auditoría DBA', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, access, { forzar: true, motivo: 'Prueba' });
  const result = (await f.req('POST', `/juntas/1/conexiones/${conexionId}/reconexion`, access, {})).json();
  expect(result).toMatchObject({ reconectada: false, deudaMensualidades: '0.00', saldoReconexion: '200.00' });
  const trail = (await f.db.query<{ accion: string }>("SELECT accion FROM bitacora WHERE accion IN ('CONEXION_SUSPENDIDA','INTENTAR_RECONEXION','CONEXION_RECONECTADA') ORDER BY bitacora_id")).rows;
  expect(trail.map(row => row.accion)).toEqual(['CONEXION_SUSPENDIDA', 'INTENTAR_RECONEXION']);
});

it('V7: fallo de auditoría revierte suspensión y cargo de intento de reconexión', async () => {
  const access = await f.token();
  const { conexionId } = await conexionActiva(f, access, ids);
  await f.db.exec(`CREATE FUNCTION reject_connection_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion IN ('CONEXION_SUSPENDIDA','INTENTAR_RECONEXION') THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_connection_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_connection_audit();`);
  try {
    await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, access, { forzar: true, motivo: 'Prueba' }, 409);
    expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, access)).json().estado).toBe('activa');
    expect((await f.db.query('SELECT 1 FROM suspensiones')).rows).toHaveLength(0);
  } finally { await f.db.exec('DROP TRIGGER reject_connection_audit ON bitacora; DROP FUNCTION reject_connection_audit();'); }
  await f.req('POST', `/juntas/1/conexiones/${conexionId}/suspension`, access, { forzar: true, motivo: 'Prueba' });
  await f.db.exec(`CREATE FUNCTION reject_attempt_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.accion='INTENTAR_RECONEXION' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_attempt_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_attempt_audit();`);
  try {
    await f.req('POST', `/juntas/1/conexiones/${conexionId}/reconexion`, access, {}, 500);
    expect((await f.db.query('SELECT 1 FROM cargos')).rows).toHaveLength(0);
    expect((await f.req('GET', `/juntas/1/conexiones/${conexionId}`, access)).json().estado).toBe('suspendida');
  } finally { await f.db.exec('DROP TRIGGER reject_attempt_audit ON bitacora; DROP FUNCTION reject_attempt_audit();'); }
});

it('no admite conservar calle de otro sector al editar ni relaciones de otra junta', async () => {
  const access = await f.token();
  const root = await f.token('demo.root');
  const a = await abonado(access);
  const street = (await f.db.query<{ id: number }>('INSERT INTO calles(sector_id,nombre) VALUES($1,$2) RETURNING calle_id AS id', [ids.sectorId, 'Principal'])).rows[0]!.id;
  const nextSector = (await f.db.query<{ id: number }>("INSERT INTO sectores(junta_id,nombre) VALUES(1,'Norte') RETURNING sector_id AS id")).rows[0]!.id;
  const foreignSector = (await f.db.query<{ id: number }>("INSERT INTO sectores(junta_id,nombre) VALUES(2,'Sur') RETURNING sector_id AS id")).rows[0]!.id;
  const c = (await f.req('POST', '/juntas/1/conexiones', access, conexionBody(a, ids, { calleId: street }), 201)).json();
  await f.req('PATCH', `/juntas/1/conexiones/${c.conexionId}`, access, { sectorId: nextSector }, 404);
  await f.req('PATCH', `/juntas/1/conexiones/${c.conexionId}`, access, { sectorId: nextSector, calleId: null });
  await f.req('POST', '/juntas/1/conexiones', root, conexionBody(a, ids, { sectorId: foreignSector, codigo: 'C-OTRA' }), 404);
});
