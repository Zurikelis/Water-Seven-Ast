import { createIntegrationDatabase, type IntegrationDatabase } from './integration-database.js';
import { beforeAll,beforeEach,afterAll,expect,it } from 'vitest';
import type { FastifyInstance,HTTPMethods } from 'fastify';
import { seedDevelopmentFixture } from '../scripts/development-fixture.js';
import { LocalSecurityPool } from '../scripts/local-security-db.js';
import { buildApp } from '../src/app.js';
import { SecurityRepository } from '../src/security/repository.js';
import { SecurityService } from '../src/security/service.js';
import { hashPassword } from '../src/security/crypto.js';
import { reiniciarDatosDePrueba, testConfig } from './helpers.js';
import { PostgresCalendarioRepository } from '../src/modules/juntas/calendario.repository.js';
import { inspectSecuritySchema } from '../src/security/schema-readiness.js';
let db:IntegrationDatabase,app:FastifyInstance,hash:string;
const password='Temporal.segura.2026!';
beforeAll(async()=>{
 const fixture=await createIntegrationDatabase();db=fixture.db;hash=await hashPassword(password);
 const service=await SecurityService.create(new SecurityRepository(fixture.pool),'testing-secret-with-at-least-thirty-two-bytes',{async sendReset(){}});
 app=await buildApp(testConfig(),{security:{service,secureCookie:false,sameSite:'lax',allowedOrigins:['http://localhost:5173'],rateLimitMax:1000}});await app.ready();
},60000);
beforeEach(async()=>{await reiniciarDatosDePrueba(db);await seedDevelopmentFixture(db,hash);});
afterAll(async()=>{await app?.close();await db?.close();});
async function token(user='demo.admin_a') {const r=await app.inject({method:'POST',url:'/auth/login',payload:{login:user,password}});expect(r.statusCode,r.body).toBe(200);return r.json().accessToken as string;}
async function req(method:HTTPMethods,url:string,access:string,payload?:object,status=200) {
 const response=await app.inject({method,url,headers:{authorization:`Bearer ${access}`},...(payload?{payload}:{})});expect(response.statusCode,response.body).toBe(status);return response;
}
async function sector(access:string,junta=1,nombre='Centro') {return (await req('POST',`/juntas/${junta}/sectores`,access,{nombre},201)).json().sectorId as number;}
async function tipo(access:string,junta=1) {return (await req('POST',`/juntas/${junta}/tipos-tarifa`,access,{nombre:'General',codigo:'GENERAL'},201)).json().tipoTarifaId as number;}

