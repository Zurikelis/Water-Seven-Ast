import { readFile } from 'node:fs/promises';
import { seedDevelopmentFixture } from '../scripts/development-fixture.js';
import { createIntegrationDatabase, type IntegrationDatabase } from './integration-database.js';
import { is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { inspectSecuritySchema } from '../src/security/schema-readiness.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { QueryResultRow } from 'pg';
import { buildApp } from '../src/app.js';
import { hashPassword, tokenHash } from '../src/security/crypto.js';
import { SecurityRepository, type SqlPool } from '../src/security/repository.js';
import { defaultSecuritySettings, SecurityService } from '../src/security/service.js';
import { reiniciarDatosDePrueba, testConfig } from './helpers.js';
import { getTableConfig } from 'drizzle-orm/pg-core';
import * as generatedSchema from '../src/db/generated-development/schema.js';
import { referenceInventory } from './reference-inventory.js';

const password = 'Temporal.segura.2026!';
const nextPassword = 'Nueva.segura.2026!!';
const origin = 'http://localhost:5173';
let db: IntegrationDatabase;
let app: FastifyInstance;
let service: SecurityService;
let now: Date;
let hash: string;
const mails: { email: string; token: string }[] = [];
let mailFails = false;
class EmbeddedPool implements SqlPool {
  private tail = Promise.resolve();
  async query<T extends QueryResultRow>(text: string, values?: unknown[]) { return db.query<T>(text, values); }
  async connect() {
    const previous = this.tail;
    let unlock!: () => void;
    this.tail = new Promise<void>((resolve) => { unlock = resolve; });
    await previous;
    return { query: this.query.bind(this), release: () => unlock() };
  }
}
const headers = (token: string) => ({ authorization: `Bearer ${token}`, origin });
async function login(username = 'admin') {
  const response = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: username, password } });
  expect(response.statusCode, response.body).toBe(200);
  return { ...response.json(), cookie: response.headers['set-cookie']!.toString().split(';')[0]! } as {
    accessToken: string; cookie: string; user: { id: number; mustChangePassword: boolean };
  };
}
const refresh = (cookie: string, reqOrigin = origin) => app.inject({ method: 'POST', url: '/auth/refresh', headers: { origin: reqOrigin, cookie } });

beforeAll(async () => {
  const fixture = await createIntegrationDatabase();
  db = fixture.db;
  hash = await hashPassword(password);
  service = await SecurityService.create(new SecurityRepository(fixture.mode === 'postgres' ? fixture.pool : new EmbeddedPool()), 'testing-secret-with-at-least-thirty-two-bytes', {
    async sendReset(email, token) { if (mailFails) throw new Error('offline'); mails.push({ email, token }); },
  }, defaultSecuritySettings, () => now);
  app = await buildApp(testConfig(), { security: { service, secureCookie: true, sameSite: 'lax', allowedOrigins: [origin], rateLimitMax: 1000 } });
  await app.ready();
}, 60_000);

beforeEach(async () => {
  now = new Date();
  mails.length = 0;
  mailFails = false;
  await reiniciarDatosDePrueba(db);
  await seedDevelopmentFixture(db,hash);
  await db.exec(`UPDATE usuarios SET usuario=CASE usuario_id WHEN 1 THEN 'root' WHEN 2 THEN 'admin' WHEN 3 THEN 'lector' WHEN 4 THEN 'otra' WHEN 5 THEN 'inactivo' ELSE usuario END;
    UPDATE usuarios SET correo=usuario||'@example.test';`);

});
afterAll(async () => { await app?.close(); await db?.close(); });

