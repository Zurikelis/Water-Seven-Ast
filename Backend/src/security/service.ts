import { authorizeRoleManagement,replaceRolePermissions } from './role-management.js';
import { randomUUID } from 'node:crypto';
import { calcularCambios, cambiosDeConjunto } from '../audit/cambios.js';
import { AppError } from '../errors/app-error.js';
import { AccessTokens, hashPassword, randomToken, tokenHash, verifyPassword } from './crypto.js';
import { knownPermissions } from './policy.js';
import { deriveRoleCode, isProtectedRoleCode } from './role-code.js';
import { publicUser, SecurityRepository, type Identity, type SecurityTx, type Session, type TransactionOptions, type User, userColumns } from './repository.js';

export interface ResetMailer { sendReset(email: string, token: string): Promise<void> }
export type SecuritySettings = { accessSeconds: number; sessionSeconds: number; idleSeconds: number; resetSeconds: number };
export const defaultSecuritySettings: SecuritySettings = {
  accessSeconds: 900, sessionSeconds: 28800, idleSeconds: 1800, resetSeconds: 900,
};
export type NewUser = { dni: string; username: string; email: string; firstName: string; middleName?: string | null; lastName: string; secondLastName?: string | null; password: string; roleIds: number[] };
export type MemberView = ReturnType<typeof publicUser> & { roleIds: number[] };
export type RoleView = { id: number; code: string; name: string; description: string | null; permissions: string[]; juntaId: number; active: boolean };
type ActorOptions = Omit<TransactionOptions, 'detalleDuplicado'> & { forbidInactiveAccount?: boolean };
const unauthenticated = () => new AppError('UNAUTHORIZED', 'Sesión no válida o vencida');
const globalOnly = (user: User) => {
  if (!user.superadmin) throw new AppError('FORBIDDEN', 'Esta operación requiere superadministrador');
};

