import type { SecurityService } from '../../security/service.js';
import type { RegistroInput,RegistroQuery } from './registro.schema.js';
import { RegistroRepository } from './registro.repository.js';
import { AppError } from '../../errors/app-error.js';
import type { Identity,SecurityTx,User } from '../../security/repository.js';
import { hashPassword,randomToken } from '../../security/crypto.js';
import { PostgresJuntasRepository } from '../juntas/juntas.repository.js';
import { createJuntaSchema } from '../juntas/juntas.schema.js';
import { correoAprobacionJunta } from '../correo/plantillas.js';
import nodemailer from 'nodemailer';
import { z } from 'zod';
export type ApprovalMail = { correo: string; usuario: string; passwordTemporal: string };
export interface RegistroMailer { sendApproval(message: ApprovalMail): Promise<void> }
function safeFailure(error: unknown): never {
  if (error instanceof AppError) throw error;
  throw new AppError('INTERNAL_ERROR','No se pudo completar el registro');
}
export function createRegistroMailer(env: NodeJS.ProcessEnv = process.env): RegistroMailer {
  return { async sendApproval(message) {
    const settings=z.object({ SMTP_HOST: z.string().min(1),SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
      SMTP_USER: z.string().min(1).optional(),SMTP_PASSWORD: z.string().min(1).optional(),SMTP_FROM: z.string().min(1),
      AUTH_FRONTEND_URL: z.url().refine(value => { const url=new URL(value); return url.origin===value && ['http:','https:'].includes(url.protocol); }),
    }).safeParse(Object.fromEntries(Object.entries(env).filter(([,value]) => value !== '')));
    if (!settings.success) throw new Error('Correo de aprobación no configurado');
    const config=settings.data;
    if (Boolean(config.SMTP_USER)!==Boolean(config.SMTP_PASSWORD) || (env.NODE_ENV==='production' && !config.AUTH_FRONTEND_URL.startsWith('https://'))) throw new Error('Correo de aprobación no configurado');
    const transport=nodemailer.createTransport({ host: config.SMTP_HOST,port: config.SMTP_PORT,secure: config.SMTP_PORT===465,requireTLS: config.SMTP_PORT!==465,
      auth: config.SMTP_USER ? { user: config.SMTP_USER,pass: config.SMTP_PASSWORD } : undefined });
    const cuerpo=correoAprobacionJunta({ usuario: message.usuario,passwordTemporal: message.passwordTemporal,accesoUrl: new URL('/login',config.AUTH_FRONTEND_URL).href,origen: config.AUTH_FRONTEND_URL });
    try { await transport.sendMail({ from: config.SMTP_FROM,to: message.correo,subject: 'Solicitud de junta aprobada — Water 7',text: cuerpo.text,html: cuerpo.html }); } finally { transport.close(); }
  } };
}
export class RegistroService {
  constructor(private readonly security: SecurityService,private readonly mailer: RegistroMailer = createRegistroMailer()) {}
  private withRoot<T>(identity: Identity,work: (repository: RegistroRepository,tx: SecurityTx,actor: User) => Promise<T>) {
    return this.security.withActor(identity,async (tx,actor) => {
      if (!actor.superadmin) throw new AppError('FORBIDDEN','Se requiere superadministrador');
      return work(new RegistroRepository(tx.connection),tx,actor);
    }).catch(safeFailure);
  }
  list(identity: Identity,query: RegistroQuery) { return this.withRoot(identity,repository => repository.list(query)); }
  detail(identity: Identity,solicitudId: number) {
    return this.withRoot(identity,async repository => {
      const row=await repository.find(solicitudId);
      if (!row) throw new AppError('NOT_FOUND','Solicitud no encontrada');
      return row;
    });
  }
  async approve(identity: Identity,solicitudId: number,dni: string) {
    const result=await this.withRoot(identity,async (repository,tx,actor) => {
      await repository.lockApprovals();
      const solicitud=await repository.find(solicitudId,true);
      if (!solicitud) throw new AppError('NOT_FOUND','Solicitud no encontrada');
      if (solicitud.estado!=='pendiente') throw new AppError('CONFLICT','La solicitud ya fue resuelta');
      const conflict=await repository.conflicts(solicitud,dni);
      if (conflict.dni) throw new AppError('CONFLICT','El DNI ya está registrado');
      if (conflict.correo) throw new AppError('CONFLICT','El correo ya pertenece a una cuenta');
      if (conflict.nombre) throw new AppError('CONFLICT','Ya existe una junta con ese nombre');
      const junta=await new PostgresJuntasRepository(tx.connection).create(createJuntaSchema.parse({ ...solicitud.junta,activa: true }));
      const roleId=await repository.createRole(junta.id);
      await tx.authorize(actor,junta.id,'usuarios.crear');
      await tx.authorize(actor,junta.id,'usuarios.asignar_roles');
      await tx.checkRoles(actor,junta.id,[roleId]);
      const usuario=`admin_j${junta.id}`;
      const passwordTemporal=randomToken();
      const userId=await repository.createUser(solicitud,junta.id,usuario,await hashPassword(passwordTemporal),roleId,dni);
      await repository.approve(solicitudId,actor.id,junta.id);
      await tx.audit(actor.id,junta.id,'CREAR_JUNTA','juntas',junta.id,{ fields: ['nombre','direccion','telefono','correo'] },'registro');
      await tx.audit(actor.id,junta.id,'CREAR_USUARIO','usuarios',userId,{ roleIds: [roleId] },'registro');
      await tx.audit(actor.id,null,'APROBAR_REGISTRO_JUNTA','solicitudes_registro_junta',solicitudId,{ juntaId: junta.id,usuarioId: userId },'registro');
      return { solicitud: (await repository.find(solicitudId))!,juntaId: junta.id,mail: { correo: solicitud.solicitante.correo,usuario,passwordTemporal } };
    });
    let correoEnviado=false;
    try { await this.mailer.sendApproval(result.mail); correoEnviado=true; } catch { /* La aprobación ya está comprometida; no exponer error ni credenciales. */ }
    return { solicitud: result.solicitud,juntaId: result.juntaId,correoEnviado,...(!correoEnviado ? { aviso: 'correo pendiente: use el reinicio administrativo de contraseña' } : {}) };
  }
  async request(data: RegistroInput, ip: string) {
    await this.security.repository.transaction(tx => new RegistroRepository(tx.connection).request(data,ip)).catch(safeFailure);
    return { message: 'Si la solicitud puede registrarse, será revisada por la administración.' };
  }
  reject(identity: Identity,solicitudId: number,motivo: string) {
    return this.withRoot(identity,async (repository,tx,actor) => {
      const row=await repository.find(solicitudId,true);
      if (!row) throw new AppError('NOT_FOUND','Solicitud no encontrada');
      if (row.estado!=='pendiente') throw new AppError('CONFLICT','La solicitud ya fue resuelta');
      await repository.reject(solicitudId,actor.id,motivo);
      await tx.audit(actor.id,null,'RECHAZAR_REGISTRO_JUNTA','solicitudes_registro_junta',solicitudId,{ fields: ['motivo'] },'registro');
      return (await repository.find(solicitudId))!;
    });
  }
}
