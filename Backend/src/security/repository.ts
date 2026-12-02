import { knownPermissions } from './policy.js';
import { writeAudit, type AuditDetail } from '../audit/write-audit.js';
import type { QueryResultRow } from 'pg';
import { AppError } from '../errors/app-error.js';
import { maskDni } from './dni.js';
import { conflictoDuplicado } from '../errors/duplicados.js';

export interface SqlConnection {
  query<T extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<{ rows: T[] }>;
}
export interface SqlPool extends SqlConnection {
  connect(): Promise<SqlConnection & { release(): void }>;
}
export type User = {
  dni: string; id: number; username: string; email: string; name: string; passwordHash: string;
  active: boolean; superadmin: boolean; mustChangePassword: boolean; authVersion: number;
  juntaId: number; juntaActive: boolean; firstName: string; middleName: string; lastName: string; secondLastName: string;
};
export type Session = {
  id: string; userId: number; version: number; expiresAt: Date; lastUsed: Date; revokedAt: Date | null;
};
export type Identity = { userId: number; sessionId: string; ip?: string };
export const userColumns = `u.dni,u.usuario_id AS id,u.usuario AS username,u.correo AS email,
  concat_ws(' ',u.primer_nombre,u.segundo_nombre,u.primer_apellido,u.segundo_apellido) AS name,
  u.primer_nombre AS "firstName",coalesce(u.segundo_nombre,'') AS "middleName",
  u.primer_apellido AS "lastName",coalesce(u.segundo_apellido,'') AS "secondLastName",
  u.contrasena_hash AS "passwordHash",u.estado='activo' AS active,u.junta_id AS "juntaId",
  j.estado='activo' AS "juntaActive",
  EXISTS(SELECT 1 FROM public.usuarios_roles ur JOIN public.roles r ON r.rol_id=ur.rol_id AND r.junta_id=ur.junta_id
    WHERE ur.usuario_id=u.usuario_id AND ur.junta_id=u.junta_id AND r.codigo='superadmin' AND r.estado='activo') AS superadmin,
  u.debe_cambiar_password AS "mustChangePassword",u.auth_version AS "authVersion"`;
export function publicUser(user: User) {
  const { passwordHash: _hash, authVersion: _version, juntaActive: _juntaActive, ...safe } = user;
  return { ...safe,dni: maskDni(user.dni) };
}

