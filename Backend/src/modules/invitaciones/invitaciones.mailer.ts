import { mkdir,writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { correoInvitacion } from '../correo/plantillas.js';
import type { InvitacionesMailer } from './invitaciones.service.js';
export function createInvitacionesMailer(env: NodeJS.ProcessEnv = process.env): InvitacionesMailer {
  return { async enviar(mail) {
    const base=z.url().safeParse(env.AUTH_FRONTEND_URL);
    if(!base.success || !['http:','https:'].includes(new URL(base.data).protocol) ||
      (env.NODE_ENV==='production' && !base.data.startsWith('https://'))) throw new Error('Correo no configurado');
    const link=new URL(`/invitacion/${mail.token}`,base.data).href;
    const {text,html}=correoInvitacion({actor:mail.actor,junta:mail.junta,enlace:link,expiraEn:mail.expiraEn,mensaje:mail.mensaje,origen:new URL(base.data).origin});
    if(!env.SMTP_HOST && env.NODE_ENV!=='production' && env.NODE_ENV!=='test') {
      // Sin SMTP en desarrollo: se guarda el texto y el HTML para revisarlos sin enviar nada.
      const nombre=`.local/mail/invitacion-${randomUUID()}`;
      await mkdir('.local/mail',{recursive:true});
      await writeFile(`${nombre}.txt`,`Para: ${mail.email}\n${text}`,{mode:0o600});
      await writeFile(`${nombre}.html`,html,{mode:0o600});
      return;
    }
    const settings=z.object({ SMTP_HOST:z.string().min(1),SMTP_FROM:z.string().min(1),SMTP_PORT:z.coerce.number().int().min(1).max(65535).default(587),SMTP_USER:z.string().optional(),SMTP_PASSWORD:z.string().optional() }).safeParse(env);
    if(!settings.success) throw new Error('Correo no configurado');
    const s=settings.data;
    if(Boolean(s.SMTP_USER)!==Boolean(s.SMTP_PASSWORD)) throw new Error('Correo no configurado');
    const transport=nodemailer.createTransport({host:s.SMTP_HOST,port:s.SMTP_PORT,secure:s.SMTP_PORT===465,requireTLS:s.SMTP_PORT!==465,
      auth:s.SMTP_USER?{user:s.SMTP_USER,pass:s.SMTP_PASSWORD}:undefined});
    try { await transport.sendMail({from:s.SMTP_FROM,to:mail.email,subject:'Invitación a Water 7',text,html}); } finally {transport.close();}
  } };
}