it('V26: runtime protege las rutas reales; GET /juntas conserva el contrato existente',async()=>{
 for(const url of ['/juntas/1','/juntas/1/configuracion','/juntas/1/sectores','/juntas/1/calles','/juntas/1/tipos-tarifa','/juntas/1/tarifas','/juntas/1/bitacora','/bitacora']) expect((await app.inject(url)).statusCode,url).toBe(401);
 const access=await token();const list=(await req('GET','/juntas',access)).json();expect(list).toEqual([{id:1,name:'Demo Junta A',active:true}]);
 const spec=(await app.inject('/docs/json')).json();expect(spec.paths['/juntas'].get).toBeDefined();expect(spec.paths['/juntas'].post).toBeDefined();
 expect(spec.paths['/juntas/{juntaId}/sectores'].post.security).toEqual([{bearerAuth:[]}]);expect(spec.paths['/juntas/{juntaId}/configuracion'].get.responses['200']).toBeDefined();
 expect(spec.paths['/juntas/{juntaId}'].get.parameters.map((p:{name:string})=>p.name)).toEqual(['juntaId']);
 expect(spec.paths['/juntas/{juntaId}/sectores/{registroId}'].patch.parameters.every((p:{required:boolean})=>p.required)).toBe(true);
});
it('V26: permisos reales de junta, rol y cambio temporal bloquean las operaciones',async()=>{
 const admin=await token(),treasurer=await token('demo.tesorero');
 for(const access of [treasurer]) for(const url of ['/juntas/1','/juntas/1/sectores','/juntas/1/bitacora']) await req('GET',url,access,undefined,403);
 await req('GET','/juntas/2/sectores',admin,undefined,403);await req('POST','/juntas',admin,{nombre:'No autorizado'},403);
 await db.exec('UPDATE usuarios SET debe_cambiar_password=true WHERE usuario_id=2');const changed=await token();await req('GET','/juntas/1/sectores',changed,undefined,403);
});
it('V27: juntas usan campos vigentes, logo binario y estados protegidos',async()=>{
 const root=await token('demo.root'),admin=await token();
 const created=(await req('POST','/juntas',root,{nombre:'Nueva',direccion:'Centro',logoBase64:'aG9sYQ=='},201)).json();expect(created.logoBase64).toBe('aG9sYQ==');
 expect((await db.query<{hex:string}>("SELECT encode(logo,'hex') AS hex FROM juntas WHERE junta_id=$1",[created.id])).rows[0]!.hex).toBe('686f6c61');
 await req('PATCH','/juntas/1',admin,{nombre:'Renombrada'});expect((await req('GET','/juntas/1',admin)).json().nombre).toBe('Renombrada');
 await req('PATCH','/juntas/1',admin,{activa:false},403);await req('PATCH','/juntas/1/estado',root,{activa:false},409);
 await req('PATCH',`/juntas/${created.id}/estado`,root,{activa:false},204);await req('PATCH',`/juntas/${created.id}/estado`,root,{activa:true},204);
 await req('POST','/juntas',root,{nombre:'Antigua',departamento:'Sin columna'},400);
});
it('V27: configuracion persiste en juntas con HNL, dia 1-28 e importes exactos',async()=>{
 const access=await token();const original=(await req('GET','/juntas/1/configuracion',access)).json();expect(original.moneda).toBe('HNL');
 expect(original).not.toHaveProperty('multaInasistencia');expect(original).not.toHaveProperty('costoReposicionTalonario');
 await req('PATCH','/juntas/1/configuracion',access,{costoPegue:'1234.56',diaVencimientoMes:28});
 const stored=(await req('GET','/juntas/1/configuracion',access)).json();expect(stored.costoPegue).toBe('1234.56');expect(stored.mesesSuspension).toBe(original.mesesSuspension);
 expect((await db.query<{amount:string}>('SELECT costo_pegue::text AS amount FROM juntas WHERE junta_id=1')).rows[0]!.amount).toBe('1234.56');
 for(const body of [{diaVencimientoMes:29},{moneda:'USD'},{costoPegue:1.234},{costoPegue:1.0000001},{costoPegue:'10000000000.00'},{},{campoAjeno:true},{multaInasistencia:'10.00'},{costoReposicionTalonario:'10.00'},{reposicionTalonario:'10.00'}]) await req('PATCH','/juntas/1/configuracion',access,body,400);
 await req('PUT','/juntas/1/configuracion',access,{...stored,mesesSuspension:6});
});
it('V27: sectores/calles persisten, estados funcionan y consultas recorren pertenencia',async()=>{
 const access=await token(),s=await sector(access);
 const calle=(await req('POST','/juntas/1/calles',access,{nombre:'Principal',sectorId:s},201)).json();expect(calle.juntaId).toBe(1);
 await req('PATCH',`/juntas/1/sectores/${s}`,access,{nombre:'Norte'});await req('PATCH',`/juntas/1/calles/${calle.calleId}`,access,{nombre:'Secundaria'});
 await req('PATCH',`/juntas/1/sectores/${s}/estado`,access,{activo:false},204);await req('PATCH',`/juntas/1/calles/${calle.calleId}/estado`,access,{activa:false},204);
 expect((await req('GET','/juntas/1/calles?sectorId='+s,access)).json()[0]).toMatchObject({nombre:'Secundaria',activa:false,sectorNombre:'Norte'});
 await req('POST','/juntas/1/calles',access,{nombre:'Sin sector'},400);await req('POST','/juntas/1/sectores',access,{nombre:'Norte'},409);
});
it('V4,V27: ni root puede introducir relacion cruzada o junta distinta en el cuerpo',async()=>{
 const root=await token('demo.root'),s=await sector(root,1),other=await sector(root,2,'Sur');
 await req('POST','/juntas/1/sectores',root,{nombre:'Cruce',juntaId:2},400);
 await req('POST','/juntas/1/calles',root,{nombre:'Cruce',sectorId:other},404);
 const calle=(await req('POST','/juntas/1/calles',root,{nombre:'Valida',sectorId:s},201)).json();
 await req('PATCH',`/juntas/1/calles/${calle.calleId}`,root,{sectorId:other},404);
 await req('PATCH',`/juntas/2/calles/${calle.calleId}`,root,{nombre:'Ajena'},404);
});
it('V27: tipos/tarifas respetan codigo, decimal y exclusion de vigencias',async()=>{
 const access=await token(),id=await tipo(access);
 const first=(await req('POST','/juntas/1/tarifas',access,{tipoTarifaId:id,montoMensual:'123.45',vigenteDesde:'2026-01-01',vigenteHasta:'2026-01-31'},201)).json();expect(first.montoMensual).toBe(123.45);
 await req('POST','/juntas/1/tarifas',access,{tipoTarifaId:id,montoMensual:200,vigenteDesde:'2026-01-20'},409);
 await req('POST','/juntas/1/tarifas',access,{tipoTarifaId:id,montoMensual:200,vigenteDesde:'2026-02-01'},201);
 await req('PATCH',`/juntas/1/tarifas/${first.tarifaId}`,access,{vigenteHasta:'2026-02-05'},409);
 expect((await req('GET',`/juntas/1/tipos-tarifa/${id}/tarifas`,access)).json()).toHaveLength(2);
 await req('PATCH',`/juntas/1/tipos-tarifa/${id}`,access,{descripcion:'Actualizada'});await req('PATCH',`/juntas/1/tipos-tarifa/${id}/estado`,access,{activo:false},204);
 expect((await req('GET','/juntas/1/tipos-tarifa',access)).json()[0]).toMatchObject({codigo:'GENERAL',descripcion:'Actualizada',activo:false});
});
it('V27: fechas, montos y relaciones de tarifas invalidas no producen escrituras',async()=>{
 const root=await token('demo.root'),id=await tipo(root,2);await req('POST','/juntas/1/tarifas',root,{tipoTarifaId:id,montoMensual:100,vigenteDesde:'2026-01-01'},404);
 const own=await tipo(root,1);
 for(const body of [{montoMensual:0,vigenteDesde:'2026-01-01'},{montoMensual:1.234,vigenteDesde:'2026-01-01'},{montoMensual:100,vigenteDesde:'2026-02-30'},{montoMensual:100,vigenteDesde:'2026-03-01',vigenteHasta:'2026-01-01'}]) await req('POST','/juntas/1/tarifas',root,{tipoTarifaId:own,...body},400);
 expect((await req('GET','/juntas/1/tarifas',root)).json()).toEqual([]);
});
it('V7,V26: modificacion y bitacora comparten transaccion y apuntan al registro correcto',async()=>{
 const access=await token(),s=await sector(access);
 const calle=(await req('POST','/juntas/1/calles',access,{nombre:'Primera',sectorId:s},201)).json();
 const rows=(await db.query<{registro_id:number;detalle:{module:string;fields:string[]}}>("SELECT registro_id,detalle FROM bitacora WHERE accion='CREAR_CALLE'")).rows;
 expect(Number(rows[0]!.registro_id)).toBe(calle.calleId);expect(rows[0]!.detalle).toEqual({module:'catalogos',fields:['sectorId','nombre']});
 await db.exec(`CREATE FUNCTION reject_catalog_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion='CREAR_SECTOR' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END; $$;
  CREATE TRIGGER reject_catalog_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_catalog_audit();`);
 try {await req('POST','/juntas/1/sectores',access,{nombre:'Rollback'},500);expect((await req('GET','/juntas/1/sectores',access)).json().some((r:{nombre:string})=>r.nombre==='Rollback')).toBe(false);}
 finally {await db.exec('DROP TRIGGER reject_catalog_audit ON bitacora;DROP FUNCTION reject_catalog_audit();');}
});
it('V26: bitacora filtra por junta y pagina, solo root consulta global, no expone detalle arbitrario',async()=>{
 const root=await token('demo.root'),admin=await token();await sector(root,1,'Uno');await sector(root,2,'Dos');
 const logins=(await req('GET','/juntas/1/bitacora?accion=LOGIN',admin)).json();expect(logins.length).toBeGreaterThan(0);expect(logins[0].ipOrigen).toBe('127.0.0.1');
 await db.exec(`INSERT INTO bitacora(junta_id,usuario_id,accion,detalle) VALUES(1,1,'EXTERNA','{"token":"private","password":"private","module":"test"}');`);
 const local=(await req('GET','/juntas/1/bitacora?limit=1',admin)).json();expect(local).toHaveLength(1);expect(local[0].detalle).toEqual({module:'test'});
 const all=(await req('GET','/bitacora?accion=CREAR_SECTOR',root)).json();expect(all).toHaveLength(2);expect(new Set(all.map((r:{juntaId:number})=>r.juntaId))).toEqual(new Set([1,2]));
 await req('GET','/bitacora',admin,undefined,403);await req('GET','/juntas/2/bitacora',admin,undefined,403);await req('GET','/juntas/1/bitacora?limit=101',admin,undefined,400);
});
it('V26: cambios de rol e inactivacion de junta se aplican en la siguiente operacion',async()=>{
 const access=await token();await req('GET','/juntas/1/sectores',access);
 await db.exec('DELETE FROM usuarios_roles WHERE usuario_id=2');await req('POST','/juntas/1/sectores',access,{nombre:'No permitido'},403);
 const root=await token('demo.root');await req('PATCH','/juntas/2/estado',root,{activa:false},204);await req('GET','/juntas/2/sectores',root,undefined,403);
});
it('V28: calendario por fecha sustituye contrato semanal sin montar persistencia antigua',async()=>{
 const access=await token();await req('GET','/juntas/1/calendario?desde=2026-11-01&hasta=2026-11-30',access);
 await req('POST','/juntas/1/calendario',access,{sectorId:1,diaSemana:1,horaInicio:'06:00',horaFin:'08:00'},400);
 const repository=new PostgresCalendarioRepository(new LocalSecurityPool(db));await expect(repository.findByJunta()).rejects.toThrow('Calendario pendiente');
});
it('V27: comprobacion de arranque detecta columnas operativas y exclusion de tarifas faltantes',async()=>{
 const pool=new LocalSecurityPool(db);expect((await inspectSecuritySchema(pool)).ready).toBe(true);
 await db.exec('BEGIN;ALTER TABLE sectores RENAME COLUMN estado TO estado_faltante;ALTER TABLE tarifas DROP CONSTRAINT ex_tarifas_sin_traslape;');
 try {
  const result=await inspectSecuritySchema(pool);expect(result.ready).toBe(false);expect(result.pending).toContain('sectores.estado');expect(result.pending).toContain('ex_tarifas_sin_traslape');
 } finally {await db.exec('ROLLBACK');}
});
it('V31: tipos conservan requisitos y no duplican combinaciones activas en una junta',async()=>{
 const access=await token();
 const general=(await req('POST','/juntas/1/tipos-tarifa',access,{nombre:'General'},201)).json();
 expect(general).toMatchObject({requiereTerceraEdad:false,requiereCisterna:false});
 const cisterna=(await req('POST','/juntas/1/tipos-tarifa',access,{nombre:'Con cisterna',requiereCisterna:true},201)).json();
 const duplicate=await req('POST','/juntas/1/tipos-tarifa',access,{nombre:'Otro general'},409);expect(duplicate.json().error.message).toContain('combinación');
 await req('PATCH',`/juntas/1/tipos-tarifa/${cisterna.tipoTarifaId}`,access,{requiereCisterna:false},409);
 expect((await req('GET','/juntas/1/tipos-tarifa',access)).json().find((t:{tipoTarifaId:number})=>t.tipoTarifaId===cisterna.tipoTarifaId).requiereCisterna).toBe(true);
 await req('PATCH',`/juntas/1/tipos-tarifa/${general.tipoTarifaId}`,access,{requiereTerceraEdad:true});
 expect((await req('GET','/juntas/1/tipos-tarifa',access)).json().find((t:{tipoTarifaId:number})=>t.tipoTarifaId===general.tipoTarifaId).requiereTerceraEdad).toBe(true);
});
it('V30: tipo y tarifa inicial se crean juntos y auditoria fallida revierte ambos',async()=>{
 const access=await token();
 const value=(await req('POST','/juntas/1/tipos-tarifa',access,{nombre:'Con precio',tarifaInicial:{montoMensual:'125.50',vigenteDesde:'2026-01-01'}},201)).json();
 expect((await req('GET',`/juntas/1/tipos-tarifa/${value.tipoTarifaId}/tarifas`,access)).json()[0].montoMensual).toBe(125.5);
 await db.exec(`CREATE FUNCTION fail_initial_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion='CREAR_TARIFA' THEN RAISE EXCEPTION 'audit failed'; END IF; RETURN NEW; END; $$;CREATE TRIGGER fail_initial_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION fail_initial_audit();`);
 try {
  await req('POST','/juntas/1/tipos-tarifa',access,{nombre:'Sin parcial',requiereCisterna:true,tarifaInicial:{montoMensual:100,vigenteDesde:'2026-01-01'}},500);
  expect((await req('GET','/juntas/1/tipos-tarifa',access)).json().some((r:{nombre:string})=>r.nombre==='Sin parcial')).toBe(false);
 }finally{await db.exec('DROP TRIGGER fail_initial_audit ON bitacora;DROP FUNCTION fail_initial_audit();');}
});
it('V30: reemplazo cierra tarifa anterior y crea la nueva atomicamente',async()=>{
 const access=await token(),id=await tipo(access);
 const first=(await req('POST','/juntas/1/tarifas',access,{tipoTarifaId:id,montoMensual:100,vigenteDesde:'2026-01-01'},201)).json();
 await req('POST','/juntas/1/tarifas',access,{tipoTarifaId:id,montoMensual:200,vigenteDesde:'2026-02-01',reemplazarVigente:true},201);
 const rows=(await req('GET','/juntas/1/tarifas',access)).json();expect(rows).toHaveLength(2);expect(rows.find((r:{tarifaId:number})=>r.tarifaId===first.tarifaId).vigenteHasta).toBe('2026-01-31');
 await req('POST','/juntas/1/tarifas',access,{tipoTarifaId:id,montoMensual:300,vigenteDesde:'2026-01-15',reemplazarVigente:true},409);
 expect((await req('GET','/juntas/1/tarifas',access)).json()).toEqual(rows);
});
it('V30: fallo auditando reemplazo no cierra la tarifa vigente',async()=>{
 const access=await token(),id=await tipo(access);
 await req('POST','/juntas/1/tarifas',access,{tipoTarifaId:id,montoMensual:100,vigenteDesde:'2026-01-01'},201);
 await db.exec(`CREATE FUNCTION fail_replacement_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion='CREAR_TARIFA' THEN RAISE EXCEPTION 'audit failed'; END IF; RETURN NEW; END; $$;CREATE TRIGGER fail_replacement_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION fail_replacement_audit();`);
 try {
  await req('POST','/juntas/1/tarifas',access,{tipoTarifaId:id,montoMensual:200,vigenteDesde:'2026-02-01',reemplazarVigente:true},500);
  const rows=(await req('GET','/juntas/1/tarifas',access)).json();expect(rows).toHaveLength(1);expect(rows[0].vigenteHasta).toBeNull();
 }finally{await db.exec('DROP TRIGGER fail_replacement_audit ON bitacora;DROP FUNCTION fail_replacement_audit();');}
});

