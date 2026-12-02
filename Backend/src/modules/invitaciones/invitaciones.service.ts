import { AppError } from '../../errors/app-error.js';
import { hashPassword, randomToken, tokenHash } from '../../security/crypto.js';
import type { SecurityService } from '../../security/service.js';
import type { SecurityTx,User } from '../../security/repository.js';
import { InvitacionesRepository } from './invitaciones.repository.js';
import type { AcceptanceInput,InvitationInput,InvitationItem } from './invitaciones.schema.js';
export type InvitationMail = { email: string; token: string; junta: string; actor: string; expiraEn: string; mensaje: string|null };
export interface InvitacionesMailer { enviar(mail: InvitationMail): Promise<void> }
export const maskEmail = (email: string) => `${email.slice(0,1)}***@${email.split('@')[1]}`;
export const invalidInvitation = () => new AppError('INVITACION_INVALIDA','El enlace de invitación no es válido o ha vencido');
export function invitationFailure(error: unknown): never {
  if(error instanceof AppError) throw error;
  const code=error && typeof error==='object' && 'code' in error ? error.code : undefined;
  if(code==='IV001') throw invalidInvitation();
  if(code==='IV002') throw new AppError('INVITACION_EMAIL_EXISTENTE','El correo ya pertenece a una cuenta');
  if(code==='IV003') throw new AppError('BAD_REQUEST','Datos de cuenta inválidos');
  if(code==='IV004') throw new AppError('USUARIO_EN_USO','El nombre de usuario ya está en uso');
  if(code==='IV005') throw new AppError('CONFLICT','Un rol de la invitación ya no está activo');
  if(code==='23505') throw new AppError('CONFLICT','Los datos ya están registrados');
  throw new AppError('INTERNAL_ERROR','No se pudo completar la invitación');
}
export class InvitacionesService {
  constructor(private readonly security: SecurityService,private readonly mailer: InvitacionesMailer) {}
  async send(result: { item: InvitationItem; mail: InvitationMail }) {
    let correoEnviado=false;
    try { await this.mailer.enviar(result.mail); correoEnviado=true; } catch { /* Ya se confirmó la transacción. */ }
    return { ...result.item,correoEnviado };
  }
  private async mail(tx: SecurityTx,actor: User,item: InvitationItem,token: string,junta: number) {
    const row=(await tx.connection.query<{ nombre: string }>('SELECT nombre FROM public.juntas WHERE junta_id=$1',[junta])).rows[0]!;
    return { item,mail: { email:item.email,token,junta:row.nombre,actor:actor.firstName,expiraEn:item.expiraEn,mensaje:item.mensaje } };
  }
  async create(tx: SecurityTx,actor: User,junta: number,d: InvitationInput) {
    const repo=new InvitacionesRepository(tx.connection);
    const superRole=await tx.connection.query("SELECT 1 FROM public.roles WHERE rol_id=ANY($1::int[]) AND codigo='superadmin'",[d.roleIds]);
    if(superRole.rows.length) throw new AppError('FORBIDDEN','No se permite invitar como superadministrador');
    await tx.checkRoles(actor,junta,d.roleIds);
    if(await repo.correoExiste(d.email)) throw new AppError('INVITACION_EMAIL_EXISTENTE','El correo ya pertenece a una cuenta');
    const previous=await repo.pending(junta,d.email);
    if(previous?.estado==='pendiente') throw new AppError('INVITACION_PENDIENTE_EXISTENTE','Ya hay una invitación pendiente para ese correo');
    if(previous) await repo.revoke(junta,previous.id,actor.id);
    const token=randomToken();
    const item=await repo.create(junta,actor.id,d,tokenHash(token));
    await tx.audit(actor.id,junta,'CREAR_INVITACION','invitaciones',item.invitacionId,{ correo:maskEmail(d.email) },'invitaciones');
    return this.mail(tx,actor,item,token,junta);
  }
  async change(tx: SecurityTx,actor: User,junta: number,id: number,resend: boolean) {
    const repo=new InvitacionesRepository(tx.connection),item=await repo.item(junta,id,true);
    if(!item) throw new AppError('NOT_FOUND','La invitación no existe en esta junta');
    if(!['pendiente','vencida'].includes(item.estado)) throw new AppError('INVITACION_NO_PENDIENTE','La invitación ya no está pendiente');
    let token='';
    if(resend) {
      if(item.envios>=6) throw new AppError('CONFLICT','Se alcanzó el límite de reenvíos');
      await tx.checkRoles(actor,junta,item.roleIds);
      token=randomToken();
      if(!await repo.rotate(junta,id,tokenHash(token))) throw new AppError('TOO_MANY_REQUESTS','Espere 60 segundos antes de reenviar');
    } else await repo.revoke(junta,id,actor.id);
    await tx.audit(actor.id,junta,resend?'REENVIAR_INVITACION':'REVOCAR_INVITACION','invitaciones',id,{ correo:maskEmail(item.email) },'invitaciones');
    const updated=(await repo.item(junta,id))!;
    return resend ? this.mail(tx,actor,updated,token,junta) : updated;
  }
  async publicInfo(token: string) {
    if(!/^[A-Za-z0-9_-]{43}$/.test(token)) throw invalidInvitation();
    const row=await this.security.repository.transaction(tx => new InvitacionesRepository(tx.connection).publicInfo(tokenHash(token))).catch(invitationFailure);
    if(!row) throw invalidInvitation();
    return { juntaNombre:row.juntaNombre,correoEnmascarado:maskEmail(row.email),roles:row.roles,expiraEn:row.expiraEn };
  }
  async accept(token: string,data: AcceptanceInput) {
    if(!/^[A-Za-z0-9_-]{43}$/.test(token)) throw invalidInvitation();
    const hash=tokenHash(token),passwordHash=await hashPassword(data.password);
    await this.security.repository.transaction(async tx => {
      const repo=new InvitacionesRepository(tx.connection),row=await repo.publicInfo(hash);
      if(!row) throw invalidInvitation();
      if((await tx.connection.query('SELECT 1 FROM public.usuarios WHERE lower(btrim(usuario))=lower(btrim($1))',[data.username])).rows.length) throw new AppError('USUARIO_EN_USO','El nombre de usuario ya está en uso');
      if((await tx.connection.query('SELECT 1 FROM public.usuarios WHERE dni=$1',[data.dni])).rows.length) throw new AppError('CONFLICT','El DNI ya está registrado');
      const userId=await repo.accept(hash,data,passwordHash);
      await tx.audit(userId,row.juntaId,'ACEPTAR_INVITACION','invitaciones',row.id,{ correo:maskEmail(row.email) },'invitaciones');
    }).catch(invitationFailure);
    return { aceptada:true as const };
  }
}
