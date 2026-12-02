import type { FastifyInstance } from 'fastify';
import { buildApp, type AppConfig } from '../src/app.js';

export function testConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    nodeEnv: 'test',
    host: '0.0.0.0',
    port: 3000,
    corsOrigins: ['http://localhost:5173'],
    bodyLimit: 1048576,
    exposeErrors: false,
    ...overrides,
  };
}

/**
 * Vacía usuarios, juntas y roles (y en cascada sus dependientes) entre pruebas.
 * El historial de conciliaciones (027) tiene triggers BEFORE TRUNCATE que lo impiden
 * incluso vacío; `SET LOCAL session_replication_role = replica` los omite solo dentro
 * de esta transacción y se revierte al terminar, así las pruebas siguen viendo la
 * inmutabilidad activa. Solo para bases desechables de prueba.
 */
export async function reiniciarDatosDePrueba(db: { exec(sql: string): Promise<unknown> }): Promise<void> {
  await db.exec(`BEGIN;
    SET LOCAL session_replication_role = replica;
    TRUNCATE public.usuarios, public.juntas, public.roles RESTART IDENTITY CASCADE;
    COMMIT;`);
}

export async function buildTestApp(
  overrides: Partial<AppConfig> = {},
  setup?: (app: FastifyInstance) => void | Promise<void>,
): Promise<FastifyInstance> {
  const app = await buildApp(testConfig(overrides));
  if (setup) await setup(app);
  await app.ready();
  return app;
}
