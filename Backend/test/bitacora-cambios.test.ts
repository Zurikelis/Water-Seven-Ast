import { beforeAll, beforeEach, afterAll, expect, it } from 'vitest';
import { calcularCambios } from '../src/audit/cambios.js';
import { startFixture, seedOperacion, conexionActiva, abonadoBody, type Fixture } from './helpers-integration.js';

let f: Fixture;
let ids: Awaited<ReturnType<typeof seedOperacion>>;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f?.close(); });

type Cambio = { campo: string; antes: unknown; despues: unknown };
async function ultimoDetalle(accion: string) {
  const fila = (await f.db.query<{ detalle: { cambios?: Cambio[]; fields?: string[] } }>(
    'SELECT detalle FROM bitacora WHERE accion=$1 ORDER BY bitacora_id DESC LIMIT 1', [accion])).rows[0];
  return fila?.detalle;
}

it('calcularCambios: solo lista blanca, dinero a 2 decimales, sin objetos y sin cambios iguales', () => {
  const antes = { monto: 50, nombre: 'A', dni: '0801199900001', extra: { x: 1 }, igual: true };
  const despues = { monto: 55.5, nombre: 'B', dni: '0801199900002', extra: { x: 2 }, igual: true };
  expect(calcularCambios(antes, despues, [{ campo: 'monto', dinero: true }, 'nombre', 'extra', 'igual']))
    .toEqual([{ campo: 'monto', antes: '50.00', despues: '55.50' }, { campo: 'nombre', antes: 'A', despues: 'B' }]);
  expect(calcularCambios(null, { nombre: 'Nuevo' }, ['nombre'])).toEqual([{ campo: 'nombre', antes: null, despues: 'Nuevo' }]);
  expect(calcularCambios({ t: 'x'.repeat(500) }, { t: 'y' }, ['t'])[0]!.antes).toHaveLength(200);
});

it('configuración: registra antes y después de lo que cambió, sin repetir lo que no cambió', async () => {
  const a = await f.token();
  const actual = (await f.req('GET', '/juntas/1/configuracion', a)).json();
  const nuevoDia = actual.diaVencimientoMes === 15 ? 16 : 15;
  await f.req('PATCH', '/juntas/1/configuracion', a, { diaVencimientoMes: nuevoDia });
  const detalle = await ultimoDetalle('CONFIGURAR_JUNTA');
  expect(detalle?.fields).toEqual(['diaVencimientoMes']);
  expect(detalle?.cambios).toEqual([{ campo: 'diaVencimientoMes', antes: actual.diaVencimientoMes, despues: nuevoDia }]);
});

it('sector: el cambio de estado deja activo de true a false y la edición sin cambios no deja cambios', async () => {
  const a = await f.token();
  const sector = (await f.req('POST', '/juntas/1/sectores', a, { nombre: 'Sector fase 3' }, 201)).json();
  await f.req('PATCH', `/juntas/1/sectores/${sector.sectorId}/estado`, a, { activo: false }, 204);
  expect((await ultimoDetalle('ESTADO_SECTOR'))?.cambios).toEqual([{ campo: 'activo', antes: true, despues: false }]);
  await f.req('PATCH', `/juntas/1/sectores/${sector.sectorId}`, a, { nombre: 'Sector fase 3' });
  expect((await ultimoDetalle('EDITAR_SECTOR'))?.cambios).toBeUndefined();
  await f.req('PATCH', `/juntas/1/sectores/${sector.sectorId}`, a, { nombre: 'Sector renombrado' });
  expect((await ultimoDetalle('EDITAR_SECTOR'))?.cambios).toEqual([{ campo: 'nombre', antes: 'Sector fase 3', despues: 'Sector renombrado' }]);
});

it('abonado: el estado se registra, pero nombre, teléfono, correo y DNI nunca aparecen en cambios', async () => {
  const a = await f.token();
  const abonado = { id: (await f.req('POST', '/juntas/1/abonados', a, abonadoBody(ids), 201)).json().abonadoId as number };
  await f.req('PATCH', `/juntas/1/abonados/${abonado.id}`, a, { primerNombre: 'Cambiado', telefono: '99998888' });
  const edicion = await ultimoDetalle('EDITAR_ABONADO');
  expect(edicion?.fields).toEqual(['primerNombre', 'telefono']);
  expect(JSON.stringify(edicion)).not.toMatch(/Cambiado|99998888/);
  expect(edicion?.cambios).toBeUndefined();
  await f.req('PATCH', `/juntas/1/abonados/${abonado.id}/estado`, a, { activo: false }, 204);
  expect((await ultimoDetalle('ESTADO_ABONADO'))?.cambios).toEqual([{ campo: 'estado', antes: 'activo', despues: 'inactivo' }]);
});

