import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { Pool, type PoolClient } from 'pg';
import { z } from 'zod';
import { inject } from 'vitest';
import { initializeDevelopmentFixture, type DevelopmentDatabase } from '../scripts/development-fixture.js';
import { poolDePruebas, tiposPgPorDefecto, type TiposPg } from './pg-tipos.js';
import type { SqlPool } from '../src/security/repository.js';

export interface IntegrationDatabase extends DevelopmentDatabase { close(): Promise<void> }
export type DatabaseFixture = { db: IntegrationDatabase; pool: SqlPool; mode: 'pglite' | 'postgres' };

export function localTestServer(value: string) {
  const parsed = z.url().safeParse(value);
  if (parsed.success) {
    const url = new URL(parsed.data);
    if (['postgres:', 'postgresql:'].includes(url.protocol) && ['localhost', '127.0.0.1'].includes(url.hostname) &&
      url.port === '55432' && url.username === 'postgres' && url.password && url.pathname === '/postgres' && !url.search && !url.hash) {
      return { host: '127.0.0.1', port: 55432, user: 'postgres', password: decodeURIComponent(url.password), ssl: false as const };
    }
  }
  throw new Error('TEST_DATABASE_URL debe apuntar exclusivamente al servidor de pruebas localhost:55432/postgres, sin opciones adicionales');
}

export type IntegrationOptions = { tiposPg?: TiposPg };

export async function createIntegrationDatabase(options: IntegrationOptions = {}): Promise<DatabaseFixture> {
  const configured = process.env.TEST_DATABASE_URL;
  // Por defecto la base embebida entrega bigint y numeric como texto, igual que `pg` (B56); ver pg-tipos.ts.
  const tiposPg = options.tiposPg ?? tiposPgPorDefecto();
  if (configured === undefined) {
    const templatePath = inject('pgliteTemplatePath');
    const template = templatePath ? new Blob([await readFile(templatePath)]) : undefined;
    const db = new PGlite({ extensions: { btree_gist }, ...(template ? { loadDataDir: template } : {}) });
    try {
      if (template) await db.waitReady;
      else await initializeDevelopmentFixture(db);
      return { db, pool: poolDePruebas(db, tiposPg), mode: 'pglite' };
    } catch (error) { await db.close(); throw error; }
  }
  const config = localTestServer(configured);
  const admin = new Pool({ ...config, database: 'postgres', max: 1, connectionTimeoutMillis: 10_000 });
  const name = `water7_test_${randomUUID().replaceAll('-', '')}`;
  // Identificador generado internamente: CREATE/DROP DATABASE no admite parámetros.
  if (!/^water7_test_[a-f0-9]{32}$/.test(name)) throw new Error('Identificador temporal inválido');
  let created = false;
  let pool: Pool | undefined;
  let maintenance: PoolClient | undefined;
  let closed: Promise<void> | undefined;
  const close = () => closed ??= (async () => {
    try {
      maintenance?.release();
      await pool?.end();
      if (created) await admin.query(`DROP DATABASE "${name}"`);
    } finally { await admin.end(); }
  })();
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    pool = new Pool({ ...config, database: name, max: 16, connectionTimeoutMillis: 10_000 });
    maintenance = await pool.connect();
    const connection = maintenance;
    const db: IntegrationDatabase = {
      query: (text, values) => connection.query(text, values),
      exec: async (text) => { await connection.query(text); },
      close,
    };
    await initializeDevelopmentFixture(db);
    return { db, pool, mode: 'postgres' };
  } catch (error) { await close(); throw error; }
}
