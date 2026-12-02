import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import type { HTTPMethods } from 'fastify';
import { startFixture, seedOperacion, conexionActiva, type Fixture } from './helpers-integration.js';
import { JPEG, PNG, WEBP } from './servicio-fixture.js';
import { MAX_FOTO } from '../src/modules/servicio/foto.js';
let f: Fixture;
const base = '/juntas/1/reclamos';
const body = { categoria: 'reclamo', tipo: 'fuga', descripcion: 'Fuga 100% en A_B', datosFormulario: { urgente: true, numero: 2 } };
beforeAll(async () => { f = await startFixture(); },60000);
beforeEach(async () => { await f.reset(); });
afterAll(async () => { await f.close(); });
async function crear(access: string, extra: object = {}) {
  return (await f.req('POST',base,access,{ ...body,...extra },201)).json();
}
async function foto(access: string, id: number, bytes = JPEG, tipo = 'image/jpeg', status = 200) {
  const result = await f.app.inject({ method:'PUT',url:`${base}/${id}/foto`,headers:{ authorization:`Bearer ${access}`,'content-type':tipo },payload:bytes });
  expect(result.statusCode,result.body).toBe(status);
  return result;
}
it('alta con y sin conexión, detalle y auditoría sin contenidos sensibles',async () => {
  const access = await f.token();
  const sin = await crear(access);
  expect(sin).toMatchObject({ conexionId:null,conexionCodigo:null,abonadoNombre:null,estado:'abierto',respuesta:null,fechaRespuesta:null,respondidoPor:null,usuarioId:2,tieneFoto:false,datosFormulario:body.datosFormulario });
  const ids = await seedOperacion(f.db);
  const conexion = await conexionActiva(f,access,ids);
  const con = await crear(access,{ conexionId:conexion.conexionId,categoria:'consulta' });
  expect(con).toMatchObject({ conexionCodigo:'C-001',abonadoNombre:'Ana Lopez',categoria:'consulta' });
  expect((await f.req('GET',`${base}/${con.reclamoId}`,access)).json()).toEqual(con);
  for (const filtro of ['q=C-001','q=ana%20lopez',`conexionId=${conexion.conexionId}`]) {
    const lista = (await f.req('GET',`${base}?${filtro}`,access)).json();
    expect(lista.total).toBe(1); expect(lista.items[0].reclamoId).toBe(con.reclamoId);
  }
  const editado = (await f.req('PATCH',`${base}/${con.reclamoId}`,access,{conexionId:null,datosFormulario:{canal:'oficina'}})).json();
  expect(editado).toMatchObject({conexionId:null,conexionCodigo:null,abonadoNombre:null,datosFormulario:{canal:'oficina'}});
  const audits = (await f.db.query<{ detalle: object }>("SELECT detalle FROM bitacora WHERE accion='CREAR_RECLAMO'")).rows;
  expect(audits).toHaveLength(2);
  expect(JSON.stringify(audits)).not.toContain(body.descripcion);
  expect(sin).not.toHaveProperty('foto');
});
it('conexión ajena o inexistente devuelve 404 y no inserta ni edita',async () => {
  const access = await f.token(), ids = await seedOperacion(f.db);
  const conexion = await conexionActiva(f,access,ids);
  const root = await f.token('demo.root');
  await f.req('POST','/juntas/2/reclamos',root,{ ...body,conexionId:conexion.conexionId },404);
  await f.req('POST',base,access,{ ...body,conexionId:999999 },404);
  expect((await f.db.query('SELECT 1 FROM reclamos')).rows).toEqual([]);
  const own = (await f.req('POST','/juntas/2/reclamos',root,body,201)).json();
  await f.req('PATCH',`/juntas/2/reclamos/${own.reclamoId}`,root,{conexionId:conexion.conexionId},404);
  await f.req('GET',`${base}/${own.reclamoId}`,access,undefined,404);
  await f.req('PATCH',`${base}/${own.reclamoId}`,access,{descripcion:'Ajeno'},404);
  await f.req('POST',`${base}/${own.reclamoId}/respuesta`,access,{estado:'resuelto',respuesta:'Ajeno'},404);
  await f.req('GET',`${base}/${own.reclamoId}/foto`,access,undefined,404);
  await foto(access,own.reclamoId,JPEG,'image/jpeg',404);
  expect((await f.req('GET',`/juntas/2/reclamos/${own.reclamoId}`,root)).json()).toEqual(own);
});
it('lista filtra literalmente, fecha civil Honduras, orden y resumen global',async () => {
  const access = await f.token(), root = await f.token('demo.root');
  const first = await crear(access);
  const second = await crear(access,{ descripcion:'Otra',categoria:'solicitud',tipo:'cobro' });
  await f.req('POST',`${base}/${second.reclamoId}/respuesta`,access,{estado:'rechazado',respuesta:'No procede'});
  await f.req('POST','/juntas/2/reclamos',root,body,201);
  await f.db.query("UPDATE reclamos SET fecha='2026-11-13T02:00:00Z' WHERE junta_id=1",[]);
  const result = (await f.req('GET',base+'?desde=2026-11-12&hasta=2026-11-12',access)).json();
  expect(result.items.map((r: { reclamoId:number })=>r.reclamoId)).toEqual([second.reclamoId,first.reclamoId]);
  for (const q of ['%','_']) {
    const filtered = (await f.req('GET',base+'?q='+encodeURIComponent(q),access)).json();
    expect(filtered.total).toBe(1); expect(filtered.items[0].reclamoId).toBe(first.reclamoId);
  }
  const empty = (await f.req('GET',base+'?categoria=reclamo&tipo=fuga&estado=abierto&limit=1&offset=99',access)).json();
  expect(empty).toEqual({items:[],total:1,resumen:{abiertos:1,enProceso:0,resueltos:0,rechazados:1}});
  expect((await f.req('GET',base+'?desde=2026-11-13',access)).json().total).toBe(0);
  await f.req('GET',base+'?desde=2026-11-16&hasta=2026-11-15',access,undefined,400);
});
for (const final of ['resuelto','rechazado'] as const) for (const intermedio of [true,false]) {
  it(`transición ${intermedio?'en_proceso':'abierto'} a ${final} exige respuesta y termina`,async () => {
    const access = await f.token(), row = await crear(access);
    const url = `${base}/${row.reclamoId}`;
    await f.req('PATCH',url,access,{},400);
    await f.req('PATCH',url,access,{descripcion:'Editada'});
    if (intermedio) {
      const working = (await f.req('POST',url+'/respuesta',access,{estado:'en_proceso',respuesta:'Se revisa'})).json();
      expect(working.respondidoPor).toBe(2); expect(working.fechaRespuesta).toBeNull();
      await f.req('POST',url+'/respuesta',access,{estado:'en_proceso'},409);
      await f.req('PATCH',url,access,{descripcion:'No'},409);
    }
    await f.req('POST',url+'/respuesta',access,{estado:final},400);
    const result = (await f.req('POST',url+'/respuesta',access,{estado:final,respuesta:'Atendida'})).json();
    expect(result.respondidoPor).toBe(2); expect(Date.parse(result.fechaRespuesta)).toBeGreaterThanOrEqual(Date.parse(result.fecha));
    for (const estado of ['en_proceso','resuelto','rechazado']) await f.req('POST',url+'/respuesta',access,{estado,respuesta:'Otra'},409);
    await f.req('PATCH',url,access,{descripcion:'No'},409);
    await foto(access,row.reclamoId,JPEG,'image/jpeg',409);
  });
}
it('respuestas simultáneas solo resuelven una vez',async () => {
  const access = await f.token(), row = await crear(access);
  const tokens = [access,await f.token('demo.root')];
  const results = await Promise.all(tokens.map(token=>f.app.inject({method:'POST',url:`${base}/${row.reclamoId}/respuesta`,headers:{authorization:`Bearer ${token}`},payload:{estado:'resuelto',respuesta:'Atendida'}})));
  expect(results.map(r=>r.statusCode).sort()).toEqual([200,409]);
  expect((await f.db.query("SELECT 1 FROM bitacora WHERE accion='RESPONDER_RECLAMO'")).rows).toHaveLength(1);
});
it('foto valida firmas, tamaños, reemplazo y cabeceras seguras',async () => {
  const access = await f.token(), row = await crear(access);
  await f.req('GET',`${base}/${row.reclamoId}/foto`,access,undefined,404);
  for (const [bytes,tipo] of [[JPEG,'image/jpeg'],[PNG,'image/png'],[WEBP,'image/webp']] as const) {
    expect((await foto(access,row.reclamoId,bytes,tipo)).json().tieneFoto).toBe(true);
    const result = await f.req('GET',`${base}/${row.reclamoId}/foto`,access);
    expect(result.rawPayload).toEqual(bytes); expect(result.headers['content-type']).toContain(tipo);
    expect(result.headers['cache-control']).toBe('no-store');expect(result.headers['x-content-type-options']).toBe('nosniff');
  }
  await foto(access,row.reclamoId,PNG,'image/jpeg',400);
  await foto(access,row.reclamoId,Buffer.alloc(MAX_FOTO+1),'image/png',413);
  await foto(access,row.reclamoId,Buffer.from('texto'),'text/plain',415);
  const enProceso = (await f.req('POST',`${base}/${row.reclamoId}/respuesta`,access,{estado:'en_proceso'})).json();
  expect(enProceso).toMatchObject({respuesta:null,respondidoPor:null,fechaRespuesta:null});
  await foto(access,row.reclamoId);
  const audits = (await f.db.query<{detalle:object}>("SELECT detalle FROM bitacora WHERE accion='FOTO_RECLAMO'")).rows;
  expect(audits).toHaveLength(4);
  for (const audit of audits) expect(audit.detalle).toMatchObject({fields:['foto']});
});
it('rollback de alta, edición, respuesta y foto cuando falla la auditoría',async () => {
  const access = await f.token(), row = await crear(access);
  await f.db.exec("CREATE FUNCTION reject_reclamos_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.tabla='reclamos' THEN RAISE EXCEPTION 'privado'; END IF; RETURN NEW; END $$; CREATE TRIGGER reject_reclamos_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_reclamos_audit()");
  try {
    await f.req('POST',base,access,body,500);
    await f.req('PATCH',`${base}/${row.reclamoId}`,access,{descripcion:'Secreto'},500);
    await f.req('POST',`${base}/${row.reclamoId}/respuesta`,access,{estado:'resuelto',respuesta:'Secreto'},500);
    await foto(access,row.reclamoId,JPEG,'image/jpeg',500);
    expect((await f.req('GET',`${base}/${row.reclamoId}`,access)).json()).toEqual(row);
    expect((await f.db.query('SELECT 1 FROM reclamos')).rows).toHaveLength(1);
  } finally { await f.db.exec('DROP TRIGGER reject_reclamos_audit ON bitacora; DROP FUNCTION reject_reclamos_audit()'); }
});
it('cada ruta comprueba sesión, permisos y junta; permisos parciales',async () => {
  const access = await f.token(), row = await crear(access), none = await f.token('demo.tesorero');
  const routes: [HTTPMethods,string,object|undefined][] = [['GET',base,undefined],['POST',base,body],['GET',`${base}/${row.reclamoId}`,undefined],['PATCH',`${base}/${row.reclamoId}`,{descripcion:'Cambio'}],['POST',`${base}/${row.reclamoId}/respuesta`,{estado:'en_proceso'}],['GET',`${base}/${row.reclamoId}/foto`,undefined],['PUT',`${base}/${row.reclamoId}/foto`,JPEG]];
  for (const [method,url,payload] of routes) {
    const headers = method==='PUT'?{'content-type':'image/jpeg'}:{};
    const call = (token?:string,path=url)=>f.app.inject({method,url:path,headers:{...headers,...(token?{authorization:`Bearer ${token}`}:{})},...(payload?{payload}:{})});
    expect((await call()).statusCode).toBe(401);expect((await call(none)).statusCode).toBe(403);
    expect((await call(access,url.replace('/juntas/1','/juntas/2'))).statusCode).toBe(403);
  }
  for (const code of ['reclamos.ver','reclamos.crear']) {
    await f.db.exec('DELETE FROM roles_permisos WHERE rol_id=3');
    await f.db.query('INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos WHERE codigo=$1',[code]);
    const partial = await f.token('demo.tesorero');
    await f.req('POST',`${base}/${row.reclamoId}/respuesta`,partial,{estado:'en_proceso'},403);
    if (code==='reclamos.ver') await f.req('POST',base,partial,body,403);
    else await crear(partial);
  }
  await f.db.query("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=2",[]);
  for (const [method,url,payload] of routes) {
    const result = await f.app.inject({method,url,headers:{authorization:`Bearer ${access}`,...(method==='PUT'?{'content-type':'image/jpeg'}:{})},...(payload?{payload}:{})});
    expect(result.statusCode).toBe(401);
  }
  const spec = (await f.app.inject('/docs/json')).json();
  const paths = Object.entries(spec.paths).filter(([path])=>path.includes('/reclamos'));
  expect(paths).toHaveLength(4);
  expect(paths.flatMap(([,methods])=>Object.values(methods as object))).toHaveLength(7);
  for (const [,methods] of paths) for (const operation of Object.values(methods as Record<string,{security:unknown}>)) expect(operation.security).toEqual([{bearerAuth:[]}]);
  const absent = await f.app.inject('/juntas/1/reclamos-inexistente');
  expect(absent.statusCode).toBe(404);expect(absent.body).toContain('Ruta no encontrada:');
});
