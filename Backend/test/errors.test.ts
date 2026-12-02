import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import type { AppConfig } from '../src/app.js';
import { AppError } from '../src/errors/app-error.js';
import { buildTestApp } from './helpers.js';

let app: FastifyInstance;

async function appWithTestRoutes(overrides: Partial<AppConfig> = {}) {
  app = await buildTestApp(overrides, (instance) => {
    instance.get('/boom-app', async () => {
      throw new AppError('CONFLICT', 'Ya existe');
    });
    instance.get('/boom', async () => {
      throw new Error('secreto');
    });
    instance.post('/echo', async (request) => request.body);
  });
  return app;
}

afterEach(async () => {
  await app?.close();
});

describe('errores estándar', () => {
  it('ruta inexistente → 404 NOT_FOUND', async () => {
    await appWithTestRoutes();
    const res = await app.inject({ method: 'GET', url: '/no-existe' });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Ruta no encontrada: GET /no-existe' },
    });
  });

  it('AppError → su código y estado', async () => {
    await appWithTestRoutes();
    const res = await app.inject({ method: 'GET', url: '/boom-app' });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: { code: 'CONFLICT', message: 'Ya existe' } });
  });

  it('error inesperado sin EXPOSE_ERRORS no filtra detalles', async () => {
    await appWithTestRoutes({ nodeEnv: 'production' });
    const res = await app.inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Ocurrió un error interno' },
    });
    expect(res.body).not.toContain('secreto');
  });

  it('error inesperado con EXPOSE_ERRORS incluye el mensaje en details', async () => {
    await appWithTestRoutes({ exposeErrors: true });
    const res = await app.inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.json().error.details.message).toBe('secreto');
  });

  it('JSON mal formado → 400 BAD_REQUEST', async () => {
    await appWithTestRoutes();
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{"a":',
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('BAD_REQUEST');
  });

  it('Content-Type no soportado → 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    await appWithTestRoutes();
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'text/plain' },
      payload: 'hola',
    });
    expect(res.statusCode).toBe(415);
    expect(res.json().error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('cuerpo demasiado grande → 413 PAYLOAD_TOO_LARGE', async () => {
    await appWithTestRoutes({ bodyLimit: 10 });
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ texto: 'x'.repeat(90) }),
    });
    expect(res.statusCode).toBe(413);
    expect(res.json().error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
