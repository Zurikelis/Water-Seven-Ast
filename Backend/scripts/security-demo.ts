import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { initializeDevelopmentFixture,seedDevelopmentFixture } from './development-fixture.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { hashPassword } from '../src/security/crypto.js';
import { SecurityRepository } from '../src/security/repository.js';
import { SecurityService } from '../src/security/service.js';
import { inspectSecuritySchema } from '../src/security/schema-readiness.js';
import { LocalSecurityPool } from './local-security-db.js';

if (process.env.NODE_ENV === 'production') throw new Error('La demo solo está disponible en desarrollo local');
const dataName = process.env.DEMO_DATA_NAME ?? 'security-demo-development';
if (!/^[a-z0-9-]+$/.test(dataName)) throw new Error('DEMO_DATA_NAME debe ser un nombre de carpeta local');
const directory = new URL(`../.local/${dataName}/`, import.meta.url);
const frontendOrigin = new URL(process.env.DEMO_FRONTEND_URL ?? 'http://localhost:5174').origin;
await mkdir(directory, { recursive: true });
const credentialsPath = new URL('credentials.json', directory);
let credentials: { password: string; jwtSecret: string; users: string[] };
try { credentials = JSON.parse(await readFile(credentialsPath, 'utf8')); }
catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  credentials = { password: randomBytes(24).toString('base64url'), jwtSecret: randomBytes(48).toString('base64url'),
    users: ['demo.root', 'demo.admin_a', 'demo.tesorero', 'demo.admin_b'] };
  await writeFile(credentialsPath, JSON.stringify(credentials, null, 2), { mode: 0o600 });
}
const db = new PGlite(fileURLToPath(new URL('postgres/', directory)), {extensions:{btree_gist}});
const initialized = (await db.query<{ exists: string | null }>("SELECT to_regclass('public.usuarios') AS exists")).rows[0]?.exists;
if (!initialized) {
  await initializeDevelopmentFixture(db);
  await seedDevelopmentFixture(db, await hashPassword(credentials.password));
}
if (!(await inspectSecuritySchema(new LocalSecurityPool(db))).ready) {
  await db.close();
  throw new Error('La carpeta demo tiene un esquema anterior. Usá un DEMO_DATA_NAME nuevo; los datos anteriores se conservan.');
}
const port = Number(process.env.DEMO_PORT ?? 3001);
const origins = [frontendOrigin, `http://localhost:${port}`, `http://127.0.0.1:${port}`];
const service = await SecurityService.create(new SecurityRepository(new LocalSecurityPool(db)), credentials.jwtSecret, {
  async sendReset(email, token) {
    const mails = new URL('mail/', directory);
    await mkdir(mails, { recursive: true });
    await writeFile(new URL(`${randomUUID()}.json`, mails), JSON.stringify({ email, url: `${frontendOrigin}/cambiar-contrasena?token=${token}` }, null, 2), { mode: 0o600 });
  },
});
const config = loadConfig({ NODE_ENV: 'development', HOST: '127.0.0.1', PORT: String(port), CORS_ORIGINS: origins.join(',') });
const rateLimitMax = Number(process.env.DEMO_RATE_LIMIT_MAX ?? 10);
if (!Number.isInteger(rateLimitMax) || rateLimitMax < 1 || rateLimitMax > 10000) throw new Error('DEMO_RATE_LIMIT_MAX inválido');
const app = await buildApp(config, { security: { service, secureCookie: false, sameSite: 'lax', allowedOrigins: origins, rateLimitMax } });
app.addHook('onClose', () => db.close());
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void app.close(); });
try {
  await app.listen({ host: config.host, port: config.port });
  console.log(`Demo local: http://localhost:${port}/docs`);
  console.log(`Usuarios y contraseña: Backend/.local/${dataName}/credentials.json`);
} catch (error) { await app.close(); throw error; }
