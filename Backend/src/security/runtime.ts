import { databaseUrl, databaseTarget } from '../../scripts/database-target.mjs';
import { inspectSecuritySchema,permissionCatalogError } from './schema-readiness.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { Pool } from 'pg';
import { z } from 'zod';
import { SecurityRepository } from './repository.js';
import { correoRecuperacion } from '../modules/correo/plantillas.js';
import { defaultSecuritySettings, SecurityService, type ResetMailer } from './service.js';
import type { SecurityRuntime } from './routes.js';

const settingsSchema = z.object({
  DATABASE_URL: z.string().url().refine((s) => /^postgres(?:ql)?:/.test(s)),
  JWT_SECRET: z.string().min(32),
  AUTH_ACCESS_SECONDS: z.coerce.number().int().min(60).max(3600).default(defaultSecuritySettings.accessSeconds),
  AUTH_SESSION_SECONDS: z.coerce.number().int().min(300).max(604800).default(defaultSecuritySettings.sessionSeconds),
  AUTH_IDLE_SECONDS: z.coerce.number().int().min(60).max(86400).default(defaultSecuritySettings.idleSeconds),
  AUTH_RESET_SECONDS: z.coerce.number().int().min(60).max(3600).default(defaultSecuritySettings.resetSeconds),
  AUTH_FRONTEND_URL: z.url().default('http://localhost:5173'),
  AUTH_COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  SMTP_HOST: z.string().min(1).optional(), SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().min(1).optional(), SMTP_PASSWORD: z.string().min(1).optional(),
  SMTP_FROM: z.string().min(1).default('Water 7 <no-reply@localhost>'),
});

export async function createSecurityRuntime(env: NodeJS.ProcessEnv, allowedOrigins: string[]): Promise<{ runtime: SecurityRuntime; close: () => Promise<void> } | undefined> {
  const selected = databaseUrl(env, false, false);
  if (!selected && !env.JWT_SECRET) {
    if (env.NODE_ENV === 'production') throw new Error(`Producción requiere ${databaseTarget(env).pooledKey} y JWT_SECRET`);
    if (env.DB_TARGET) databaseUrl(env);
    return undefined;
  }
  if (!selected) databaseUrl(env);
  const parsed = settingsSchema.safeParse({ ...Object.fromEntries(Object.entries(env).filter(([, value]) => value !== '')), DATABASE_URL: selected });
  if (!parsed.success) throw new Error(`Configuración de seguridad inválida: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`);
  const config = parsed.data;
  const production = env.NODE_ENV === 'production';
  const frontend = new URL(config.AUTH_FRONTEND_URL);
  if (!allowedOrigins.includes(frontend.origin) || frontend.origin !== config.AUTH_FRONTEND_URL ||
    (production && frontend.protocol !== 'https:')) throw new Error('AUTH_FRONTEND_URL debe ser un origen permitido; HTTPS en producción');
  if (config.AUTH_COOKIE_SAME_SITE === 'none' && !production) throw new Error('SameSite=None requiere HTTPS de producción');
  if (production && (!config.SMTP_HOST || !config.SMTP_FROM || config.SMTP_FROM.includes('@localhost'))) {
    throw new Error('Producción requiere SMTP_HOST y SMTP_FROM válido para recuperación');
  }
  if (Boolean(config.SMTP_USER) !== Boolean(config.SMTP_PASSWORD)) throw new Error('SMTP_USER y SMTP_PASSWORD deben configurarse juntos');
  const pool = new Pool({ connectionString: config.DATABASE_URL, max: 5, connectionTimeoutMillis: 10000 });
  pool.on('error', () => { console.error('Se perdió una conexión inactiva de seguridad; se abrirá otra cuando sea necesaria.'); });
  try {
    const readiness = await inspectSecuritySchema(pool);
    if (!readiness.ready) throw new Error(readiness.pending.join(', '));
  } catch (error) {
    await pool.end();
    if (error instanceof Error && error.message===permissionCatalogError) throw error;
    throw new Error(`Seguridad requiere el esquema DBA vigente y acceso a ${databaseTarget(env).environment}. Ejecutá npm run security:check.`);
  }
  const transport = config.SMTP_HOST ? nodemailer.createTransport({
    host: config.SMTP_HOST, port: config.SMTP_PORT, secure: config.SMTP_PORT === 465,
    requireTLS: config.SMTP_PORT !== 465,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } : undefined,
  }) : nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
  const mailer: ResetMailer = {
    async sendReset(email, token) {
      const url = new URL('/cambiar-contrasena', frontend);
      url.searchParams.set('token', token);
      try {
        const cuerpo = correoRecuperacion({ enlace: url.href, minutos: config.AUTH_RESET_SECONDS / 60, origen: frontend.origin });
        const result = await transport.sendMail({ from: config.SMTP_FROM, to: email, subject: 'Recuperar acceso a Water 7', text: cuerpo.text, html: cuerpo.html });
        if (!config.SMTP_HOST) {
          const directory = new URL('../../.local/mail/', import.meta.url);
          await mkdir(directory, { recursive: true });
          await writeFile(fileURLToPath(new URL(`${randomUUID()}.eml`, directory)), result.message, { mode: 0o600 });
        }
      } catch {
        console.error('No se pudo entregar un correo de recuperación; token invalidado.');
        throw new Error('Transporte de correo no disponible');
      }
    },
  };
  try {
    const service = await SecurityService.create(new SecurityRepository(pool), config.JWT_SECRET, mailer, {
      accessSeconds: config.AUTH_ACCESS_SECONDS, sessionSeconds: config.AUTH_SESSION_SECONDS,
      idleSeconds: config.AUTH_IDLE_SECONDS, resetSeconds: config.AUTH_RESET_SECONDS,
    });
    return { runtime: { service, secureCookie: production, sameSite: config.AUTH_COOKIE_SAME_SITE, allowedOrigins }, close: () => pool.end() };
  } catch (error) { await pool.end(); throw error; }
}
