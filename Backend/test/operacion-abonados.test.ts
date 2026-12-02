import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { PostgresAbonadosRepository } from '../src/modules/operacion/abonados.repository.js';
import { abonadoBody, conexionBody, seedOperacion, startFixture, type Fixture, type SeedIds } from './helpers-integration.js';

let f: Fixture;
let ids: SeedIds;
beforeAll(async () => { f = await startFixture(); }, 60000);
beforeEach(async () => { await f.reset(); ids = await seedOperacion(f.db); });
afterAll(async () => { await f.close(); });

it('E6: DNI y correo obligatorios, normalizados, sin nulos y con conflicto seguro por junta',async()=>{
  const token=await f.token(),body=abonadoBody(ids);
  for(const extra of [{dni:undefined},{correo:undefined},{dni:null},{correo:null},{dni:'123'},{dni:''},{correo:''},{correo:'invalido'}])await f.req('POST','/juntas/1/abonados',token,{...body,...extra},400);
  const created=(await f.req('POST','/juntas/1/abonados',token,{...body,correo:'  ANA@EXAMPLE.TEST  '},201)).json();
  expect(created.correo).toBe('ana@example.test');expect(created.dni).toBe('0801-••••-•••••');
  for(const extra of [{dni:null},{correo:null},{dni:''},{correo:''}])await f.req('PATCH',`/juntas/1/abonados/${created.abonadoId}`,token,extra,400);
  const conflict=await f.req('POST','/juntas/1/abonados',token,{...body,primerNombre:'Duplicado'},409);
  expect(conflict.body).not.toContain('Ana');expect(conflict.body).not.toContain(body.dni);
  const root=await f.token('demo.root');
  const tipo=(await f.req('POST','/juntas/2/tipos-tarifa',root,{codigo:'OTRO',nombre:'Otro'},201)).json();
  await f.req('POST','/juntas/2/abonados',root,{...body,tipoTarifaId:tipo.tipoTarifaId},201);
  const constraints=(await f.db.query<{column_name:string;is_nullable:string}>("SELECT column_name,is_nullable FROM information_schema.columns WHERE table_name='abonados' AND column_name IN ('dni','correo') ORDER BY column_name")).rows;
  expect(constraints).toEqual([{column_name:'correo',is_nullable:'NO'},{column_name:'dni',is_nullable:'NO'}]);
});

it('S3 lista cuenta conexiones no canceladas, conserva detalle y aísla juntas', async () => {
  const admin = await f.token();
  const root = await f.token('demo.root');
  const vacio = (await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids), 201)).json();
  const abonado = (await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids, { primerNombre: 'Varias' }), 201)).json();
  const conexiones: number[] = [];
  for (const codigo of ['SOL', 'ACT', 'SUS', 'CAN']) {
    const conexion = (await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(abonado.abonadoId, ids, { codigo }), 201)).json();
    conexiones.push(conexion.conexionId);
  }
  await f.req('POST', `/juntas/1/conexiones/${conexiones[1]}/activar`, admin, {});
  await f.req('POST', `/juntas/1/conexiones/${conexiones[2]}/activar`, admin, {});
  await f.req('POST', `/juntas/1/conexiones/${conexiones[2]}/suspension`, admin, { forzar: true, motivo: 'Prueba' });
  await f.req('POST', `/juntas/1/conexiones/${conexiones[3]}/cancelar`, admin, {});
  const tipo = (await f.req('POST', '/juntas/2/tipos-tarifa', root, { codigo: 'OTRA', nombre: 'Otra tarifa' }, 201)).json();
  await f.req('POST', '/juntas/2/tarifas', root, { tipoTarifaId: tipo.tipoTarifaId, montoMensual: '10.00', vigenteDesde: '2026-01-01' }, 201);
  const sector = (await f.req('POST', '/juntas/2/sectores', root, { nombre: 'Otro sector' }, 201)).json();
  const otro = (await f.req('POST', '/juntas/2/abonados', root, abonadoBody(ids,{ primerNombre: 'Otra', primerApellido: 'Junta', tipoTarifaId: tipo.tipoTarifaId }), 201)).json();
  await f.req('POST', '/juntas/2/conexiones', root, { abonadoId: otro.abonadoId, sectorId: sector.sectorId, codigo: 'AJENA', direccion: 'Otra junta' }, 201);
  const lista = (await f.req('GET', '/juntas/1/abonados', admin)).json();
  expect(lista.total).toBe(2);
  expect(lista.items.find((item: { abonadoId: number }) => item.abonadoId === vacio.abonadoId).conexiones).toBe(0);
  expect(lista.items.find((item: { abonadoId: number }) => item.abonadoId === abonado.abonadoId).conexiones).toBe(3);
  const detalle = (await f.req('GET', `/juntas/1/abonados/${abonado.abonadoId}`, admin)).json();
  expect(detalle.conexiones).toHaveLength(4);
  expect(detalle.conexiones.filter((conexion: { estado: string }) => conexion.estado !== 'cancelada')).toHaveLength(3);
  const filtrado = (await f.req('GET', '/juntas/1/abonados?search=Varias&estado=activo&limit=1', admin)).json();
  expect(filtrado).toMatchObject({ total: 1, items: [{ abonadoId: abonado.abonadoId, conexiones: 3 }] });
  expect((await f.req('GET', '/juntas/1/abonados?search=Varias&limit=1&offset=1', admin)).json()).toEqual({ items: [], total: 1 });
  expect((await f.req('GET', '/juntas/2/abonados', root)).json()).toMatchObject({ total: 1, items: [{ abonadoId: otro.abonadoId, conexiones: 1 }] });
  const consultas = vi.spyOn(f.db, 'query');
  try {
    const repository = new PostgresAbonadosRepository(f.db);
    await repository.list(1, { limit: 100, offset: 0 });
    expect(consultas).toHaveBeenCalledTimes(2);
    consultas.mockClear();
    await repository.list(1, { limit: 1, offset: 0 });
    expect(consultas).toHaveBeenCalledTimes(2);
  } finally { consultas.mockRestore(); }
  await f.req('GET', '/juntas/1/abonados', await f.token('demo.admin_b'), undefined, 403);
  await f.req('GET', '/juntas/1/abonados', await f.token('demo.tesorero'), undefined, 403);
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=$1", [2]);
  await f.req('GET', '/juntas/1/abonados', admin, undefined, 401);
});