describe('seguridad sprint 1: PostgreSQL real embebido + HTTP', () => {
  it('V1: credenciales inexistentes, incorrectas e inactivas devuelven el mismo 401', async () => {
    const responses = [];
    for (const [username, pass] of [['nadie', password], ['admin', 'incorrecta'], ['inactivo', password]]) {
      responses.push(await app.inject({ method: 'POST', url: '/auth/login', payload: { login: username, password: pass } }));
    }
    expect(responses.map((r) => r.statusCode)).toEqual([401, 401, 401]);
    expect(new Set(responses.map((r) => r.body)).size).toBe(1);
  });
  it('V1,V9: login normalizado, cookie protegida y respuesta sin secretos', async () => {
    const response = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: ' ADMIN@EXAMPLE.TEST ', password } });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['set-cookie']).toMatch(/HttpOnly/);
    expect(response.headers['set-cookie']).toMatch(/Secure/);
    expect(response.headers['set-cookie']).toMatch(/SameSite=Lax/i);
    expect(response.body).not.toContain('passwordHash');
    expect(response.body).not.toContain('refreshToken');
    expect(response.json().juntas.map((j: { id: number }) => j.id)).toEqual([1]);
    const rows = await db.query<{ token_hash: string }>('SELECT token_hash FROM public.auth_refresh_tokens');
    expect(rows.rows[0]!.token_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it('V2: rechaza acceso anónimo y JWT alterado', async () => {
    expect((await app.inject('/auth/me')).statusCode).toBe(401);
    const session = await login();
    const parts = session.accessToken.split('.');
    parts[1] = Buffer.from(JSON.stringify({ sub: '1', sid: 'inventado' })).toString('base64url');
    expect((await app.inject({ url: '/auth/me', headers: headers(parts.join('.')) })).statusCode).toBe(401);
  });
  it('V2: JWT vencido falla y refresh activo permite continuar', async () => {
    const session = await login();
    now = new Date(now.getTime() + 900_000);
    expect((await app.inject({ url: '/auth/me', headers: headers(session.accessToken) })).statusCode).toBe(401);
    expect((await refresh(session.cookie)).statusCode).toBe(200);
  });
  it('V2: logout invalida inmediatamente el JWT anterior', async () => {
    const session = await login();
    expect((await app.inject({ method: 'POST', url: '/auth/logout', headers: headers(session.accessToken) })).statusCode).toBe(200);
    expect((await app.inject({ url: '/auth/me', headers: headers(session.accessToken) })).statusCode).toBe(401);
    expect((await refresh(session.cookie)).statusCode).toBe(401);
  });
  it('V3: refresh rota y reutilizar el anterior revoca la sesión y el nuevo JWT', async () => {
    const session = await login();
    const rotated = await refresh(session.cookie);
    expect(rotated.statusCode).toBe(200);
    expect(rotated.headers['set-cookie']).not.toEqual(session.cookie);
    expect((await refresh(session.cookie)).statusCode).toBe(401);
    expect((await app.inject({ url: '/auth/me', headers: headers(rotated.json().accessToken) })).statusCode).toBe(401);
    const revoked = await db.query<{ revocada_en: Date | null }>('SELECT revocada_en FROM public.auth_sesiones');
    expect(revoked.rows[0]!.revocada_en).not.toBeNull();
  });
  it('V3: un refresh inventado con sid conocido no revoca la sesión', async () => {
    const session = await login();
    const fake = session.cookie.slice(0, session.cookie.lastIndexOf('.') + 1) + 'a'.repeat(43);
    expect((await refresh(fake)).statusCode).toBe(401);
    expect((await app.inject({ url: '/auth/me', headers: headers(session.accessToken) })).statusCode).toBe(200);
  });
  it('V3: dos refresh simultáneos no emiten dos sesiones válidas', async () => {
    const session = await login();
    const responses = await Promise.all([refresh(session.cookie), refresh(session.cookie)]);
    expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 401]);
    expect((await app.inject({ url: '/auth/me', headers: headers(responses.find((r) => r.statusCode === 200)!.json().accessToken) })).statusCode).toBe(401);
  });
  it('V2: límite de inactividad y vencimiento absoluto se respetan', async () => {
    const first = await login();
    now = new Date(now.getTime() + defaultSecuritySettings.idleSeconds * 1000);
    expect((await refresh(first.cookie)).statusCode).toBe(401);
    const second = await login();
    await db.query('UPDATE auth_sesiones SET ultimo_uso=$1', [new Date(now.getTime() + 28_800_000)]);
    now = new Date(now.getTime() + defaultSecuritySettings.sessionSeconds * 1000);
    expect((await refresh(second.cookie)).statusCode).toBe(401);
  });
  it('V4: usuario de A no consulta ni modifica B, aunque conozca IDs', async () => {
    const session = await login();
    expect((await app.inject({ url: '/juntas/1/usuarios', headers: headers(session.accessToken) })).statusCode).toBe(200);
    expect((await app.inject({ url: '/juntas/2/usuarios', headers: headers(session.accessToken) })).statusCode).toBe(403);
    expect((await app.inject({ method: 'PATCH', url: '/juntas/2/usuarios/4/estado', headers: headers(session.accessToken), payload: { active: false } })).statusCode).toBe(403);
  });
  it('V4: rol revocado y cuenta desactivada surten efecto inmediato', async()=>{
    const session=await login();
    await db.exec('DELETE FROM usuarios_roles WHERE usuario_id=2');
    expect((await app.inject({url:'/juntas/1/usuarios',headers:headers(session.accessToken)})).statusCode).toBe(403);
    await db.exec("UPDATE usuarios SET estado='inactivo' WHERE usuario_id=2");
    expect((await app.inject({url:'/auth/me',headers:headers(session.accessToken)})).statusCode).toBe(401);
  });

  it('V4,V23: rol inactivo pierde privilegios sin confiar en JWT',async()=>{
    const session=await login();
    await db.exec("UPDATE roles SET estado='inactivo' WHERE rol_id=2");
    expect((await app.inject({url:'/juntas/1/usuarios',headers:headers(session.accessToken)})).statusCode).toBe(403);
  });

  it('V4,V24: tesorero conserva perfil pero no administra ni cambia de junta',async()=>{
    const session=await login('lector');
    expect((await app.inject({url:'/auth/me',headers:headers(session.accessToken)})).statusCode).toBe(200);
    for(const id of [1,2]) expect((await app.inject({url:`/juntas/${id}/usuarios`,headers:headers(session.accessToken)})).statusCode).toBe(403);
    expect((await app.inject({url:'/juntas',headers:headers(session.accessToken)})).json().map((j:{id:number})=>j.id)).toEqual([1]);
    const inactive=await app.inject({method:'POST',url:'/auth/login',payload:{login:'demo.junta_inactiva',password}});
    expect(inactive.statusCode).toBe(401);
  });

  it('V5,V54: admin crea roles locales sin autoasignación ni superadmin',async()=>{
    const admin=await login();
    expect((await app.inject({method:'POST',url:'/roles',headers:headers(admin.accessToken),payload:{code:'test',name:'Test',juntaId:1}})).statusCode).toBe(201);
    expect((await app.inject({method:'POST',url:'/roles',headers:headers(admin.accessToken),payload:{code:'ajeno',name:'Ajeno',juntaId:2}})).statusCode).toBe(403);
    for(const [user,roles] of [[2,[3]],[3,[1]],[3,[4]]] as const) expect((await app.inject({method:'PUT',url:`/juntas/1/usuarios/${user}/roles`,headers:headers(admin.accessToken),payload:{roleIds:roles}})).statusCode).toBe(403);
    expect((await app.inject({method:'PUT',url:'/juntas/1/usuarios/3/roles',headers:headers(admin.accessToken),payload:{roleIds:[2]}})).statusCode).toBe(200);
  });

  it('V5,V23: superadmin crea rol por junta; desconocido no obtiene permisos',async()=>{
    const root=await login('root');
    const role=await app.inject({method:'POST',url:'/roles',headers:headers(root.accessToken),payload:{code:'nuevo',name:'Nuevo',juntaId:1}});
    expect(role.statusCode,role.body).toBe(201);
    const roles=(await app.inject({url:'/juntas/1/roles',headers:headers(root.accessToken)})).json();
    expect(roles.find((r:{id:number})=>r.id===role.json().id).permissions).toEqual([]);
    expect((await app.inject({method:'PUT',url:'/juntas/2/usuarios/3/roles',headers:headers(root.accessToken),payload:{roleIds:[4]}})).statusCode).toBe(404);
    expect((await app.inject({method:'PUT',url:'/juntas/1/usuarios/1/roles',headers:headers(root.accessToken),payload:{roleIds:[2]}})).statusCode).toBe(409);
  });

  it('V5,V8: crear usuario fuerza cambio inicial y rechaza campos de elevación', async () => {
    const admin = await login();
    const body = { dni: '0801199900090', username: 'nuevo', email: 'nuevo@example.test', firstName: 'Nuevo', lastName: 'Usuario', password, roleIds: [2] };
    for (const dni of [undefined,'123','abcdefghijklm']) {
      expect((await app.inject({method:'POST',url:'/juntas/1/usuarios',headers:headers(admin.accessToken),payload:{...body,dni}})).statusCode).toBe(400);
    }
    const duplicate=await app.inject({method:'POST',url:'/juntas/1/usuarios',headers:headers(admin.accessToken),payload:{...body,dni:'0801199900002'}});
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.body).not.toContain('demo.admin');
    expect((await app.inject({ method: 'POST', url: '/juntas/1/usuarios', headers: headers(admin.accessToken), payload: { ...body, superadmin: true } })).statusCode).toBe(400);
    const created = await app.inject({ method: 'POST', url: '/juntas/1/usuarios', headers: headers(admin.accessToken), payload: body });
    expect(created.statusCode, created.body).toBe(201);
    expect(created.json().mustChangePassword).toBe(true);
    expect(created.json().dni).toBe('0801-••••-•••••');
    expect(created.body).not.toContain(body.dni);
    const session = await login('nuevo');
    expect((await app.inject({ url: '/auth/me', headers: headers(session.accessToken) })).statusCode).toBe(200);
    expect((await app.inject({ url: '/juntas/1/usuarios', headers: headers(session.accessToken) })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/auth/change-password', headers: headers(session.accessToken), payload: { currentPassword: password, newPassword: nextPassword } })).statusCode).toBe(200);
    expect((await app.inject({ url: '/auth/me', headers: headers(session.accessToken) })).statusCode).toBe(401);
    const fresh = await app.inject({ method: 'POST', url: '/auth/login', payload: { login: 'nuevo', password: nextPassword } });
    expect(fresh.json().user.mustChangePassword).toBe(false);
    expect((await app.inject({ url: '/juntas/1/usuarios', headers: headers(fresh.json().accessToken) })).statusCode).toBe(200);
  });
  it('V6: recuperación uniforme; token de un uso, hash y revocación de sesiones', async () => {
    const session = await login();
    const known = await app.inject({ method: 'POST', url: '/auth/forgot-password', payload: { email: 'admin@example.test' } });
    const unknown = await app.inject({ method: 'POST', url: '/auth/forgot-password', payload: { email: 'nadie@example.test' } });
    expect(known.statusCode).toBe(202);
    expect(known.body).toBe(unknown.body);
    const ticket = mails[0]!;
    expect((await db.query<{ token_hash: string }>('SELECT token_hash FROM auth_recuperaciones')).rows[0]!.token_hash).toBe(tokenHash(ticket.token));
    const payload = { token: ticket.token, newPassword: nextPassword };
    expect((await app.inject({ method: 'POST', url: '/auth/reset-password', payload })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/auth/reset-password', payload })).statusCode).toBe(400);
    expect((await app.inject({ url: '/auth/me', headers: headers(session.accessToken) })).statusCode).toBe(401);
  });
  it('V6: un nuevo enlace invalida el anterior y el vencimiento es inclusivo', async () => {
    await service.forgotPassword('admin@example.test');
    const first = mails[0]!;
    await service.forgotPassword('admin@example.test');
    await expect(service.resetPassword(first.token, nextPassword)).rejects.toMatchObject({ statusCode: 400 });
    now = new Date(now.getTime() + 900_000);
    await expect(service.resetPassword(mails[1]!.token, nextPassword)).rejects.toMatchObject({ statusCode: 400 });
  });
  it('V6: fallo de correo invalida el token y conserva la respuesta genérica', async () => {
    mailFails = true;
    const result = await app.inject({ method: 'POST', url: '/auth/forgot-password', payload: { email: 'admin@example.test' } });
    expect(result.statusCode).toBe(202);
    expect((await db.query<{ usado_en: Date | null }>('SELECT usado_en FROM auth_recuperaciones')).rows[0]!.usado_en).not.toBeNull();
  });
  it('V6: cambiar credenciales fuera de la API invalida enlaces de recuperación previos', async () => {
    await service.forgotPassword('admin@example.test');
    await db.query('UPDATE usuarios SET contrasena_hash=$1 WHERE usuario_id=2', [await hashPassword(nextPassword)]);
    await expect(service.resetPassword(mails[0]!.token, 'Otra.segura.2026!!!')).rejects.toMatchObject({ statusCode: 400 });
  });
  it('V6: cambio de contraseña exige la actual y no permite repetirla', async () => {
    const session = await login();
    expect((await app.inject({ method: 'POST', url: '/auth/change-password', headers: headers(session.accessToken), payload: { currentPassword: 'incorrecta', newPassword: nextPassword } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/auth/change-password', headers: headers(session.accessToken), payload: { currentPassword: password, newPassword: password } })).statusCode).toBe(400);
  });
  it('V7: el fallo de bitácora revierte toda la creación de usuario', async () => {
    const admin = await login();
    await db.exec(`CREATE FUNCTION test_reject_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit offline'; END $$;
      CREATE TRIGGER test_audit BEFORE INSERT ON bitacora FOR EACH ROW EXECUTE FUNCTION test_reject_audit();`);
    try {
      const result = await app.inject({ method: 'POST', url: '/juntas/1/usuarios', headers: headers(admin.accessToken), payload: { dni: '0801199900091', username: 'rollback', email: 'rollback@example.test', firstName: 'Rollback', lastName: 'Usuario', password, roleIds: [2] } });
      expect(result.statusCode).toBe(500);
      expect((await db.query("SELECT 1 FROM usuarios WHERE usuario='rollback'")).rows).toHaveLength(0);
    } finally { await db.exec('DROP TRIGGER test_audit ON bitacora; DROP FUNCTION test_reject_audit();'); }
  });
  it('V9: refresh exige Origin permitido y no admite origen externo', async () => {
    const session = await login();
    expect((await app.inject({ method: 'POST', url: '/auth/refresh', headers: { cookie: session.cookie } })).statusCode).toBe(403);
    expect((await refresh(session.cookie, 'https://evil.example')).statusCode).toBe(403);
    expect((await refresh(session.cookie)).statusCode).toBe(200);
  });
  it('V9: login limita intentos con error estándar', async () => {
    const limited = await buildApp(testConfig(), { security: { service, secureCookie: false, sameSite: 'lax', allowedOrigins: [origin], rateLimitMax: 1 } });
    try {
      const req = { method: 'POST' as const, url: '/auth/login', payload: { login: 'admin', password: 'incorrecta' } };
      expect((await limited.inject(req)).statusCode).toBe(401);
      const blocked = await limited.inject(req);
      expect(blocked.statusCode).toBe(429);
      expect(blocked.json().error.code).toBe('TOO_MANY_REQUESTS');
    } finally { await limited.close(); }
  });
  it('V10,V25: snapshot DBA reproduce las tablas vigentes, triggers y FK que rechazan cruces',async()=>{
    expect((await inspectSecuritySchema(new EmbeddedPool())).ready).toBe(true);
    const count=await db.query<{n:number}>("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'");
    const expectedTables = (await referenceInventory()).tables;
    expect(expectedTables.length).toBeGreaterThan(0);
    expect(count.rows[0]!.n).toBe(expectedTables.length);
    expect((await db.query<{ name: string }>("SELECT table_name AS name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY table_name")).rows.map(row => row.name)).toEqual(expectedTables);
    expect((await db.query("SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='usuarios_fotos'")).rows).toHaveLength(1);
    expect((await db.query("SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='pagos' AND column_name='clave_idempotencia' AND udt_name='uuid'")).rows).toHaveLength(1);
    await expect(db.query('INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES(2,2,4)')).rejects.toMatchObject({code:'23503'});
    await expect(db.query('INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES(2,1,4)')).rejects.toMatchObject({code:'23503'});
    await expect(db.query("INSERT INTO usuarios(usuario,correo,junta_id,primer_nombre,primer_apellido,contrasena_hash,dni) VALUES(' ADMIN ','new@example.test',1,'Dup','Usuario',$1,'0801199900092')",[hash])).rejects.toMatchObject({code:'23505'});
  });

  it('V2,V10: el trigger invalida sesiones ante cambios externos de contraseña', async () => {
    const session = await login();
    await db.query('CALL sp_usuario_cambiar_password(2,$1)', [await hashPassword(nextPassword)]);
    expect((await app.inject({ url: '/auth/me', headers: headers(session.accessToken) })).statusCode).toBe(401);
  });
  it('contrato OpenAPI publica seguridad y rutas del módulo', async () => {
    const spec = (await app.inject('/docs/json')).json();
    expect(spec.components.securitySchemes.bearerAuth.scheme).toBe('bearer');
    expect(spec.paths['/auth/login']).toBeDefined();
    expect(spec.paths['/juntas/{juntaId}/usuarios']).toBeDefined();
  });
  it('V11: todas las FK TypeScript coinciden con el catálogo canónico', async () => {
    const catalog = JSON.parse(await readFile(new URL('../src/db/generated-development/catalog-constraints.json', import.meta.url), 'utf8'));
    for (const table of Object.values(generatedSchema)) {
      if (!is(table,PgTable)) continue;
      const metadata = getTableConfig(table);
      for (const key of metadata.foreignKeys) {
        const reference = key.reference();
        const canonical = catalog.foreignKeys.find((fk: { name: string; table_name: string }) => fk.name === key.getName() && fk.table_name === metadata.name);
        expect(canonical, key.getName()).toBeDefined();
        expect(reference.columns.map((column) => column.name)).toEqual(canonical.columns_from);
        expect(reference.foreignColumns.map((column) => column.name)).toEqual(canonical.columns_to);
      }
    }
  });
  it('V5: solo superadmin edita datos de cuentas y no desactiva su propio acceso',async()=>{
    const admin=await login();const root=await login('root');const other=await login('lector');
    expect((await app.inject({method:'PATCH',url:'/usuarios/3',headers:headers(admin.accessToken),payload:{firstName:'Cambio'}})).statusCode).toBe(403);
    expect((await app.inject({method:'PATCH',url:'/usuarios/1',headers:headers(root.accessToken),payload:{active:false}})).statusCode).toBe(409);
    expect((await app.inject({method:'PATCH',url:'/usuarios/3',headers:headers(root.accessToken),payload:{firstName:'Corregido'}})).statusCode).toBe(200);
    expect((await app.inject({url:'/auth/me',headers:headers(other.accessToken)})).statusCode).toBe(401);
  });

  it('V5,V24: perfil usa nombres separados y no existe catálogo mutable de permisos',async()=>{
    const admin=await login();
    expect((await app.inject({method:'PATCH',url:'/auth/me',headers:headers(admin.accessToken),payload:{firstName:'Mi',lastName:'Nombre'}})).statusCode).toBe(200);
    expect((await app.inject({url:'/auth/me',headers:headers(admin.accessToken)})).json().user.name).toBe('Mi Nombre');
    const root=await login('root');
    expect((await app.inject({method:'POST',url:'/permisos',headers:headers(root.accessToken),payload:{code:'test'}})).statusCode).toBe(404);
  });

  it('V5,V24: edición de cuenta por admin solo en su junta y sin traslado ni superadmin',async()=>{
    const admin=await login();
    const request=(junta:number,id:number,payload:unknown)=>app.inject({method:'PATCH',url:`/juntas/${junta}/usuarios/${id}`,headers:headers(admin.accessToken),payload:payload as Record<string,unknown>});
    expect((await request(1,3,{firstName:'Editado'})).statusCode).toBe(200);
    expect((await request(1,3,{dni:'invalido'})).statusCode).toBe(400);
    expect((await request(1,3,{dni:'0801199900002'})).statusCode).toBe(409);
    const corrected=await request(1,3,{dni:'0802199900093'});
    expect(corrected.statusCode,corrected.body).toBe(200);
    expect(corrected.json().dni).toBe('0802-••••-•••••');
    expect(corrected.body).not.toContain('0802199900093');
    expect((await request(1,4,{firstName:'Ajeno'})).statusCode).toBe(404);
    expect((await request(2,4,{firstName:'Ajeno'})).statusCode).toBe(403);
    expect((await request(1,3,{juntaId:2})).statusCode).toBe(400);
    expect((await request(1,3,{superadmin:true})).statusCode).toBe(400);
  });
  it('V2,V23: trigger de asignación y retiro de superadmin invalida sesiones externas',async()=>{
    const session=await login('lector');
    await db.exec('INSERT INTO usuarios_roles(usuario_id,junta_id,rol_id) VALUES(3,1,1)');
    expect((await app.inject({url:'/auth/me',headers:headers(session.accessToken)})).statusCode).toBe(401);
    const elevated=await login('lector');
    expect((await app.inject({url:'/auth/me',headers:headers(elevated.accessToken)})).json().user.superadmin).toBe(true);
    await db.exec('DELETE FROM usuarios_roles WHERE usuario_id=3 AND rol_id=1');
    expect((await app.inject({url:'/auth/me',headers:headers(elevated.accessToken)})).statusCode).toBe(401);
  });
  it('V11,V25: bytea, vistas y exclusión de tarifas se reconstruyen',async()=>{
    expect(generatedSchema.juntas.logo.getSQLType()).toBe('bytea');
    const views=await db.query<{n:number}>("SELECT count(*)::int AS n FROM information_schema.views WHERE table_schema='public'");
    const expectedViews = (await referenceInventory()).views;
    expect(expectedViews.length).toBeGreaterThan(0);
    expect(views.rows[0]!.n).toBe(expectedViews.length);
    expect((await db.query<{ name: string }>("SELECT table_name AS name FROM information_schema.views WHERE table_schema='public' ORDER BY table_name")).rows.map(row => row.name)).toEqual(expectedViews);
    expect((await db.query<{today:string}>('SELECT fn_hoy()::text AS today')).rows[0]!.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const exclusion=await db.query("SELECT 1 FROM pg_constraint WHERE conname='ex_tarifas_sin_traslape' AND contype='x'");
    expect(exclusion.rows).toHaveLength(1);
  });

});