it('conexión: cancelar registra el estado anterior y el nuevo', async () => {
  const a = await f.token();
  const conexion = { id: (await conexionActiva(f, a, ids)).conexionId, estado: 'activa' };
  await f.req('POST', `/juntas/1/conexiones/${conexion.id}/cancelar`, a, { motivo: 'Fase 3' });
  const detalle = await ultimoDetalle('CANCELAR_CONEXION');
  expect(detalle?.cambios).toEqual([{ campo: 'estado', antes: conexion.estado, despues: 'cancelada' }]);
});

it('reclamo: responder registra estado y quién respondió, nunca la descripción ni la respuesta', async () => {
  const a = await f.token();
  const reclamo = (await f.req('POST', '/juntas/1/reclamos', a, { categoria: 'reclamo', tipo: 'fuga', descripcion: 'Texto privado del abonado' }, 201)).json();
  await f.req('POST', `/juntas/1/reclamos/${reclamo.reclamoId}/respuesta`, a, { estado: 'resuelto', respuesta: 'Respuesta interna' });
  const detalle = await ultimoDetalle('RESPONDER_RECLAMO');
  expect(detalle?.cambios).toEqual(expect.arrayContaining([{ campo: 'estado', antes: 'abierto', despues: 'resuelto' }]));
  expect(JSON.stringify(detalle)).not.toMatch(/Texto privado|Respuesta interna/);
});

it('mantenimiento: cambiar el estado y el costo deja antes y después sin descripción ni responsable', async () => {
  const a = await f.token();
  const m = (await f.req('POST', '/juntas/1/mantenimientos', a, { titulo: 'Cambio fase 3', tipo: 'preventivo', sectorId: ids.sectorId, costo: '25.50', responsable: 'Persona Privada' }, 201)).json();
  await f.req('PATCH', `/juntas/1/mantenimientos/${m.mantenimientoId}`, a, { estado: 'en_proceso', costo: '30.00' });
  const detalle = await ultimoDetalle('EDITAR_MANTENIMIENTO');
  expect(detalle?.cambios).toEqual(expect.arrayContaining([
    { campo: 'estado', antes: 'pendiente', despues: 'en_proceso' }, { campo: 'costo', antes: '25.50', despues: '30.00' }]));
  expect(JSON.stringify(detalle)).not.toMatch(/Persona Privada/);
});

it('cuenta bancaria: el alias cambia con antes y después y el número de cuenta nunca se copia', async () => {
  const a = await f.token();
  const cuenta = (await f.req('POST', '/juntas/1/cuentas-bancarias', a, { tipo: 'corriente', banco: 'Banco Prueba', numeroCuenta: '123456789012', alias: 'Alias viejo' }, 201)).json();
  await f.req('PATCH', `/juntas/1/cuentas-bancarias/${cuenta.cuentaId}`, a, { alias: 'Alias nuevo' });
  const detalle = await ultimoDetalle('EDITAR_CUENTA_BANCARIA');
  expect(detalle?.cambios).toEqual([{ campo: 'alias', antes: 'Alias viejo', despues: 'Alias nuevo' }]);
  expect(JSON.stringify(detalle)).not.toMatch(/123456789012/);
});

it('rol: el estado y el nombre registran antes y después', async () => {
  const root = await f.token();
  const rol = (await f.req('POST', '/roles', root, { juntaId: 1, code: 'lector_f3', name: 'Lector' }, 201)).json().id as number;
  await f.req('PUT', `/roles/${rol}`, root, { juntaId: 1, name: 'Lector renombrado' });
  expect((await ultimoDetalle('EDITAR_ROL'))?.cambios).toEqual([{ campo: 'nombre', antes: 'Lector', despues: 'Lector renombrado' }]);
  await f.req('PATCH', `/roles/${rol}/estado`, root, { active: false });
  expect((await ultimoDetalle('ESTADO_ROL'))?.cambios).toEqual([{ campo: 'activo', antes: true, despues: false }]);
});

it('turno: cancelar registra el estado y la configuración del ciclo registra lo que cambió', async () => {
  const a = await f.token();
  const turno = (await f.req('POST', '/juntas/1/calendario', a, { sectorId: ids.sectorId, fecha: '2030-01-10', horaInicio: '08:00', horaFin: '10:00' }, 201)).json();
  await f.req('PATCH', `/juntas/1/calendario/${turno.distribucionId}`, a, { horaFin: '11:00' });
  expect((await ultimoDetalle('EDITAR_TURNO'))?.cambios).toEqual([{ campo: 'horaFin', antes: '10:00:00', despues: '11:00:00' }]);
  await f.req('PATCH', `/juntas/1/calendario/${turno.distribucionId}/estado`, a, { estado: 'cancelada' });
  expect((await ultimoDetalle('CANCELAR_TURNO'))?.cambios).toEqual([{ campo: 'estado', antes: 'programada', despues: 'cancelada' }]);
});