export class SecurityService {
  private constructor(
    readonly repository: SecurityRepository,
    readonly tokens: AccessTokens,
    readonly mailer: ResetMailer,
    readonly settings: SecuritySettings,
    readonly now: () => Date,
    private readonly dummyHash: string,
  ) {}
  static async create(repository: SecurityRepository, secret: string, mailer: ResetMailer,
    settings: SecuritySettings = defaultSecuritySettings, now: () => Date = () => new Date()) {
    return new SecurityService(repository, new AccessTokens(secret, settings.accessSeconds, now), mailer, settings, now,
      await hashPassword(randomToken()));
  }
  identity(token: string) { return this.tokens.verify(token); }
  private validSession(user: User | undefined, session: Session | undefined, now: Date): asserts user is User {
    if (!user?.active || !user.juntaActive || !session || session.userId !== user.id || session.version !== user.authVersion ||
      session.revokedAt || session.expiresAt.getTime() <= now.getTime() ||
      session.lastUsed.getTime() + this.settings.idleSeconds * 1000 <= now.getTime()) throw unauthenticated();
  }
  async withActor<T>(identity: Identity, work: (tx: SecurityTx, user: User) => Promise<T>, allowPasswordChange = false,
    { forbidInactiveAccount, ...opciones }: ActorOptions = {}): Promise<T> {
    return this.repository.transaction(async (tx) => {
      const now = this.now();
      tx.auditIp = identity.ip ?? null;
      const user = await tx.user(identity.userId, true);
      const session = await tx.session(identity.sessionId);
      if (forbidInactiveAccount && user && !user.active && session?.userId === user.id) {
        throw new AppError('FORBIDDEN', 'La cuenta no está activa');
      }
      this.validSession(user, session, now);
      if (user.mustChangePassword && !allowPasswordChange) throw new AppError('FORBIDDEN', 'Debe cambiar su contraseña antes de continuar');
      await tx.rows('UPDATE public.auth_sesiones SET ultimo_uso=$2 WHERE sesion_id=$1', [identity.sessionId, now]);
      return work(tx, user);
    }, { ...opciones, detalleDuplicado: true });
  }
  async authorize(identity: Identity, juntaId: number, permission: string) {
    return this.withActor(identity, async (tx, user) => {
      await tx.authorize(user, juntaId, permission);
      return publicUser(user);
    });
  }
  private async issue(tx: SecurityTx, user: User, sessionId: string, expiresAt: Date) {
    const refreshToken = `${sessionId}.${randomToken()}`;
    await tx.rows(`INSERT INTO public.auth_refresh_tokens(token_hash,sesion_id,creado_en,expira_en)
      VALUES($1,$2,$3,$4)`, [tokenHash(refreshToken), sessionId, this.now(), expiresAt]);
    const accessToken = await this.tokens.sign({ userId: user.id, sessionId });
    return { accessToken, expiresIn: this.settings.accessSeconds, refreshToken, user: publicUser(user), juntas: await tx.memberships(user.id) };
  }
  async login(login: string, password: string, ip?: string) {
    return this.repository.transaction(async (tx) => {
      tx.auditIp = ip ?? null;
      let user = await tx.loginUser(login);
      const valid = await verifyPassword(user?.passwordHash ?? this.dummyHash, password);
      if (!valid || !user?.active || !user.juntaActive) throw new AppError('UNAUTHORIZED', 'Credenciales inválidas');
      if (!user.passwordHash.startsWith('$argon2id$')) {
        const hash = await hashPassword(password);
        await tx.rows('UPDATE public.usuarios SET contrasena_hash=$2 WHERE usuario_id=$1', [user.id, hash]);
        user = (await tx.user(user.id))!;
      }
      const now = this.now();
      const sessionId = randomUUID();
      const expiresAt = new Date(now.getTime() + this.settings.sessionSeconds * 1000);
      await tx.rows(`INSERT INTO public.auth_sesiones(sesion_id,usuario_id,auth_version,creada_en,ultimo_uso,expira_en)
        VALUES($1,$2,$3,$4,$4,$5)`, [sessionId, user.id, user.authVersion, now, expiresAt]);
      await tx.rows('UPDATE public.usuarios SET ultimo_acceso=$2 WHERE usuario_id=$1', [user.id, now]);
      await tx.audit(user.id, user.juntaId, 'LOGIN', 'auth_sesiones');
      return this.issue(tx, user, sessionId, expiresAt);
    });
  }
  async refresh(raw: string, ip?: string) {
    if (!/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/.test(raw)) throw unauthenticated();
    const sessionId = raw.slice(0, 36);
    const result = await this.repository.transaction(async (tx) => {
      tx.auditIp = ip ?? null;
      const owner = (await tx.rows<{ id: number }>('SELECT usuario_id AS id FROM public.auth_sesiones WHERE sesion_id=$1', [sessionId]))[0];
      if (!owner) return null;
      const user = await tx.user(owner.id, true);
      const session = await tx.session(sessionId);
      this.validSession(user, session, this.now());
      const token = (await tx.rows<{ usedAt: Date | null; expiresAt: Date }>(`SELECT consumido_en AS "usedAt",expira_en AS "expiresAt"
        FROM public.auth_refresh_tokens WHERE token_hash=$1 AND sesion_id=$2 FOR UPDATE`, [tokenHash(raw), sessionId]))[0];
      if (!token) return null;
      if (token.usedAt) {
        await tx.rows('UPDATE public.auth_sesiones SET revocada_en=$2 WHERE sesion_id=$1', [sessionId, this.now()]);
        await tx.audit(user.id, user.juntaId, 'REFRESH_REUTILIZADO', 'auth_sesiones');
        return null; // COMMIT antes del 401: la revocación debe persistir.
      }
      if (token.expiresAt.getTime() <= this.now().getTime()) return null;
      await tx.rows('UPDATE public.auth_refresh_tokens SET consumido_en=$2 WHERE token_hash=$1', [tokenHash(raw), this.now()]);
      await tx.rows('UPDATE public.auth_sesiones SET ultimo_uso=$2 WHERE sesion_id=$1', [sessionId, this.now()]);
      await tx.audit(user.id, user.juntaId, 'REFRESH', 'auth_sesiones');
      return this.issue(tx, user, sessionId, session!.expiresAt);
    });
    if (!result) throw unauthenticated();
    return result;
  }
  async logout(identity: Identity) {
    await this.withActor(identity, async (tx, user) => {
      await tx.rows('UPDATE public.auth_sesiones SET revocada_en=$2 WHERE sesion_id=$1', [identity.sessionId, this.now()]);
      await tx.audit(user.id, user.juntaId, 'LOGOUT', 'auth_sesiones');
    }, true);
  }
  me(identity: Identity) {
    return this.withActor(identity, async (tx, user) => ({ user: publicUser(user), juntas: await tx.memberships(user.id) }), true);
  }
  async changePassword(identity: Identity, current: string, next: string) {
    const nextHash = await hashPassword(next);
    await this.withActor(identity, async (tx, user) => {
      if (!await verifyPassword(user.passwordHash, current)) throw new AppError('UNAUTHORIZED', 'Contraseña actual inválida');
      if (await verifyPassword(user.passwordHash, next)) throw new AppError('BAD_REQUEST', 'La nueva contraseña debe ser diferente');
      await tx.rows('UPDATE public.usuarios SET contrasena_hash=$2,debe_cambiar_password=false WHERE usuario_id=$1', [user.id, nextHash]);
      await tx.revokeUserSessions(user.id, this.now());
      await tx.audit(user.id, user.juntaId, 'CAMBIO_PASSWORD', 'usuarios', user.id);
    }, true);
  }
  async forgotPassword(email: string, ip?: string) {
    const raw = randomToken();
    const hash = tokenHash(raw);
    const recipient = await this.repository.transaction(async (tx) => {
      tx.auditIp = ip ?? null;
      const user = await tx.loginUser(email);
      if (!user?.active || !user.juntaActive) return null;
      const now = this.now();
      await tx.rows('UPDATE public.auth_recuperaciones SET usado_en=$2 WHERE usuario_id=$1 AND usado_en IS NULL', [user.id, now]);
      await tx.rows(`INSERT INTO public.auth_recuperaciones(token_hash,usuario_id,auth_version,creado_en,expira_en) VALUES($1,$2,$3,$4,$5)`,
        [hash, user.id, user.authVersion, now, new Date(now.getTime() + this.settings.resetSeconds * 1000)]);
      await tx.audit(user.id, user.juntaId, 'SOLICITUD_RECUPERACION', 'usuarios', user.id);
      return user.email;
    });
    if (recipient) {
      try { await this.mailer.sendReset(recipient, raw); }
      catch {
        await this.repository.transaction(async (tx) => {
          await tx.rows('UPDATE public.auth_recuperaciones SET usado_en=$2 WHERE token_hash=$1', [hash, this.now()]);
        });
        // Respuesta uniforme para impedir enumeración. Fallos de transporte se supervisan en el mailer.
      }
    }
  }
  async resetPassword(raw: string, password: string, ip?: string) {
    const nextHash = await hashPassword(password);
    await this.repository.transaction(async (tx) => {
      tx.auditIp = ip ?? null;
      const token = (await tx.rows<{ userId: number }>('SELECT usuario_id AS "userId" FROM public.auth_recuperaciones WHERE token_hash=$1', [tokenHash(raw)]))[0];
      if (!token) throw new AppError('BAD_REQUEST', 'Enlace inválido o vencido');
      const user = await tx.user(token.userId, true);
      const ticket = (await tx.rows<{ usedAt: Date | null; expiresAt: Date; version: number }>(`SELECT usado_en AS "usedAt",expira_en AS "expiresAt",auth_version AS version
        FROM public.auth_recuperaciones WHERE token_hash=$1 FOR UPDATE`, [tokenHash(raw)]))[0];
      if (!user?.active || !user.juntaActive || !ticket || ticket.version !== user.authVersion || ticket.usedAt || ticket.expiresAt.getTime() <= this.now().getTime()) {
        throw new AppError('BAD_REQUEST', 'Enlace inválido o vencido');
      }
      if (await verifyPassword(user.passwordHash, password)) throw new AppError('BAD_REQUEST', 'La nueva contraseña debe ser diferente');
      await tx.rows('UPDATE public.usuarios SET contrasena_hash=$2,debe_cambiar_password=false WHERE usuario_id=$1', [user.id, nextHash]);
      await tx.revokeUserSessions(user.id, this.now());
      await tx.audit(user.id, user.juntaId, 'RESET_PASSWORD', 'usuarios', user.id);
    });
  }
  juntas(identity: Identity) {
    return this.withActor(identity, async (tx, user) => user.superadmin
      ? tx.rows<{ id: number; name: string; active: boolean }>(`SELECT junta_id AS id,nombre AS name,estado='activo' AS active FROM public.juntas ORDER BY junta_id`)
      : (await tx.memberships(user.id)).map((j) => ({ id: j.id, name: j.name, active: true })));
  }
  listUsers(identity: Identity, juntaId: number, limit: number, offset: number) {
    return this.withActor(identity, async (tx, actor) => {
      await tx.authorize(actor, juntaId, 'usuarios.ver');
      const users = await tx.rows<User & { roleIds: number[] }>(`SELECT ${userColumns},
        ARRAY(SELECT ur.rol_id FROM public.usuarios_roles ur WHERE ur.usuario_id=u.usuario_id AND ur.junta_id=u.junta_id ORDER BY ur.rol_id) AS "roleIds"
        FROM public.usuarios u JOIN public.juntas j USING(junta_id) WHERE u.junta_id=$1 ORDER BY u.usuario_id LIMIT $2 OFFSET $3`, [juntaId,limit,offset]);
      return users.map(u => ({ ...publicUser(u), roleIds: u.roleIds }));
    });
  }
  getJuntaUser(identity: Identity, juntaId: number, targetId: number) {
    return this.withActor(identity, async (tx, actor) => {
      await tx.authorize(actor, juntaId, 'usuarios.ver');
      const rows = await tx.rows<User & { roleIds: number[] }>(`SELECT ${userColumns},
        ARRAY(SELECT ur.rol_id FROM public.usuarios_roles ur WHERE ur.usuario_id=u.usuario_id AND ur.junta_id=u.junta_id ORDER BY ur.rol_id) AS "roleIds"
        FROM public.usuarios u JOIN public.juntas j USING(junta_id) WHERE u.junta_id=$1 AND u.usuario_id=$2`, [juntaId, targetId]);
      if (!rows[0]) throw new AppError('NOT_FOUND', 'Usuario no encontrado en la junta');
      return { ...publicUser(rows[0]), roleIds: rows[0].roleIds };
    });
  }
  createUser(identity: Identity, juntaId: number, input: NewUser) {
    return this.withActor(identity, async (tx, actor) => {
      await tx.authorize(actor,juntaId,'usuarios.crear');
      await tx.authorize(actor,juntaId,'usuarios.asignar_roles');
      await tx.checkRoles(actor,juntaId,input.roleIds);
      const hash=await hashPassword(input.password);
      const row=(await tx.rows<{id:number}>(`INSERT INTO public.usuarios(usuario,correo,junta_id,primer_nombre,segundo_nombre,primer_apellido,segundo_apellido,contrasena_hash,debe_cambiar_password,dni)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,true,$9) RETURNING usuario_id AS id`,
        [input.username,input.email.toLowerCase(),juntaId,input.firstName,input.middleName || null,input.lastName,input.secondLastName || null,hash,input.dni]))[0]!;
      for(const id of input.roleIds) await tx.rows('INSERT INTO public.usuarios_roles(usuario_id,junta_id,rol_id) VALUES($1,$2,$3)',[row.id,juntaId,id]);
      await tx.audit(actor.id,juntaId,'CREAR_USUARIO','usuarios',row.id,{roleIds:input.roleIds});
      return publicUser((await tx.user(row.id))!);
    });
  }
  private async checkTarget(tx: SecurityTx, actor: User, juntaId: number, targetId: number) {
    const target=await tx.user(targetId,true);
    if(!target || target.juntaId!==juntaId) throw new AppError('NOT_FOUND','Usuario no encontrado en la junta');
    if(!actor.superadmin && (actor.id===targetId || target.superadmin)) throw new AppError('FORBIDDEN','No puede modificar esta cuenta');
    if(!actor.superadmin){
      const targetAccess=await tx.accountPrivileges(targetId,juntaId);
      const owned=(await tx.memberships(actor.id))[0]?.permissions??[];
      if(targetAccess.codes.includes('superadmin') || targetAccess.permissions.some(code=>!owned.includes(code)) ||
        (targetAccess.codes.includes(`admin_j${juntaId}`)&&!await tx.isJuntaAdmin(actor.id,juntaId))) throw new AppError('FORBIDDEN','No puede modificar una cuenta con acceso superior al suyo');
    }
    return target;
  }
  setAccountState(identity: Identity,juntaId:number,targetId:number,active:boolean) {
    return this.withActor(identity,async(tx,actor)=>{
      await tx.authorize(actor,juntaId,'usuarios.editar');
      const previo=await this.checkTarget(tx,actor,juntaId,targetId);
      if(actor.id===targetId && !active) throw new AppError('CONFLICT','No puede desactivar su propia cuenta');
      await tx.rows("UPDATE public.usuarios SET estado=$2 WHERE usuario_id=$1",[targetId,active?'activo':'inactivo']);
      await tx.revokeUserSessions(targetId,this.now());
      await tx.audit(actor.id,juntaId,'ESTADO_USUARIO','usuarios',targetId,{active,cambios:calcularCambios({activo:previo.active},{activo:active},['activo'])});
    });
  }
  resetJuntaUserPassword(identity: Identity, juntaId: number, targetId: number, temporaryPassword: string) {
    return this.withActor(identity, async (tx, actor) => {
      await tx.authorize(actor, juntaId, 'usuarios.editar');
      await this.checkTarget(tx, actor, juntaId, targetId);
      if (actor.id === targetId) throw new AppError('CONFLICT', 'Use el cambio de contraseña de su perfil');
      const hash = await hashPassword(temporaryPassword);
      await tx.rows('UPDATE public.usuarios SET contrasena_hash=$2,debe_cambiar_password=true WHERE usuario_id=$1', [targetId, hash]);
      await tx.revokeUserSessions(targetId, this.now());
      await tx.audit(actor.id, juntaId, 'RESET_PASSWORD_ADMIN', 'usuarios', targetId);
    });
  }
  setRoles(identity: Identity,juntaId:number,targetId:number,roleIds:number[]) {
    return this.withActor(identity,async(tx,actor)=>{
      await tx.authorize(actor,juntaId,'usuarios.asignar_roles');
      const target=await this.checkTarget(tx,actor,juntaId,targetId);
      await tx.checkRoles(actor,juntaId,roleIds);
      if(actor.id===targetId && target.superadmin){
        const root=await tx.rows<{id:number}>("SELECT rol_id AS id FROM public.roles WHERE codigo='superadmin' AND estado='activo' AND junta_id=$1",[juntaId]);
        if(!root.some(r=>roleIds.includes(r.id))) throw new AppError('CONFLICT','No puede retirar su propio acceso de superadministrador');
      }
      const nombresRol=async(ids:number[])=>(await tx.rows<{name:string}>('SELECT nombre AS name FROM public.roles WHERE rol_id=ANY($1::int[]) ORDER BY nombre',[ids])).map(r=>r.name);
      const rolesPrevios=await nombresRol((await tx.rows<{id:number}>('SELECT rol_id AS id FROM public.usuarios_roles WHERE usuario_id=$1',[targetId])).map(r=>r.id));
      await tx.rows('DELETE FROM public.usuarios_roles WHERE usuario_id=$1',[targetId]);
      for(const id of roleIds) await tx.rows('INSERT INTO public.usuarios_roles(usuario_id,junta_id,rol_id) VALUES($1,$2,$3)',[targetId,juntaId,id]);
      await tx.revokeUserSessions(targetId,this.now());
      await tx.audit(actor.id,juntaId,'ASIGNAR_ROLES','usuarios_roles',targetId,{roleIds,cambios:cambiosDeConjunto('rol',rolesPrevios,await nombresRol(roleIds))});
    });
  }
  listRoles(identity:Identity,juntaId?:number){
    return this.withActor(identity,async(tx,actor)=>{
      if(juntaId===undefined) globalOnly(actor); else await tx.authorize(actor,juntaId,'roles.ver');
      const roles=await tx.rows<Omit<RoleView,'permissions'>>(`SELECT rol_id AS id,junta_id AS "juntaId",codigo AS code,nombre AS name,descripcion AS description,estado='activo' AS active
        FROM public.roles ${juntaId===undefined?'':'WHERE junta_id=$1'} ORDER BY rol_id`,juntaId===undefined?[]:[juntaId]);
      return Promise.all(roles.map(async r=>({...r,permissions:r.code==='superadmin'?[...knownPermissions]:await tx.rolePermissions(r.id)})));
    });
  }
  saveRole(identity:Identity,input:{code?:string;name:string;description?:string|null;juntaId:number},roleId?:number){
    return this.withActor(identity,async(tx,actor)=>{
      await authorizeRoleManagement(tx,actor,input.juntaId,roleId===undefined?'roles.crear':'roles.editar',roleId);
      let code=input.code;
      let previo: {name:string;description:string|null}|null=null;
      if(roleId!==undefined){
        const current=(await tx.rows<{code:string;juntaId:number;name:string;description:string|null}>('SELECT codigo AS code,junta_id AS "juntaId",nombre AS name,descripcion AS description FROM public.roles WHERE rol_id=$1 FOR UPDATE',[roleId]))[0];
        if(!current) throw new AppError('NOT_FOUND','Rol no encontrado');
        if((code!==undefined && current.code!==code) || current.juntaId!==input.juntaId) throw new AppError('BAD_REQUEST','El código y la junta del rol son inmutables');
        code=current.code;
        previo={name:current.name,description:current.description};
      } else if(code!==undefined){
        if(isProtectedRoleCode(code)) throw new AppError('FORBIDDEN','Rol protegido');
      } else {
        // Serializa las altas de la junta para que dos nombres iguales no reciban el mismo código.
        await tx.rows('SELECT pg_advisory_xact_lock(hashtext($1),$2)',['roles_codigo',input.juntaId]);
        const taken=await tx.rows<{code:string}>('SELECT codigo AS code FROM public.roles WHERE junta_id=$1',[input.juntaId]);
        code=deriveRoleCode(input.name,input.juntaId,new Set(taken.map(r=>r.code)));
      }
      const rows=roleId===undefined
        ?await tx.rows<{id:number}>('INSERT INTO public.roles(junta_id,codigo,nombre,descripcion) VALUES($1,$2,$3,$4) RETURNING rol_id AS id',[input.juntaId,code,input.name,input.description??null])
        :await tx.rows<{id:number}>('UPDATE public.roles SET nombre=$2,descripcion=$3 WHERE rol_id=$1 RETURNING rol_id AS id',[roleId,input.name,input.description??null]);
      const cambiosRol=previo?calcularCambios(previo,{name:input.name,description:input.description??null},[{campo:'nombre',clave:'name'},{campo:'descripcion',clave:'description'}]):[];
      await tx.audit(actor.id,input.juntaId,roleId===undefined?'CREAR_ROL':'EDITAR_ROL','roles',rows[0]!.id,cambiosRol.length>0?{cambios:cambiosRol}:undefined);
      return {id:rows[0]!.id,code};
    });
  }
  setRoleState(identity: Identity, roleId: number, active: boolean) {
    return this.withActor(identity, async (tx, actor) => {
      const role = (await tx.rows<{ code: string; juntaId: number; active: boolean }>(`SELECT codigo AS code,junta_id AS "juntaId",estado='activo' AS active FROM public.roles WHERE rol_id=$1 FOR UPDATE`, [roleId]))[0];
      if (!role) throw new AppError('NOT_FOUND', 'Rol no encontrado');
      await authorizeRoleManagement(tx,actor,role.juntaId,'roles.editar',roleId);
      if (role.code === 'superadmin') throw new AppError('CONFLICT', 'El rol superadmin no se puede desactivar');
      await tx.rows('UPDATE public.roles SET estado=$2 WHERE rol_id=$1', [roleId, active ? 'activo' : 'inactivo']);
      await tx.audit(actor.id, role.juntaId, 'ESTADO_ROL', 'roles', roleId, { active, cambios: calcularCambios({ activo: role.active }, { activo: active }, ['activo']) });
    });
  }
  setRolePermissions(identity:Identity,roleId:number,codes:string[]){return this.withActor(identity,(tx,actor)=>replaceRolePermissions(tx,actor,roleId,codes));}
  permissions(identity:Identity){return this.withActor(identity,async(tx,actor)=>{
    if(!actor.superadmin) await tx.authorize(actor,actor.juntaId,'roles.ver');
    return tx.rows<{id:number;code:string;description:string|null}>('SELECT permiso_id AS id,codigo AS code,descripcion AS description FROM permisos ORDER BY codigo');
  });}
  listAccounts(identity:Identity,limit:number,offset:number){return this.withActor(identity,async(tx,actor)=>{
    globalOnly(actor);
    return (await tx.rows<User>(`SELECT ${userColumns} FROM public.usuarios u JOIN public.juntas j USING(junta_id) ORDER BY u.usuario_id LIMIT $1 OFFSET $2`,[limit,offset])).map(publicUser);
  });}
  private async editAccount(tx:SecurityTx,actor:User,target:User,input:AccountUpdate){
    const targetId=target.id;
    if(actor.id===targetId && input.active===false) throw new AppError('CONFLICT','No puede desactivar su propia cuenta');
    const fields={dni:'dni',username:'usuario',email:'correo',firstName:'primer_nombre',middleName:'segundo_nombre',lastName:'primer_apellido',secondLastName:'segundo_apellido',active:'estado'} as const;
    const entries=Object.entries(input).filter(([,v])=>v!==undefined) as [keyof typeof fields,string|boolean|null][];
    if(!entries.length) throw new AppError('BAD_REQUEST','Debe indicar al menos un cambio');
    await tx.rows(`UPDATE public.usuarios SET ${entries.map(([k],i)=>`${fields[k]}=$${i+2}`).join(',')} WHERE usuario_id=$1`,[targetId,...entries.map(([k,v])=>k==='active'?(v?'activo':'inactivo'):k==='email'?String(v).toLowerCase():v||null)]);
    await tx.revokeUserSessions(targetId,this.now());
    const cambiosUsuario=calcularCambios({activo:target.active},{activo:input.active??target.active},['activo']); // el resto son datos personales: solo `fields`
    await tx.audit(actor.id,target.juntaId,'EDITAR_USUARIO','usuarios',targetId,{fields:entries.map(([k])=>k),...(cambiosUsuario.length>0?{cambios:cambiosUsuario}:{})});
    return publicUser((await tx.user(targetId))!);
  }
  updateAccount(identity:Identity,targetId:number,input:AccountUpdate){return this.withActor(identity,async(tx,actor)=>{
    globalOnly(actor);const target=await tx.user(targetId,true);
    if(!target) throw new AppError('NOT_FOUND','Usuario no encontrado');
    return this.editAccount(tx,actor,target,input);
  });}
  updateJuntaUser(identity:Identity,juntaId:number,targetId:number,input:AccountUpdate){return this.withActor(identity,async(tx,actor)=>{
    await tx.authorize(actor,juntaId,'usuarios.editar');
    const target=await this.checkTarget(tx,actor,juntaId,targetId);
    return this.editAccount(tx,actor,target,input);
  });}
  updateOwnName(identity:Identity,input:NameFields){return this.withActor(identity,async(tx,user)=>{
    await tx.rows('UPDATE public.usuarios SET primer_nombre=$2,segundo_nombre=$3,primer_apellido=$4,segundo_apellido=$5 WHERE usuario_id=$1',[user.id,input.firstName,input.middleName||null,input.lastName,input.secondLastName||null]);
    await tx.audit(user.id,user.juntaId,'EDITAR_PERFIL','usuarios',user.id);
    return publicUser((await tx.user(user.id))!);
  });}
}
export type NameFields={firstName:string;middleName?:string|null;lastName:string;secondLastName?:string|null};
export type AccountUpdate=Partial<NameFields>&{dni?:string;username?:string;email?:string;active?:boolean};