it('crea, consulta, edita y lista abonados con nombre completo y bitácora', async () => {
  const admin = await f.token();
  const created = (await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids), 201)).json();
  expect(created).toMatchObject({ juntaId: 1, estado: 'activo', nombreCompleto: 'Ana Lopez', dni: '0801-••••-•••••', terceraEdad: false });
  await f.req('PATCH', `/juntas/1/abonados/${created.abonadoId}`, admin, { telefono: '88887777', segundoNombre: 'Maria' });
  const detail = (await f.req('GET', `/juntas/1/abonados/${created.abonadoId}`, admin)).json();
  expect(detail).toMatchObject({ telefono: '88887777', nombreCompleto: 'Ana Maria Lopez', conexiones: [] });
  const list = (await f.req('GET', '/juntas/1/abonados?search=maria', admin)).json().items;
  expect(list).toHaveLength(1);
  expect((await f.req('GET', '/juntas/1/abonados?search=zzz', admin)).json().items).toEqual([]);
  expect((await f.req('GET', '/juntas/1/abonados?estado=inactivo', admin)).json().items).toEqual([]);
  const audit = await f.db.query<{ accion: string }>("SELECT accion FROM bitacora WHERE tabla='abonados' ORDER BY bitacora_id");
  expect(audit.rows.map((r) => r.accion)).toEqual(['CREAR_ABONADO', 'EDITAR_ABONADO']);
});

it('la fecha de nacimiento fija la tarifa de tercera edad por trigger del DBA', async () => {
  const admin = await f.token();
  const senior = (await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids, { dni: '0801195012345', fechaNacimiento: '1950-05-01' }), 201)).json();
  expect(senior).toMatchObject({ tipoTarifaId: ids.terceraEdadId, terceraEdad: true });
  await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids, { dni: '0801199912345', tipoTarifaId: ids.terceraEdadId }), 400);
  await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids, { dni: '0801199812345', fechaNacimiento: '2999-01-01' }), 400);
});

it('valida entrada: DNI, estricto, tarifa de otra junta o inexistente, DNI duplicado', async () => {
  const admin = await f.token();
  await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids, { dni: '123' }), 400);
  await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids, { campoAjeno: 1 }), 400);
  await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids, { tipoTarifaId: 9999 }), 404);
  const duplicate=abonadoBody(ids);
  await f.req('POST', '/juntas/1/abonados', admin, duplicate, 201);
  await f.req('POST', '/juntas/1/abonados', admin, duplicate, 409);
  await f.req('PATCH', '/juntas/1/abonados/1', admin, {}, 400);
});

it('no desactiva un abonado con conexiones vivas, pero sí tras cancelarlas', async () => {
  const admin = await f.token();
  const abonado = (await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids), 201)).json();
  const conexion = (await f.req('POST', '/juntas/1/conexiones', admin, conexionBody(abonado.abonadoId, ids), 201)).json();
  await f.req('PATCH', `/juntas/1/abonados/${abonado.abonadoId}/estado`, admin, { activo: false }, 409);
  await f.req('POST', `/juntas/1/conexiones/${conexion.conexionId}/cancelar`, admin, {});
  await f.req('PATCH', `/juntas/1/abonados/${abonado.abonadoId}/estado`, admin, { activo: false }, 204);
  expect((await f.req('GET', `/juntas/1/abonados/${abonado.abonadoId}`, admin)).json().estado).toBe('inactivo');
});

it('V4/V23: sin token 401, tesorero 403, administrador de otra junta 403, id ajeno 404', async () => {
  const admin = await f.token();
  const created = (await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids), 201)).json();
  expect((await f.app.inject('/juntas/1/abonados')).statusCode).toBe(401);
  const treasurer = await f.token('demo.tesorero');
  await f.req('GET', '/juntas/1/abonados', treasurer, undefined, 403);
  await f.req('POST', '/juntas/1/abonados', treasurer, abonadoBody(ids), 403);
  const other = await f.token('demo.admin_b');
  await f.req('GET', '/juntas/1/abonados', other, undefined, 403);
  const root = await f.token('demo.root');
  await f.req('GET', `/juntas/2/abonados/${created.abonadoId}`, root, undefined, 404);
});

it('V7: si la bitácora falla, el abonado no queda creado', async () => {
  const admin = await f.token();
  await f.db.exec(`CREATE FUNCTION reject_abonado_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion='CREAR_ABONADO' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_abonado_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_abonado_audit();`);
  try {
    await f.req('POST', '/juntas/1/abonados', admin, abonadoBody(ids), 500);
    expect((await f.db.query('SELECT 1 FROM abonados')).rows).toHaveLength(0);
  } finally {
    await f.db.exec('DROP TRIGGER reject_abonado_audit ON bitacora; DROP FUNCTION reject_abonado_audit();');
  }
});
