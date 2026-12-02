import { afterAll,beforeAll,beforeEach,expect,it } from 'vitest';
import { startFixture,type Fixture } from './helpers-integration.js';
import { AlmacenamientoFotosMemoria } from './almacenamiento-fotos-memoria.js';
const frontendFoto = await import(new URL('../../Frontend/src/lib/modulos/contratos-foto-perfil.ts', import.meta.url).href);
const storage=new AlmacenamientoFotosMemoria();
let f:Fixture;
const png=Buffer.from([137,80,78,71,13,10,26,10,1]);
beforeAll(async()=>{f=await startFixture(undefined,{almacenamientoFotos:storage});},60000);
beforeEach(async()=>{await f.reset();storage.reset();});
afterAll(async()=>{await f.close();});
const put=(token:string,bytes=png,tipo='image/png')=>f.app.inject({method:'PUT',url:'/auth/me/foto',headers:{authorization:`Bearer ${token}`,'content-type':tipo},payload:bytes});
const key=async()=>(await f.db.query<{clave:string}>('SELECT clave FROM usuarios_fotos WHERE usuario_id=2')).rows[0]!.clave;

it('V66: subir, firmar cinco minutos y reemplazar; borra anterior después del commit',async()=>{
  const a=await f.token(),r=await put(a);
  frontendFoto.fotoGuardadaSchema.parse(r.json());
  expect(r.statusCode,r.body).toBe(200);expect(r.json().url).toContain('segundos=300');
  expect(Date.parse(r.json().expiraEn)-Date.now()).toBeGreaterThan(290000);
  expect(r.json().actualizadaEn).toMatch(/Z$/);
  const old=await key();expect(old).toMatch(/^usuarios\/2\/[0-9a-f-]+\.png$/);expect(storage.objetos.get(old)?.bytes).toEqual(png);
  storage.alBorrar=async borrar=>{if(borrar===old){expect(await key()).not.toBe(old);expect((await f.db.query("SELECT 1 FROM bitacora WHERE accion='FOTO_PERFIL_ACTUALIZAR'")).rows).toHaveLength(2);}};
  const replacement=await put(a,Buffer.from([255,216,255,1]),'image/jpeg');expect(replacement.statusCode,replacement.body).toBe(200);
  expect(storage.objetos.has(old)).toBe(false);expect(storage.objetos.size).toBe(1);
  const own=(await f.req('GET','/auth/me/foto',a)).json();expect(Object.keys(own).sort()).toEqual(['expiraEn','url']);
  frontendFoto.fotoPerfilSchema.parse(own);
  expect((await f.req('GET','/juntas/1/usuarios',a)).body).not.toContain('firma=privada');
});

it('V66: tipo, firma, vacío y límite binario',async()=>{
  const a=await f.token();
  for(const [bytes,tipo,status] of [[png,'image/gif',415],[Buffer.from('falsa'),'image/png',400],[Buffer.alloc(0),'image/png',400],[Buffer.alloc(2097153),'image/png',413]] as const){
    const r=await put(a,bytes,tipo);expect(r.statusCode,r.body).toBe(status);
  }
  expect(storage.objetos.size).toBe(0);expect((await f.db.query('SELECT 1 FROM usuarios_fotos')).rows).toEqual([]);
  expect((await put(a,png,'image/jpeg')).statusCode).toBe(400);
});

it('V66: auditoría fallida compensa objeto nuevo y conserva foto anterior',async()=>{
  const a=await f.token();await put(a);const old=await key();
  await f.db.exec("CREATE FUNCTION reject_photo_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion LIKE 'FOTO_PERFIL_%' THEN RAISE EXCEPTION 'privado'; END IF; RETURN NEW; END $$; CREATE TRIGGER reject_photo_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_photo_audit()");
  try {
    expect((await put(a)).statusCode).toBe(500);expect(await key()).toBe(old);expect([...storage.objetos.keys()]).toEqual([old]);
    await f.req('DELETE','/auth/me/foto',a,undefined,500);expect(await key()).toBe(old);expect(storage.objetos.has(old)).toBe(true);
  } finally {await f.db.exec('DROP TRIGGER reject_photo_audit ON bitacora; DROP FUNCTION reject_photo_audit()');}
});

