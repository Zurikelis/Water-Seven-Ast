import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';
import { buildTestApp } from './helpers.js';

const FRONTEND = 'http://localhost:5173';
let app: FastifyInstance;

afterEach(async () => {
  await app?.close();
});

describe('URL mal formada y CORS', () => {
  it('incluye las cabeceras CORS para un origen permitido', async () => {
    app = await buildTestApp();
    const res = await app.inject({ method: 'GET', url: '/%c0', headers: { origin: FRONTEND } });
    expect(res.statusCode).toBe(400);
    expect(res.headers['access-control-allow-origin']).toBe(FRONTEND);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('no incluye cabeceras CORS para un origen desconocido', async () => {
    app = await buildTestApp();
    const res = await app.inject({
      method: 'GET',
      url: '/%c0',
      headers: { origin: 'http://malicioso.com' },
    });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('404', () => {
  it('no repite el query string', async () => {
    app = await buildTestApp();
    const res = await app.inject({ method: 'GET', url: '/nada?token=abc' });
    expect(res.json().error.message).toBe('Ruta no encontrada: GET /nada');
    expect(res.body).not.toContain('abc');
  });
});

describe('CORS_ORIGINS', () => {
  it.each(['http://localhost:5173/', 'http://a.com/ruta', 'localhost:5173', 'javascript:alert(1)'])(
    'rechaza %s',
    (origin) => {
      expect(() => loadConfig({ CORS_ORIGINS: origin })).toThrow(/CORS_ORIGINS/);
    },
  );

  it('acepta http y https sin barra final', () => {
    expect(loadConfig({ CORS_ORIGINS: 'https://junta.com,http://localhost:5173' }).corsOrigins).toEqual([
      'https://junta.com',
      'http://localhost:5173',
    ]);
  });
});

describe('variables vacías', () => {
  it('usan el valor por defecto', () => {
    const config = loadConfig({
      NODE_ENV: '',
      HOST: '',
      PORT: '',
      CORS_ORIGINS: '',
      BODY_LIMIT: '',
      EXPOSE_ERRORS: '',
    });
    expect(config).toEqual(loadConfig({}));
  });
});

describe('OpenAPI', () => {
  it('documenta el formato de error como componente compartido', async () => {
    app = await buildTestApp();
    const spec = (await app.inject({ method: 'GET', url: '/docs/json' })).json();
    expect(spec.components.schemas.ErrorResponse).toBeDefined();
    const ref = spec.paths['/health'].get.responses['500'].content['application/json'].schema.$ref;
    expect(ref).toBe('#/components/schemas/ErrorResponse');
  });
});
