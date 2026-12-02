import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import type { SecurityService } from '../src/security/service.js';
import { password, startFixture, type Fixture } from './helpers-integration.js';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join, resolve, relative } from 'node:path';
import inject from 'light-my-request';
let f: Fixture;
let service: SecurityService;
const apps: FastifyInstance[] = [];
const temporary: string[] = [];
beforeAll(async () => { f = await startFixture((_app, s) => { service = s; }); },60000);
beforeEach(async () => { await f.reset(); });
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
  for (const directory of temporary.splice(0)) {
    if (!resolve(directory).startsWith(resolve('test') + '\\') && !resolve(directory).startsWith(resolve('test') + '/')) throw new Error('Directorio de prueba fuera de alcance');
    await rm(directory,{ recursive: true, force: true });
  }
});
afterAll(async () => { await f?.close(); });
async function deployed(env: NodeJS.ProcessEnv = {}) {
  const config = loadConfig({ NODE_ENV: 'test', CORS_ORIGINS: 'https://qa.juntadeagua.site', ...env });
  const app = await buildApp(config, { security: { service, secureCookie: false, sameSite: 'lax', allowedOrigins: config.corsOrigins, rateLimitMax: 1000 } });
  apps.push(app);
  await app.ready();
  return app;
}

it('D1: prefijo opcional en toda la API y documentación, health siempre raíz', async () => {
  const app = await deployed({ API_PREFIX: '/api' });
  expect((await app.inject('/health')).json()).toMatchObject({ status: 'ok', version: expect.any(String) });
  expect((await app.inject('/api/health')).statusCode).toBe(404);
  const access = await f.token();
  expect((await app.inject({ url: '/api/juntas', headers: { authorization: `Bearer ${access}` } })).statusCode).toBe(200);
  expect((await app.inject('/juntas')).statusCode).toBe(404);
  const spec = (await app.inject('/api/docs/json')).json();
  for (const path of ['/api/auth/login','/api/juntas','/api/permisos','/api/roles','/api/juntas/{juntaId}/calendario','/api/juntas/{juntaId}/cargos']) expect(spec.paths[path]).toBeDefined();
  expect(spec.paths['/auth/login']).toBeUndefined();
  expect((await app.inject('/docs/json')).statusCode).toBe(404);
  const missing = await app.inject('/api/ausente');
  expect(missing.statusCode).toBe(404);
  expect(missing.json().error.message).toContain('Ruta no encontrada:');
  for (const prefix of ['api','/api/','/','/a b']) expect(() => loadConfig({ API_PREFIX: prefix })).toThrow(/API_PREFIX/);
});

it('D2: emisión, rotación y borrado de cookie respetan /auth con y sin prefijo', async () => {
  for (const prefix of ['', '/api']) {
    const app = await deployed({ API_PREFIX: prefix });
    const login = await app.inject({ method: 'POST', url: `${prefix}/auth/login`, payload: { login: 'demo.admin_a', password } });
    expect(login.statusCode).toBe(200);
    expect(login.headers['set-cookie']).toContain(`Path=${prefix}/auth;`);
    const cookie = login.cookies.find(c => c.name === 'water7_refresh')!;
    const refresh = await app.inject({ method: 'POST', url: `${prefix}/auth/refresh`, headers: { origin: 'https://qa.juntadeagua.site', cookie: `${cookie.name}=${cookie.value}` } });
    expect(refresh.statusCode).toBe(200);
    expect(refresh.headers['set-cookie']).toContain(`Path=${prefix}/auth;`);
    const logout = await app.inject({ method: 'POST', url: `${prefix}/auth/logout`, headers: { origin: 'https://qa.juntadeagua.site', authorization: `Bearer ${refresh.json().accessToken}` } });
    expect(logout.statusCode).toBe(200);
    expect(logout.headers['set-cookie']).toContain(`Path=${prefix}/auth;`);
  }
});

async function frontend() {
  const directory = await mkdtemp(join(resolve('test'),'.spa-'));
  temporary.push(directory);
  const dist = join(directory,'dist');
  await mkdir(join(dist,'assets'),{ recursive: true });
  await writeFile(join(dist,'index.html'), '<!doctype html><title>Water 7 test</title>');
  await writeFile(join(dist,'assets','app.hash.js'), 'export const ready = true;');
  await writeFile(join(directory,'private.txt'), 'outside-dist');
  return relative(process.cwd(),dist);
}

