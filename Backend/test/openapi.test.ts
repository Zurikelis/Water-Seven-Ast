import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildTestApp } from './helpers.js';

let app: FastifyInstance;

afterEach(async () => {
  await app?.close();
});

describe('OpenAPI', () => {
  it('publica la especificación en /docs/json', async () => {
    app = await buildTestApp();
    const res = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(res.statusCode).toBe(200);
    const spec = res.json();
    expect(spec.openapi.startsWith('3.')).toBe(true);
    expect(spec.info.title).toBe('API Junta de Agua');
    expect(spec.paths['/health'].get.summary).toBe('Estado del servidor');
    expect(spec.paths['/health'].get.tags).toEqual(['Sistema']);
  });

  it('las rutas de /docs no aparecen en la especificación', async () => {
    app = await buildTestApp();
    const spec = (await app.inject({ method: 'GET', url: '/docs/json' })).json();
    expect(Object.keys(spec.paths).filter((path) => path.startsWith('/docs'))).toEqual([]);
  });

  it('sirve la interfaz HTML en /docs', async () => {
    app = await buildTestApp();
    let res = await app.inject({ method: 'GET', url: '/docs' });
    if (res.statusCode === 302) {
      res = await app.inject({ method: 'GET', url: String(res.headers.location) });
    }
    expect(res.statusCode).toBe(200);
    expect(String(res.headers['content-type'])).toContain('text/html');
  });
});
