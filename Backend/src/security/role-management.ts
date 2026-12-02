import { cambiosDeConjunto } from '../audit/cambios.js';
import { AppError } from '../errors/app-error.js';
import { knownPermissions } from './policy.js';
import type { SecurityTx,User } from './repository.js';

export type ManagedRole={code:string;juntaId:number};
export const adminMinimum=['usuarios.ver','usuarios.crear','usuarios.editar','usuarios.asignar_roles','roles.ver','roles.crear','roles.editar','roles.permisos'];
export async function authorizeRoleManagement(tx: SecurityTx,actor: User,juntaId:number,permission:string,roleId?:number) {
  await tx.authorize(actor,juntaId,permission);
  if (!actor.superadmin) {
    if (!await tx.isJuntaAdmin(actor.id,juntaId)) throw new AppError('FORBIDDEN','Solo el administrador de esta junta puede gestionar roles');
  }
  if (roleId!==undefined) {
    const role=(await tx.rows<ManagedRole>('SELECT codigo AS code,junta_id AS "juntaId" FROM roles WHERE rol_id=$1 FOR UPDATE',[roleId]))[0];
    if (!role || role.juntaId!==juntaId) throw new AppError('NOT_FOUND','Rol no encontrado');
    if (role.code==='superadmin' || (await tx.rows('SELECT 1 FROM usuarios_roles WHERE usuario_id=$1 AND rol_id=$2',[actor.id,roleId])).length) throw new AppError('FORBIDDEN','No puede modificar un rol propio o el rol superadmin');
    return role;
  }
}
export async function replaceRolePermissions(tx:SecurityTx,actor:User,roleId:number,codes:string[]) {
  const role=(await tx.rows<ManagedRole>('SELECT codigo AS code,junta_id AS "juntaId" FROM roles WHERE rol_id=$1',[roleId]))[0];
  if (!role) throw new AppError('NOT_FOUND','Rol no encontrado');
  await authorizeRoleManagement(tx,actor,role.juntaId,'roles.permisos',roleId);
  if (new Set(codes).size!==codes.length || codes.some(code => !(knownPermissions as readonly string[]).includes(code))) throw new AppError('BAD_REQUEST','Catálogo de permisos inválido');
  if (role.code===`admin_j${role.juntaId}` && adminMinimum.some(code => !codes.includes(code))) throw new AppError('CONFLICT','El administrador debe conservar los permisos mínimos de administración');
  const previous=await tx.rolePermissions(roleId);
  const added=codes.filter(code => !previous.includes(code)),removed=previous.filter(code => !codes.includes(code));
  const owned=actor.superadmin ? [...knownPermissions] : (await tx.memberships(actor.id))[0]?.permissions ?? [];
  if (added.some(code => !owned.includes(code))) throw new AppError('FORBIDDEN','No puede otorgar un permiso que no posee');
  if (!added.length && !removed.length) return;
  await tx.rows('DELETE FROM roles_permisos rp USING permisos p WHERE rp.permiso_id=p.permiso_id AND rp.rol_id=$1 AND p.codigo=ANY($2::text[])',[roleId,removed]);
  await tx.rows('INSERT INTO roles_permisos(rol_id,permiso_id) SELECT $1,permiso_id FROM permisos WHERE codigo=ANY($2::text[])',[roleId,added]);
  await tx.audit(actor.id,role.juntaId,'ASIGNAR_PERMISOS_ROL','roles',roleId,{added,removed,cambios:cambiosDeConjunto('permiso',previous,codes)});
}