it('D3: archivos y SPA con caché, nosniff y reserva de API, sin traversal', async () => {
  const app = await deployed({ API_PREFIX: '/api', FRONTEND_DIST: await frontend() });
  const asset = await app.inject('/assets/app.hash.js');
  expect(asset.statusCode).toBe(200);
  expect(asset.body).toContain('export const ready');
  expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(asset.headers['x-content-type-options']).toBe('nosniff');
  for (const url of ['/index.html','/juntas','/usuarios/42']) {
    const response = await app.inject({ url, headers: { accept: 'text/html' } });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('Water 7 test');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  }
  const head = await app.inject({ method: 'HEAD', url: '/juntas', headers: { accept: 'text/html' } });
  expect(head.statusCode).toBe(200);
  expect(head.body).toBe('');
  for (const url of ['/api/ausente','/docs/ausente']) {
    const missing = await app.inject({ url, headers: { accept: 'text/html' } });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.message).toContain('Ruta no encontrada:');
  }
  expect((await app.inject({ url: '/pantalla', headers: { accept: 'application/json' } })).statusCode).toBe(404);
  expect((await app.inject({ method: 'POST', url: '/pantalla' })).statusCode).toBe(404);
  for (const url of ['/../private.txt','/%2e%2e/private.txt','/assets/%2e%2e/%2e%2e/private.txt','/%252e%252e/private.txt']) {
    // El inyector normaliza URLs como un navegador; preservar el request-target HTTP real para este ataque.
    const response = await inject((request,reply) => {
      request.url = url;
      app.routing(request,reply);
    },{ url: '/', headers: { accept: 'text/html' } });
    expect([400,403,404],url).toContain(response.statusCode);
    expect(response.body).not.toContain('outside-dist');
  }
  const absent = await deployed({ API_PREFIX: '/api', FRONTEND_DIST: 'test/no-existe-dist' });
  expect((await absent.inject({ url: '/juntas', headers: { accept: 'text/html' } })).statusCode).toBe(404);
});

it('D5: X-Forwarded-For solo cambia la IP auditada con TRUST_PROXY=true', async () => {
  for (const trust of ['false','true']) {
    const app = await deployed({ API_PREFIX: '/api', TRUST_PROXY: trust });
    const login = await app.inject({ method: 'POST', url: '/api/auth/login', remoteAddress: '127.0.0.1', headers: { 'x-forwarded-for': '198.51.100.7' }, payload: { login: 'demo.admin_a', password } });
    expect(login.statusCode).toBe(200);
    const ip = (await f.db.query<{ ip: string }>("SELECT ip_origen::text AS ip FROM bitacora WHERE accion='LOGIN' ORDER BY bitacora_id DESC LIMIT 1")).rows[0]!.ip;
    expect(ip).toBe(trust === 'true' ? '198.51.100.7' : '127.0.0.1');
  }
  expect(() => loadConfig({ TRUST_PROXY: '1' })).toThrow(/TRUST_PROXY/);
});

it('D6: cookie con prefijo acepta el origen público configurado y rechaza otro sin consumir el refresh', async () => {
  const origin = 'https://qa.water-7.site';
  const app = await deployed({ API_PREFIX: '/api', CORS_ORIGINS: origin, AUTH_FRONTEND_URL: origin });
  const login = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin }, payload: { login: 'demo.admin_a', password } });
  expect(login.statusCode).toBe(200);
  expect(login.headers['access-control-allow-origin']).toBe(origin);
  const cookie = login.cookies[0]!;
  for (const other of ['https://ajeno.example.test', '']) {
    const rejected = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { ...(other ? { origin: other } : {}), cookie: `${cookie.name}=${cookie.value}` } });
    expect(rejected.statusCode).toBe(403);
    expect(rejected.json().error.code).toBe('FORBIDDEN');
  }
  const accepted = await app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { origin, cookie: `${cookie.name}=${cookie.value}` } });
  expect(accepted.statusCode).toBe(200);
  expect(accepted.headers['access-control-allow-origin']).toBe(origin);
  expect(accepted.headers['set-cookie']).toContain('Path=/api/auth;');
});

it('D8: buildApp integra salud, API, SPA y cookie prefijada sin servidor ni base externa', async () => {
  const app = await deployed({ API_PREFIX: '/api', FRONTEND_DIST: await frontend(), TRUST_PROXY: 'true' });
  expect((await app.inject('/health')).json()).toMatchObject({ status: 'ok', version: expect.any(String) });
  const login = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { login: 'demo.admin_a', password } });
  expect(login.statusCode).toBe(200);
  expect(login.cookies[0]!.path).toBe('/api/auth');
  const api = await app.inject({ url: '/api/juntas', headers: { authorization: `Bearer ${login.json().accessToken}` } });
  expect(api.statusCode).toBe(200);
  expect(api.json()).toEqual([expect.objectContaining({ id: 1 })]);
  const screen = await app.inject({ url: '/usuarios', headers: { accept: 'text/html' } });
  expect(screen.statusCode).toBe(200);
  expect(screen.body).toContain('Water 7 test');
  expect((await app.inject({ url: '/api', headers: { accept: 'text/html' } })).statusCode).toBe(404);
  expect((await app.inject({ url: '/apiculture', headers: { accept: 'text/html' } })).statusCode).toBe(200);
  expect((await app.inject({ url: '/pantalla', headers: { accept: 'text/html;q=0, application/json' } })).statusCode).toBe(404);
});
