import { readFile, readdir } from 'node:fs/promises';
import type { SqlConnection } from '../src/security/repository.js';
import { restoreDevelopmentMetadata, restoreDevelopmentViews } from './restore-development-metadata.js';
import { knownPermissions } from '../src/security/policy.js';
export interface DevelopmentDatabase extends SqlConnection {
  exec(text: string): Promise<unknown>;
}
// Reconstrucción de fixtures locales; el adaptador controla el destino desechable.
export async function initializeDevelopmentFixture(db: DevelopmentDatabase) {
  const referenceDirectory = new URL('../src/db/generated-development/', import.meta.url);
  const snapshots = (await readdir(referenceDirectory)).filter(name => name.endsWith('.sql'));
  if (snapshots.length !== 1) throw new Error('La referencia DBA local debe contener un único snapshot SQL');
  const raw = await readFile(new URL(snapshots[0]!, referenceDirectory), 'utf8');
  const start = raw.indexOf('/*'), end = raw.lastIndexOf('*/');
  if (start < 0 || end <= start) throw new Error('Snapshot DBA local inválido');
  await db.exec('CREATE EXTENSION IF NOT EXISTS btree_gist;');
  const ddl=raw.slice(start+2,end);
  await db.exec(ddl.replace(/^CREATE VIEW [^\n]+/gm,''));
  await restoreDevelopmentMetadata(db, ddl);
  // Como pg_dump: las rutinas pueden referirse entre sí antes de estar creadas.
  await db.exec('SET check_function_bodies=off;');
  try {await db.exec(await readFile(new URL('../database/reference/development-behavior.sql', import.meta.url), 'utf8'));}
  finally {await db.exec('SET check_function_bodies=on;');}
  // Las vistas también dependen de funciones DBA, además de otras vistas.
  await restoreDevelopmentViews(db, ddl);
}
export async function seedDevelopmentFixture(db: DevelopmentDatabase, passwordHash: string) {
  for (const code of knownPermissions) await db.query('INSERT INTO permisos(codigo,descripcion) VALUES($1,$1) ON CONFLICT DO NOTHING', [code]);
  await db.exec(`INSERT INTO juntas(nombre,estado) VALUES('Demo Junta A','activo'),('Demo Junta B','activo'),('Demo Inactiva','inactivo');
    INSERT INTO roles(junta_id,codigo,nombre) VALUES(1,'superadmin','Superadministrador'),(1,'admin_j1','Administrador demo'),
      (1,'tesorero_j1','Tesorero demo'),(2,'admin_j2','Administrador demo B'),(2,'tesorero_j2','Tesorero demo B'),(3,'admin_j3','Administrador inactivo');`);
  await db.exec("INSERT INTO roles_permisos(rol_id,permiso_id) SELECT r.rol_id,p.permiso_id FROM roles r CROSS JOIN permisos p WHERE r.codigo='admin_j'||r.junta_id ON CONFLICT DO NOTHING");
  const seeds = [
    ['demo.root',1,1,'activo'],['demo.admin_a',1,2,'activo'],['demo.tesorero',1,3,'activo'],
    ['demo.admin_b',2,4,'activo'],['demo.inactivo',1,3,'inactivo'],['demo.junta_inactiva',3,6,'activo'],
  ] as const;
  for (const [username,junta,role,state] of seeds) {
    const user=(await db.query<{id:number}>(`INSERT INTO usuarios(usuario,correo,junta_id,primer_nombre,primer_apellido,contrasena_hash,estado,debe_cambiar_password,dni)
      VALUES($1,$2,$3,$1,'Demo',$4,$5,false,$6) RETURNING usuario_id AS id`,[username,`${username}@example.test`,junta,passwordHash,state,`080119990000${seeds.findIndex(item => item[0] === username) + 1}`])).rows[0]!;
    await db.query('INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES($1,$2,$3)',[user.id,junta,role]);
  }
}