const calendarioRange='desde=2026-11-01&hasta=2026-11-30';
const ciclo={cicloDias:2,horasTurno:'2.00',fechaBase:'2026-11-01',horaInicio:'06:00'};
it('V32: calendario conserva fecha civil, evita traslapes, edita y cancela sin borrar historial',async()=>{
 const access=await token(),s=await sector(access);
 const created=(await req('POST','/juntas/1/calendario',access,{sectorId:s,fecha:'2026-11-05',horaInicio:'06:00',horaFin:'08:00',observaciones:'Turno de prueba'},201)).json();
 expect(created).toMatchObject({fecha:'2026-11-05',horaInicio:'06:00:00',estado:'programada',inicioReal:null});
 await req('POST','/juntas/1/calendario',access,{sectorId:s,fecha:'2026-11-05',horaInicio:'07:59',horaFin:'09:00'},409);
 await req('PATCH',`/juntas/1/calendario/${created.distribucionId}`,access,{horaInicio:'08:00'},400);
 await req('PATCH',`/juntas/1/calendario/${created.distribucionId}`,access,{observaciones:'Editado',horaFin:'08:00:36'});
 const list=(await req('GET',`/juntas/1/calendario?${calendarioRange}&sectorId=${s}&limit=1`,access)).json();expect(list[0]).toMatchObject({observaciones:'Editado',horaFin:'08:00:36'});
 await req('PATCH',`/juntas/1/calendario/${created.distribucionId}/estado`,access,{estado:'cancelada'});
 expect((await req('GET',`/juntas/1/calendario?${calendarioRange}&estado=cancelada`,access)).json()).toHaveLength(1);
 await req('PATCH',`/juntas/1/calendario/${created.distribucionId}`,access,{observaciones:'No cambiar'},409);
 expect((await db.query('SELECT 1 FROM distribucion_programada WHERE distribucion_id=$1',[created.distribucionId])).rows).toHaveLength(1);
 const audit=(await req('GET','/juntas/1/bitacora?tabla=distribucion_programada',access)).json();expect(audit.map((r:{accion:string})=>r.accion)).toEqual(expect.arrayContaining(['CREAR_TURNO','EDITAR_TURNO','CANCELAR_TURNO']));
});
it('V4/V32: calendario requiere permiso y sector activo de su junta, incluso con root',async()=>{
 const access=await token(),root=await token('demo.root'),other=await sector(root,2);
 const body={sectorId:other,fecha:'2026-11-05',horaInicio:'06:00',horaFin:'08:00'};
 await req('POST','/juntas/1/calendario',root,body,404);
 await req('GET',`/juntas/2/calendario?${calendarioRange}`,access,undefined,403);
 await req('GET',`/juntas/1/calendario?${calendarioRange}`,await token('demo.tesorero'),undefined,403);
 const s=await sector(access);await req('PATCH',`/juntas/1/sectores/${s}/estado`,access,{activo:false},204);
 await req('POST','/juntas/1/calendario',access,{...body,sectorId:s},404);
 expect((await app.inject(`/juntas/1/calendario?${calendarioRange}`)).statusCode).toBe(401);
 const row=(await req('POST','/juntas/2/calendario',root,body,201)).json();
 await req('PATCH',`/juntas/1/calendario/${row.distribucionId}`,root,{observaciones:'Ajeno'},404);
});
it('V33: ciclo genera solo sectores activos y repetir rango no duplica turnos',async()=>{
 const access=await token(),s=await sector(access),second=await sector(access,1,'Segundo'),inactive=await sector(access,1,'Inactivo');
 await req('PATCH',`/juntas/1/sectores/${inactive}/estado`,access,{activo:false},204);
 await req('PUT','/juntas/1/calendario/configuracion',access,ciclo);
 expect((await req('GET','/juntas/1/calendario/configuracion',access)).json()).toMatchObject({cicloDias:2,horasTurno:'2.00',fechaBase:'2026-11-01'});
 const range={desde:'2026-11-01',hasta:'2026-11-04'};
 expect((await req('POST','/juntas/1/calendario/generar',access,range)).json().generados).toBe(4);
 expect((await req('POST','/juntas/1/calendario/generar',access,range)).json().generados).toBe(0);
 const rows=(await req('GET',`/juntas/1/calendario?${calendarioRange}`,access)).json();expect(rows).toHaveLength(4);expect(rows.map((r:{sectorId:number})=>r.sectorId)).toEqual([s,second,s,second]);
 expect(rows.every((r:{horaInicio:string;horaFin:string})=>r.horaInicio==='06:00:00'&&r.horaFin==='08:00:00')).toBe(true);
});
it('V33: calendario rechaza configuración/rangos inválidos y turnos que llegan a medianoche',async()=>{
 const access=await token();await sector(access);
 await req('POST','/juntas/1/calendario/generar',access,{desde:'2026-11-01',hasta:'2026-11-02'},400);
 for(const body of [{...ciclo,cicloDias:0},{...ciclo,horasTurno:'0.00'},{...ciclo,horasTurno:1.234},{...ciclo,fechaBase:'2026-02-30'},{...ciclo,horaInicio:'24:00'}])await req('PUT','/juntas/1/calendario/configuracion',access,body,400);
 await req('PUT','/juntas/1/calendario/configuracion',access,{...ciclo,horasTurno:'18.00'});
 await req('POST','/juntas/1/calendario/generar',access,{desde:'2026-11-01',hasta:'2026-11-02'},400);
 await req('GET','/juntas/1/calendario?desde=2026-11-02&hasta=2026-11-01',access,undefined,400);
 await req('GET','/juntas/1/calendario?desde=2025-01-01&hasta=2026-11-01',access,undefined,400);
});
it('V7/V33: conflicto o fallo de auditoría revierte lote completo de generación',async()=>{
 const access=await token(),s=await sector(access);await req('PUT','/juntas/1/calendario/configuracion',access,ciclo);
 await req('POST','/juntas/1/calendario',access,{sectorId:s,fecha:'2026-11-01',horaInicio:'07:00',horaFin:'09:00'},201);
 await req('POST','/juntas/1/calendario/generar',access,{desde:'2026-11-01',hasta:'2026-11-04'},409);
 expect((await db.query('SELECT 1 FROM distribucion_programada')).rows).toHaveLength(1);
 await db.exec(`CREATE FUNCTION fail_calendar_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion='GENERAR_DISTRIBUCION' THEN RAISE EXCEPTION 'audit failed'; END IF; RETURN NEW; END; $$;CREATE TRIGGER fail_calendar_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION fail_calendar_audit();`);
 try{await req('POST','/juntas/1/calendario/generar',access,{desde:'2026-11-05',hasta:'2026-11-08'},500);expect((await db.query('SELECT 1 FROM distribucion_programada')).rows).toHaveLength(1);}
 finally{await db.exec('DROP TRIGGER fail_calendar_audit ON bitacora;DROP FUNCTION fail_calendar_audit();');}
});
it('V32: turnos iniciados/completados son de solo lectura en programación',async()=>{
 const access=await token(),s=await sector(access);
 const row=(await req('POST','/juntas/1/calendario',access,{sectorId:s,fecha:'2026-11-01',horaInicio:'06:00',horaFin:'08:00'},201)).json();
 await db.query("UPDATE distribucion_programada SET estado='en_curso',inicio_real=now() WHERE distribucion_id=$1",[row.distribucionId]);
 await req('PATCH',`/juntas/1/calendario/${row.distribucionId}`,access,{fecha:'2026-11-02'},409);
 await req('PATCH',`/juntas/1/calendario/${row.distribucionId}/estado`,access,{estado:'cancelada'},409);
 await req('PATCH',`/juntas/1/calendario/${row.distribucionId}/estado`,access,{estado:'completada'},400);
});