export class SecurityTx {
  auditIp: string | null = null;
  private membershipsSnapshot?: {userId:number;value:Awaited<ReturnType<SecurityTx['loadMemberships']>>};
  constructor(readonly connection: SqlConnection) {}
  async rows<T extends QueryResultRow = QueryResultRow>(query: string, args: unknown[] = []): Promise<T[]> {
    return (await this.connection.query<T>(query, args)).rows;
  }
  async user(id: number, lock = false): Promise<User | undefined> {
    return (await this.rows<User>(`SELECT ${userColumns} FROM public.usuarios u JOIN public.juntas j USING(junta_id) WHERE u.usuario_id=$1 ${lock ? 'FOR UPDATE OF u' : ''}`, [id]))[0];
  }
  async loginUser(login: string): Promise<User | undefined> {
    // Dos identidades podrían cruzar nombre_usuario y correo: el login con @ se interpreta como correo.
    const column = login.includes('@') ? 'correo' : 'usuario';
    return (await this.rows<User>(`SELECT ${userColumns} FROM public.usuarios u JOIN public.juntas j USING(junta_id) WHERE lower(btrim(u.${column}))=lower(btrim($1)) FOR UPDATE OF u`, [login]))[0];
  }
  async session(id: string): Promise<Session | undefined> {
    return (await this.rows<Session>(`SELECT sesion_id AS id, usuario_id AS "userId", auth_version AS version,
      expira_en AS "expiresAt", ultimo_uso AS "lastUsed", revocada_en AS "revokedAt"
      FROM public.auth_sesiones WHERE sesion_id=$1 FOR UPDATE`, [id]))[0];
  }
  /** `recordId` en texto: bigint positivo en decimal (p. ej. conciliaciones); nunca se convierte a Number. */
  async audit(userId: number, juntaId: number | null, action: string, table: string, recordId: number | string | null = null,
    detail: AuditDetail = {}, module = 'security', ip: string | null = this.auditIp) {
    if (typeof recordId === 'string' && !esBigIntPositivo(recordId)) throw new Error('registroId de auditoría inválido: se espera bigint positivo en texto');
    await writeAudit(this.connection, { userId, juntaId, action, table, recordId, detail, module, ip });
  }
  async memberships(userId: number) {
    if (this.membershipsSnapshot?.userId===userId) return this.membershipsSnapshot.value;
    const value=await this.loadMemberships(userId);
    this.membershipsSnapshot={userId,value};
    return value;
  }
  private async loadMemberships(userId: number) {
    const rows = await this.rows<{ id: number; name: string; roleId: number | null; role: string; code: string; permissions: string[] }>(`
      SELECT j.junta_id AS id,j.nombre AS name,r.rol_id AS "roleId",r.nombre AS role,r.codigo AS code,
        coalesce((SELECT array_agg(p.codigo ORDER BY p.codigo) FROM public.roles_permisos rp JOIN public.permisos p USING(permiso_id) WHERE rp.rol_id=r.rol_id),'{}') AS permissions
      FROM public.usuarios u JOIN public.juntas j USING(junta_id)
      LEFT JOIN public.usuarios_roles ur ON ur.usuario_id=u.usuario_id AND ur.junta_id=u.junta_id
      LEFT JOIN public.roles r ON r.rol_id=ur.rol_id AND r.junta_id=u.junta_id AND r.estado='activo'
      WHERE u.usuario_id=$1 AND u.estado='activo' AND j.estado='activo' ORDER BY r.rol_id`, [userId]);
    if (!rows.length) return [];
    const roles = rows.filter(r => r.roleId !== null).map(r => ({ id: r.roleId!, name: r.role }));
    return [{ id: rows[0]!.id, name: rows[0]!.name, roles,
      permissions: [...new Set(rows.flatMap(r => r.roleId === null ? [] : r.code==='superadmin' ? [...knownPermissions] : r.permissions.filter(p => (knownPermissions as readonly string[]).includes(p))))] }];
  }
  async authorize(user: User, juntaId: number, permission: string) {
    if (!(knownPermissions as readonly string[]).includes(permission)) {
      throw new AppError('FORBIDDEN', 'Capacidad no definida');
    }
    const junta = (await this.rows<{ active: boolean }>("SELECT estado='activo' AS active FROM public.juntas WHERE junta_id=$1", [juntaId]))[0];
    if (!junta?.active) throw new AppError('FORBIDDEN', 'Junta no disponible o acceso no autorizado');
    if (user.superadmin) return;
    if (user.juntaId !== juntaId || !(await this.memberships(user.id))[0]?.permissions.includes(permission)) {
      throw new AppError('FORBIDDEN', 'No tiene permisos para esta acción en la junta');
    }
  }
  async rolePermissions(roleId: number): Promise<string[]> {
    return (await this.rows<{code:string}>(`SELECT p.codigo AS code FROM public.roles r
      JOIN public.roles_permisos rp USING(rol_id) JOIN public.permisos p USING(permiso_id)
      WHERE r.rol_id=$1 ORDER BY p.codigo`,[roleId])).map(r => r.code).filter(code => (knownPermissions as readonly string[]).includes(code));
  }