it('permisos de un rol: cada permiso otorgado o retirado queda como un cambio de no a sí o de sí a no', async () => {
  const a = await f.token();
  const rol = (await f.req('POST', '/roles', a, { juntaId: 1, code: 'lector_f3b', name: 'Lector' }, 201)).json().id as number;
  await f.req('PUT', `/roles/${rol}/permisos`, a, { permisos: ['usuarios.ver', 'roles.ver'] });
  await f.req('PUT', `/roles/${rol}/permisos`, a, { permisos: ['usuarios.ver', 'abonados.ver'] });
  expect((await ultimoDetalle('ASIGNAR_PERMISOS_ROL'))?.cambios).toEqual(expect.arrayContaining([
    { campo: 'permiso abonados.ver', antes: false, despues: true }, { campo: 'permiso roles.ver', antes: true, despues: false }]));
});

it('roles de una cuenta: el rol agregado y el retirado salen por nombre', async () => {
  const a = await f.token();
  const rol = (await f.req('POST', '/roles', a, { juntaId: 1, code: 'lector_f3c', name: 'Lector fase 3' }, 201)).json().id as number;
  const usuario = (await f.req('POST', '/juntas/1/usuarios', a, { dni: '0801199900777', username: 'cuenta_f3', email: 'cuenta.f3@example.test', firstName: 'Prueba', lastName: 'Roles', password: 'Temporal.Escala.2026!', roleIds: [2] }, 201)).json();
  await f.req('PUT', `/juntas/1/usuarios/${usuario.id}/roles`, a, { roleIds: [rol] });
  const cambios = (await ultimoDetalle('ASIGNAR_ROLES'))?.cambios ?? [];
  expect(cambios).toEqual(expect.arrayContaining([{ campo: 'rol Lector fase 3', antes: false, despues: true }]));
  expect(cambios.some((c) => c.antes === true && c.despues === false)).toBe(true);
  expect(JSON.stringify(cambios)).not.toMatch(/0801199900777|cuenta\.f3/);
});

it('movimiento: anular registra el estado anterior y el nuevo', async () => {
  const a = await f.token();
  const categoria = (await f.db.query<{ id: number }>("INSERT INTO categorias_financieras(nombre,tipo) VALUES ('Gasto fase 3','egreso') RETURNING categoria_id AS id")).rows[0]!.id;
  const cuenta = (await f.req('POST', '/juntas/1/cuentas-bancarias', a, { tipo: 'caja', alias: 'Caja fase 3', saldoInicial: '10.00' }, 201)).json().cuentaId;
  const gasto = (await f.req('POST', '/juntas/1/movimientos', a, { categoriaId: categoria, cuentaId: cuenta, monto: '1.00', descripcion: 'Gasto fase 3' }, 201)).json();
  await f.req('POST', `/juntas/1/movimientos/${gasto.movimientoId}/anulacion`, a, { motivo: 'Error de captura' });
  expect((await ultimoDetalle('ANULAR_MOVIMIENTO'))?.cambios).toEqual([{ campo: 'estado', antes: 'registrado', despues: 'anulado' }]);
});

it('rollback: si la auditoría falla, el cambio de sector se revierte y no queda evento', async () => {
  const a = await f.token();
  const sector = (await f.req('POST', '/juntas/1/sectores', a, { nombre: 'Sector rollback' }, 201)).json();
  await f.db.exec("ALTER TABLE bitacora ADD CONSTRAINT fase3_audit_failure CHECK (accion <> 'ESTADO_SECTOR') NOT VALID");
  try { await f.req('PATCH', `/juntas/1/sectores/${sector.sectorId}/estado`, a, { activo: false }, 400); }
  finally { await f.db.exec('ALTER TABLE bitacora DROP CONSTRAINT fase3_audit_failure'); }
  expect((await f.db.query('SELECT estado FROM sectores WHERE sector_id=$1', [sector.sectorId])).rows[0]!.estado).toBe('activo');
  expect(await ultimoDetalle('ESTADO_SECTOR')).toBeUndefined();
});

it('API de bitácora devuelve detalle.cambios tal cual lo guardó el servidor', async () => {
  const a = await f.token();
  const sector = (await f.req('POST', '/juntas/1/sectores', a, { nombre: 'Sector API' }, 201)).json();
  await f.req('PATCH', `/juntas/1/sectores/${sector.sectorId}/estado`, a, { activo: false }, 204);
  const eventos = (await f.req('GET', '/juntas/1/bitacora?accion=ESTADO_SECTOR', a)).json();
  expect(eventos[0].detalle.cambios).toEqual([{ campo: 'activo', antes: true, despues: false }]);
});
