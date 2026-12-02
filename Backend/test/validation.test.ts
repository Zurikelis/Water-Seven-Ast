import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { buildTestApp } from './helpers.js';

let app: FastifyInstance;

async function appWithItems() {
  app = await buildTestApp({}, (instance) => {
    const typed = instance.withTypeProvider<ZodTypeProvider>();
    typed.post(
      '/items',
      {
        schema: {
          body: z.object({
            nombre: z.string().min(1),
            cantidad: z.number().int().positive(),
          }),
          response: { 200: z.object({ nombre: z.string() }) },
        },
      },
      async (request) => ({ nombre: request.body.nombre, extra: 'x' }),
    );
    typed.get(
      '/items',
      { schema: { querystring: z.object({ page: z.coerce.number() }) } },
      async (request) => ({ page: request.query.page }),
    );
  });
  return app;
}

afterEach(async () => {
  await app?.close();
});

describe('validación con Zod', () => {
  it('cuerpo inválido → 400 VALIDATION_ERROR con la ruta de cada campo', async () => {
    await appWithItems();
    const res = await app.inject({
      method: 'POST',
      url: '/items',
      payload: { nombre: '', cantidad: -1 },
    });
    expect(res.statusCode).toBe(400);
    const { error } = res.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.message).toBe('Datos de entrada inválidos');
    const paths = error.details.map((d: { path: string }) => d.path);
    expect(paths).toContain('body.nombre');
    expect(paths).toContain('body.cantidad');
    for (const detail of error.details) expect(typeof detail.message).toBe('string');
  });

  it('cuerpo válido → 200 y la respuesta omite campos fuera del esquema', async () => {
    await appWithItems();
    const res = await app.inject({
      method: 'POST',
      url: '/items',
      payload: { nombre: 'Tubo', cantidad: 2 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ nombre: 'Tubo' });
  });

  it('querystring inválido → 400 con path querystring.page', async () => {
    await appWithItems();
    const res = await app.inject({ method: 'GET', url: '/items?page=abc' });
    expect(res.statusCode).toBe(400);
    const { error } = res.json();
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.details.map((d: { path: string }) => d.path)).toContain('querystring.page');
  });
});