it('V66: borrado viejo fallido conserva éxito; delete confirma fila y auditoría antes de borrar objeto',async()=>{
  const a=await f.token();await put(a);storage.falloBorrar=true;
  expect((await put(a)).statusCode).toBe(200);expect(storage.objetos.size).toBe(2);
  storage.falloBorrar=false;const current=await key();
  storage.alBorrar=async k=>{if(k===current)expect((await f.db.query('SELECT 1 FROM usuarios_fotos WHERE usuario_id=2')).rows).toEqual([]);};
  await f.req('DELETE','/auth/me/foto',a,undefined,204);expect(storage.objetos.has(current)).toBe(false);
  await f.req('GET','/auth/me/foto',a,undefined,404);
});

it('V66: permisos foto ajena, usuario inactivo, sin junta común 404, solo superadmin borra ajena',async()=>{
  const a=await f.token();await put(a);
  await f.req('GET','/usuarios/2/foto',a);
  await f.req('GET','/usuarios/2/foto',await f.token('demo.admin_b'),undefined,404);
  await f.req('GET','/usuarios/2/foto',await f.token('demo.tesorero'),undefined,403);
  await f.req('DELETE','/usuarios/2/foto',a,undefined,403);
  const root=await f.token('demo.root');
  await f.db.exec("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=2");
  await f.req('GET','/usuarios/2/foto',root);
  await f.req('DELETE','/usuarios/2/foto',root,undefined,204);
  expect((await f.app.inject('/auth/me/foto')).statusCode).toBe(401);
});

it('V66: contraseña pendiente y sesión revocada no suben; errores storage 502 seguros y auditoría sin secretos',async()=>{
  const a=await f.token();storage.falloSubir=true;const failure=await put(a);
  expect(failure.statusCode).toBe(502);expect(failure.json().error.code).toBe('ALMACENAMIENTO_NO_DISPONIBLE');expect(failure.body).not.toContain('privada');
  storage.falloSubir=false;storage.falloFirmar=true;expect((await put(a)).statusCode).toBe(502);expect(storage.objetos.size).toBe(0);storage.falloFirmar=false;
  await put(a);
  const audit=JSON.stringify((await f.db.query('SELECT detalle FROM bitacora WHERE accion LIKE \'FOTO_PERFIL_%\'')).rows);
  expect(audit).not.toMatch(/firma|https|bytes|privad|usuarios\//);
  await f.db.exec('UPDATE usuarios SET debe_cambiar_password=true WHERE usuario_id=2');
  const pending=await f.token();expect((await put(pending)).statusCode).toBe(403);
  expect((await put(a)).statusCode).toBe(401);
});

it('V66: sin configuración las cinco rutas devuelven 503 y health/auth siguen funcionando',async()=>{
  const no=await startFixture();
  try {
    await no.reset();const a=await no.token('demo.root');
    for(const [method,url] of [['GET','/auth/me/foto'],['PUT','/auth/me/foto'],['DELETE','/auth/me/foto'],['GET','/usuarios/2/foto'],['DELETE','/usuarios/2/foto']] as const){
      const r=await no.app.inject({method,url,headers:{authorization:`Bearer ${a}`,...(method==='PUT'?{'content-type':'image/png'}:{})},...(method==='PUT'?{payload:png}:{})});
      expect(r.statusCode,r.body).toBe(503);expect(r.json().error.code).toBe('ALMACENAMIENTO_NO_CONFIGURADO');
    }
    expect((await no.app.inject('/health')).statusCode).toBe(200);await no.req('GET','/auth/me',a);
  } finally {await no.close();}
});

it('V66: superadmin borra foto de otra junta con auditoría en la junta del recurso',async()=>{
  const other=await f.token('demo.admin_b');expect((await put(other)).statusCode).toBe(200);
  await f.req('DELETE','/usuarios/4/foto',await f.token('demo.root'),undefined,204);
  expect((await f.db.query("SELECT junta_id,usuario_id FROM bitacora WHERE accion='FOTO_PERFIL_ELIMINAR'")).rows).toEqual([{junta_id:2,usuario_id:1}]);
});

it('V66: dos reemplazos simultáneos conservan una fila y el objeto final',async()=>{
  const a=await f.token();const rs=await Promise.all([put(a),put(a)]);expect(rs.map(r=>r.statusCode)).toEqual([200,200]);
  expect((await f.db.query('SELECT 1 FROM usuarios_fotos')).rows).toHaveLength(1);
  expect([...storage.objetos.keys()]).toEqual([await key()]);
});