  async checkRoles(actor: User, juntaId: number, roleIds: number[]) {
    const allowed = await this.rows<{ id: number; code: string;permissions:string[] }>(`SELECT r.rol_id AS id,r.codigo AS code,
      coalesce((SELECT array_agg(p.codigo) FROM roles_permisos rp JOIN permisos p USING(permiso_id) WHERE rp.rol_id=r.rol_id),'{}') AS permissions
      FROM public.roles r WHERE junta_id=$1 AND estado='activo'`, [juntaId]);
    const owned=actor.superadmin ? [...knownPermissions] : (await this.memberships(actor.id))[0]?.permissions ?? [];
    for (const roleId of roleIds) {
      const role = allowed.find(r => r.id === roleId);
      if (!role) throw new AppError('FORBIDDEN', 'Rol no disponible en esta junta');
      if (!actor.superadmin && role.code === 'superadmin') throw new AppError('FORBIDDEN', 'No puede conceder superadministración');
      if (!actor.superadmin && role.permissions.some(code=>(knownPermissions as readonly string[]).includes(code)&&!owned.includes(code))) throw new AppError('FORBIDDEN','No puede asignar un rol con permisos que no posee');
      if (!actor.superadmin && role.code===`admin_j${juntaId}` && !await this.isJuntaAdmin(actor.id,juntaId)) throw new AppError('FORBIDDEN','Solo el administrador puede delegar el rol de administrador');
    }
  }
  async isJuntaAdmin(userId:number,juntaId:number){
    return (await this.rows("SELECT 1 FROM usuarios_roles ur JOIN roles r USING(rol_id,junta_id) WHERE ur.usuario_id=$1 AND r.junta_id=$2 AND r.codigo=$3 AND r.estado='activo'",[userId,juntaId,`admin_j${juntaId}`])).length>0;
  }
  async accountPrivileges(userId:number,juntaId:number){
    // Se incluyen roles inactivos para que reactivar una cuenta no permita apropiarse de un acceso superior.
    const rows=await this.rows<{code:string;permission:string|null}>(`SELECT r.codigo AS code,p.codigo AS permission FROM usuarios_roles ur JOIN roles r USING(rol_id,junta_id)
      LEFT JOIN roles_permisos rp USING(rol_id) LEFT JOIN permisos p USING(permiso_id) WHERE ur.usuario_id=$1 AND ur.junta_id=$2`,[userId,juntaId]);
    return {codes:rows.map(row=>row.code),permissions:rows.flatMap(row=>row.permission&&(knownPermissions as readonly string[]).includes(row.permission)?[row.permission]:[])};
  }
  async revokeUserSessions(userId: number, now: Date) {
    await this.rows('UPDATE public.auth_sesiones SET revocada_en=$2 WHERE usuario_id=$1 AND revocada_en IS NULL', [userId, now]);
    await this.rows('UPDATE public.auth_recuperaciones SET usado_en=$2 WHERE usuario_id=$1 AND usado_en IS NULL', [userId, now]);
  }
}

const BIGINT_MAX = 9223372036854775807n;
function esBigIntPositivo(valor: string) {
  return /^[1-9]\d{0,18}$/.test(valor) && BigInt(valor) <= BIGINT_MAX;
}

/** Niveles admitidos: lista fija, nunca texto libre en el SQL. */
const inicioPorAislamiento = {
  read_committed: 'BEGIN',
  repeatable_read: 'BEGIN ISOLATION LEVEL REPEATABLE READ',
} as const;
const LOCK_TIMEOUT_MAX_MS = 60000;

export type TransactionOptions = {
  /** Solo lo activa withActor (operaciones autenticadas); las rutas públicas quedan genéricas (B2). */
  detalleDuplicado?: boolean;
  isolation?: keyof typeof inicioPorAislamiento;
  /** Entero 1–60000; vale solo dentro de la transacción. */
  lockTimeoutMs?: number;
};

export class SecurityRepository {
  constructor(readonly pool: SqlPool) {}
  async transaction<T>(work: (tx: SecurityTx) => Promise<T>, opciones: TransactionOptions = {}): Promise<T> {
    const { lockTimeoutMs } = opciones;
    if (lockTimeoutMs !== undefined && !(Number.isInteger(lockTimeoutMs) && lockTimeoutMs >= 1 && lockTimeoutMs <= LOCK_TIMEOUT_MAX_MS)) {
      throw new Error(`lockTimeoutMs inválido: se espera un entero entre 1 y ${LOCK_TIMEOUT_MAX_MS}`);
    }
    const client = await this.pool.connect();
    try {
      await client.query(inicioPorAislamiento[opciones.isolation ?? 'read_committed']);
      // set_config(..., true) equivale a SET LOCAL y admite parámetro.
      if (lockTimeoutMs !== undefined) await client.query("SELECT set_config('lock_timeout', $1, true)", [`${lockTimeoutMs}ms`]);
      const result = await work(new SecurityTx(client));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      const code = (error as { code?: string }).code;
      if (code === '23505') throw conflictoDuplicado((error as { constraint?: string }).constraint, opciones.detalleDuplicado === true);
      if (code === '23503') throw new AppError('CONFLICT', 'La relación solicitada no está disponible');
      if (code === '23P01') throw new AppError('CONFLICT', 'La vigencia se superpone con otra tarifa');
      if (code === '23514' || code === '22003' || code === '22007' || code === '22008') throw new AppError('BAD_REQUEST', 'Los valores no cumplen las restricciones del registro');
      throw error;
    } finally {
      client.release();
    }
  }
}
