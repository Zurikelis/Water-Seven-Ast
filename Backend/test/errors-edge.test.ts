import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';
import type { AppConfig } from '../src/app.js';
import { buildTestApp } from './helpers.js';

let app: FastifyInstance;

function withStatus(statusCode: number, code?: string) {
  return Object.assign(new Error('interno'), { statusCode, code });
}

async function appWithThrowers(overrides: Partial<AppConfig> = {}) {
  app = await buildTestApp(overrides, (instance) => {
    instance.get('/s401', async () => {
      throw withStatus(401);
    });
    instance.get('/s404', async () => {
      throw withStatus(404);
    });
    instance.get('/s429', async () => {
      throw withStatus(429);
    });
    instance.get('/proto', async () => {
      throw Object.assign(new Error('x'), { code: 'constructor' });
    });
    instance.get('/boom', async () => {
      throw new Error('secreto');
    });
  });
  return app;
}

afterEach(async () => {
  await app?.close();
});

describe('errores: casos límite', () => {
  it('URL mal codificada → 400 BAD_REQUEST con formato estándar', async () => {
    await appWithThrowers();
    const res = await app.inject({ method: 'GET', url: '/%c0' });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: { code: 'BAD_REQUEST', message: 'Petición mal formada' } });
  });

  it('errores 4xx de librerías conservan su código', async () => {
    await appWithThrowers();
    const r401 = await app.inject({ method: 'GET', url: '/s401' });
    expect(r401.statusCode).toBe(401);
    expect(r401.json().error.code).toBe('UNAUTHORIZED');
    const r404 = await app.inject({ method: 'GET', url: '/s404' });
    expect(r404.statusCode).toBe(404);
    expect(r404.json().error.code).toBe('NOT_FOUND');
    const r429 = await app.inject({ method: 'GET', url: '/s429' });
    expect(r429.statusCode).toBe(429);
    expect(r429.json().error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('un error con code heredado del prototipo no rompe el formato', async () => {
    await appWithThrowers();
    const res = await app.inject({ method: 'GET', url: '/proto' });
    expect(res.statusCode).toBe(500);
    expect(res.json().error.code).toBe('INTERNAL_ERROR');
  });

  it('los detalles internos no se exponen salvo EXPOSE_ERRORS=true', async () => {
    expect(loadConfig({}).exposeErrors).toBe(false);
    expect(loadConfig({ NODE_ENV: 'development' }).exposeErrors).toBe(false);
    expect(loadConfig({ EXPOSE_ERRORS: 'true' }).exposeErrors).toBe(true);
    expect(() => loadConfig({ EXPOSE_ERRORS: 'quizas' })).toThrow(/EXPOSE_ERRORS/);

    await appWithThrowers({ nodeEnv: 'development', exposeErrors: false });
    const res = await app.inject({ method: 'GET', url: '/boom' });
    expect(res.json()).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Ocurrió un error interno' } });
  });
});
