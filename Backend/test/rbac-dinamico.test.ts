import { afterAll,beforeAll,beforeEach,expect,it } from 'vitest';
import { startFixture,type Fixture } from './helpers-integration.js';
import { inspectSecuritySchema } from '../src/security/schema-readiness.js';
let f: Fixture;
beforeAll(async () => { f=await startFixture(); });
afterAll(async () => { await f.close(); });
beforeEach(async () => { await f.db.exec("DELETE FROM roles_permisos WHERE permiso_id IN (SELECT permiso_id FROM permisos WHERE codigo='extra.ver'); DELETE FROM permisos WHERE codigo='extra.ver'"); await f.reset(); });
const put=(token: string,id: number,permisos: string[]) => f.app.inject({method:'PUT',url:`/roles/${id}/permisos`,headers:{authorization:`Bearer ${token}`},payload:{permisos}});
it('resuelve unión real, sin privilegios por nombre, y revoca acceso inmediatamente', async () => {
  await f.db.exec("INSERT INTO roles(junta_id,codigo,nombre) VALUES(1,'lector','Lector'); INSERT INTO roles_permisos SELECT rol_id,permiso_id FROM roles,permisos WHERE roles.codigo='lector' AND permisos.codigo='usuarios.ver'");
  const id=(await f.db.query<{id:number}>("SELECT rol_id AS id FROM roles WHERE codigo='lector'")).rows[0]!.id;
  await f.db.exec("INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos WHERE codigo='abonados.ver'");
  await f.db.query('INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES(3,1,$1)',[id]);
  const token=await f.token('demo.tesorero');
  expect((await f.req('GET','/auth/me',token)).json().juntas[0].permissions.sort()).toEqual(['abonados.ver','usuarios.ver']);
  await f.req('GET','/juntas/1/usuarios',token);
  await f.req('GET','/juntas/1/roles',token,undefined,403);
  await f.db.query('DELETE FROM roles_permisos WHERE rol_id=$1',[id]);
  await f.req('GET','/juntas/1/usuarios',token,undefined,401);
  await f.req('GET','/juntas/1/usuarios',await f.token('demo.tesorero'),undefined,403);
});
it('admin crea y configura un rol; PUT idempotente audita solo diferencias', async () => {
  const token=await f.token();
  const role=(await f.req('POST','/roles',token,{juntaId:1,code:'lector',name:'Lector'},201)).json().id;
  expect((await put(token,role,['usuarios.ver'])).statusCode).toBe(200);
  expect((await put(token,role,['usuarios.ver'])).statusCode).toBe(200);
  expect((await f.req('GET','/juntas/1/roles',token)).json().find((r:{id:number}) => r.id===role).permissions).toEqual(['usuarios.ver']);
  const audits=await f.db.query<{detalle:unknown}>("SELECT detalle FROM bitacora WHERE accion='ASIGNAR_PERMISOS_ROL'");
  expect(audits.rows).toHaveLength(1);
});
it('el cuerpo admite el catálogo completo: superadmin guarda el rol admin con todos los códigos menos uno', async () => {
  const root=await f.token('demo.root');
  const admin=(await f.req('GET','/juntas/1/roles',root)).json().find((r:{code:string}) => r.code==='admin_j1');
  const sin=(admin.permissions as string[]).filter(code => code!=='finanzas.ver');
  expect(sin.length).toBeGreaterThan(29);
  expect((await put(root,admin.id,sin)).statusCode).toBe(200);
  expect((await put(root,admin.id,[...sin,'finanzas.ver'])).statusCode).toBe(200);
});
it('rechaza rol propio, superadmin, otra junta, mínimos, códigos inexistentes y escalada', async () => {
  const admin=await f.token(),root=await f.token('demo.root'),other=await f.token('demo.tesorero');
  expect((await put(admin,2,[])).statusCode).toBe(403);
  expect((await put(root,1,[])).statusCode).toBe(403);
  expect((await put(admin,4,[])).statusCode).toBe(403);
  expect((await put(root,2,[])).statusCode).toBe(409);
  expect((await put(root,3,['inventado.ver'])).statusCode).toBe(400);
  expect((await put(other,3,[])).statusCode).toBe(403);
  expect((await f.app.inject({method:'PUT',url:'/roles/3/permisos',payload:{permisos:[]}})).statusCode).toBe(401);
  await f.db.exec("DELETE FROM roles_permisos WHERE rol_id=2 AND permiso_id=(SELECT permiso_id FROM permisos WHERE codigo='cobros.ver')");
  expect((await put(await f.token(),3,['cobros.ver'])).statusCode).toBe(403);
});
it('auditoría fallida revierte permisos y versión de sesiones; protege roles propios adicionales', async () => {
  const token=await f.token();
  await f.db.exec("INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES(2,1,3)");
  expect((await put(token,3,['usuarios.ver'])).statusCode).toBe(403);
  await f.db.exec('DELETE FROM usuarios_roles WHERE usuario_id=2 AND rol_id=3');
  await f.db.exec("CREATE FUNCTION reject_role_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.accion='ASIGNAR_PERMISOS_ROL' THEN RAISE EXCEPTION 'sensible'; END IF; RETURN NEW; END $$; CREATE TRIGGER reject_role_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION reject_role_audit()");
  const reader=await f.token('demo.tesorero');
  try { expect((await put(token,3,['usuarios.ver'])).statusCode).toBe(500); }
  finally {await f.db.exec('DROP TRIGGER reject_role_audit ON bitacora; DROP FUNCTION reject_role_audit()');}
  expect((await f.db.query('SELECT 1 FROM roles_permisos WHERE rol_id=3')).rows).toEqual([]);
  await f.req('GET','/auth/me',reader);
});
it('no basta tener roles.permisos para gestionar roles sin identidad de administrador', async () => {
  await f.db.exec("INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos WHERE codigo IN ('roles.permisos','roles.crear','roles.editar')");
  const token=await f.token('demo.tesorero');
  expect((await put(token,2,[])).statusCode).toBe(403);
  await f.req('POST','/roles',token,{juntaId:1,code:'escala',name:'Escala'},403);
});
it('no escala privilegios creando cuentas o asignando un rol existente más poderoso',async()=>{
  await f.db.exec("INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos WHERE codigo IN ('usuarios.crear','usuarios.asignar_roles')");
  const limited=await f.token('demo.tesorero');
  await f.req('POST','/juntas/1/usuarios',limited,{dni:'0801199900888',username:'escalada',email:'escalada@example.test',firstName:'Prueba',lastName:'Limitada',password:'Temporal.Escala.2026!',roleIds:[2]},403);
  await f.req('PUT','/juntas/1/usuarios/5/roles',limited,{roleIds:[2]},403);
  expect((await f.db.query("SELECT usuario_id FROM usuarios WHERE usuario='escalada'")).rows).toEqual([]);
  expect((await f.db.query('SELECT rol_id FROM usuarios_roles WHERE usuario_id=5')).rows).toEqual([{rol_id:3}]);
  // Un administrador restringido tampoco recupera permisos creando otra cuenta con su rol.
  await f.db.exec("DELETE FROM roles_permisos WHERE rol_id=2 AND permiso_id=(SELECT permiso_id FROM permisos WHERE codigo='cobros.ver')");
  const admin=await f.token();
  const root=await f.token('demo.root');
  const role=(await f.req('POST','/roles',root,{code:'mas_poder',name:'Más poder',juntaId:1},201)).json().id;
  expect((await put(root,role,['cobros.ver'])).statusCode).toBe(200);
  await f.req('PUT','/juntas/1/usuarios/3/roles',admin,{roleIds:[role]},403);
});
it('no escala reiniciando contraseña o cambiando correo de una cuenta superior',async()=>{
  await f.db.exec("INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos WHERE codigo='usuarios.editar'");
  const limited=await f.token('demo.tesorero');
  await f.req('POST','/juntas/1/usuarios/2/reset-password',limited,{password:'Elegida.Atacante.2026!'},403);
  await f.req('PATCH','/juntas/1/usuarios/2',limited,{email:'atacante@example.test'},403);
  expect((await f.db.query('SELECT correo FROM usuarios WHERE usuario_id=2')).rows[0]).toEqual({correo:'demo.admin_a@example.test'});
  await f.req('GET','/auth/me',await f.token());
  await f.req('PATCH','/juntas/1/usuarios/5',limited,{firstName:'Edición permitida'},200);
  await f.db.exec("INSERT INTO roles(junta_id,codigo,nombre,estado) VALUES(1,'superior_inactivo','Superior inactivo','inactivo'); INSERT INTO roles_permisos SELECT r.rol_id,p.permiso_id FROM roles r,permisos p WHERE r.codigo='superior_inactivo' AND p.codigo='usuarios.crear'; INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) SELECT 5,1,rol_id FROM roles WHERE codigo='superior_inactivo'");
  await f.req('POST','/juntas/1/usuarios/5/reset-password',limited,{password:'Elegida.Atacante.2026!'},403);
  await f.db.exec('INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos ON CONFLICT DO NOTHING');
  const fullDelegate=await f.token('demo.tesorero');
  await f.req('POST','/juntas/1/usuarios',fullDelegate,{dni:'0801199900888',username:'identidad_admin',email:'identidad@example.test',firstName:'Prueba',lastName:'Identidad',password:'Temporal.Escala.2026!',roleIds:[2]},403);
  await f.req('POST','/juntas/1/usuarios/2/reset-password',fullDelegate,{password:'Elegida.Atacante.2026!'},403);
});
it('V56: arranque admite códigos extra que no otorgan permisos', async () => {
  await f.db.exec("INSERT INTO permisos(codigo) VALUES('extra.ver')");
  expect((await inspectSecuritySchema(f.db)).ready).toBe(true);
  await f.db.exec("INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos WHERE codigo='extra.ver'");
  const token=await f.token('demo.tesorero');
  expect((await f.req('GET','/auth/me',token)).json().juntas[0].permissions).toEqual([]);
  await f.req('GET','/juntas/1/pagos',token,undefined,403);
});
it('V56: arranque rechaza catálogo vacío', async () => {
  await f.db.exec('DELETE FROM roles_permisos; DELETE FROM permisos');
  await expect(inspectSecuritySchema(f.db)).rejects.toThrow('catálogo de permisos no cargado: aplique el script 018 del DBA');
});
it('V56: arranque rechaza un código faltante incluso con uno extra', async () => {
  await f.db.exec("DELETE FROM roles_permisos WHERE permiso_id=(SELECT permiso_id FROM permisos WHERE codigo='cobros.ver'); DELETE FROM permisos WHERE codigo='cobros.ver'; INSERT INTO permisos(codigo) VALUES('extra.ver')");
  await expect(inspectSecuritySchema(f.db)).rejects.toThrow('catálogo de permisos no cargado');
});
it('creación administrativa de junta genera plantilla con cinco roles y permisos solo para admin', async () => {
  const root=await f.token('demo.root');
  const junta=(await f.req('POST','/juntas',root,{nombre:'Nueva plantilla'},201)).json().id;
  const roles=await f.db.query<{codigo:string;n:number}>("SELECT r.codigo,count(rp.permiso_id)::int AS n FROM roles r LEFT JOIN roles_permisos rp USING(rol_id) WHERE r.junta_id=$1 GROUP BY r.rol_id ORDER BY r.codigo",[junta]);
  expect(roles.rows).toHaveLength(5);
  expect(roles.rows.find(r => r.codigo===`admin_j${junta}`)?.n).toBe(35);
  expect(roles.rows.filter(r => r.codigo!==`admin_j${junta}`).every(r => r.n===0)).toBe(true);
});
it('dos PUT concurrentes reemplazan conjuntos completos, nunca mezclan permisos', async () => {
  await f.db.exec("INSERT INTO usuarios(usuario,correo,junta_id,primer_nombre,primer_apellido,contrasena_hash,dni,debe_cambiar_password) SELECT 'root.dos','root.dos@example.test',1,'Otro','Root',contrasena_hash,'0801199900999',false FROM usuarios WHERE usuario_id=1; INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) SELECT usuario_id,1,1 FROM usuarios WHERE usuario='root.dos'");
  const tokens=await Promise.all([f.token('demo.root'),f.token('root.dos')]);
  const sets=[['usuarios.ver'],['roles.ver','abonados.ver']];
  const results=await Promise.all(tokens.map((token,i) => put(token,3,sets[i]!)));
  expect(results.map(result => result.statusCode),results.map(result => result.body).join('\n')).toEqual([200,200]);
  const codes=(await f.db.query<{code:string}>('SELECT p.codigo AS code FROM roles_permisos rp JOIN permisos p USING(permiso_id) WHERE rol_id=3 ORDER BY codigo')).rows.map(row => row.code);
  expect(sets.some(set => JSON.stringify([...set].sort())===JSON.stringify(codes))).toBe(true);
});
