import { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { localTestServer } from './integration-database.js';
import { startFixture } from './helpers-integration.js';

it('destino de pruebas restringido al servidor local autorizado; rechaza opciones y URLs ajenas sin conectarse', () => {
  for (const url of ['', 'postgres://postgres@localhost:55432/postgres',
    'postgres://postgres:synthetic@example.invalid:55432/postgres',
    'postgres://postgres:synthetic@localhost:5432/postgres',
    'postgres://postgres:synthetic@localhost:55432/otra',
    'postgres://postgres:synthetic@localhost:55432/postgres?host=example.invalid',
    'postgres://other:synthetic@localhost:55432/postgres']) {
    expect(() => localTestServer(url)).toThrow('TEST_DATABASE_URL debe apuntar exclusivamente');
  }
});

describe.skipIf(!process.env.TEST_DATABASE_URL)('ciclo de vida de bases PostgreSQL desechables', () => {
  it('fixtures con bases distintas conservan aislamiento y close elimina solo sus bases', async () => {
    const admin = new Pool({ ...localTestServer(process.env.TEST_DATABASE_URL!), database: 'postgres' });
    const first = await startFixture();
    let second: Awaited<ReturnType<typeof startFixture>> | undefined;
    let names: string[] = [];
    try {
      second = await startFixture();
      const name = async (fixture: typeof first) => (await fixture.db.query<{ name: string }>('SELECT current_database() AS name')).rows[0]!.name;
      names = [await name(first), await name(second)];
      expect(names[0]).not.toBe(names[1]);
      expect(names.every(value => /^water7_test_[a-f0-9]{32}$/.test(value))).toBe(true);
      await first.reset(); await second.reset();
      await first.db.query('INSERT INTO sectores(junta_id,nombre) VALUES($1,$2)', [1, 'Solo primera']);
      expect((await second.db.query('SELECT 1 FROM sectores')).rows).toEqual([]);
      const tables = (await second.db.query<{ n: number }>("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")).rows[0]!.n;
      expect(tables).toBe(34);
    } finally {
      try { await first.close(); await second?.close(); }
      finally {
        try { expect((await admin.query('SELECT datname FROM pg_database WHERE datname=ANY($1::text[])', [names])).rows).toEqual([]); }
        finally { await admin.end(); }
      }
    }
  });

  it('fallo del setup también cierra las conexiones y elimina la base propia', async () => {
    let name: string | undefined;
    await expect(startFixture(async (_app, service) => {
      name = (await service.repository.pool.query<{ name: string }>('SELECT current_database() AS name')).rows[0]!.name;
      throw new Error('setup de prueba fallido');
    })).rejects.toThrow('setup de prueba fallido');
    expect(name).toMatch(/^water7_test_[a-f0-9]{32}$/);
    const admin = new Pool({ ...localTestServer(process.env.TEST_DATABASE_URL!), database: 'postgres' });
    try { expect((await admin.query('SELECT datname FROM pg_database WHERE datname=$1', [name])).rows).toEqual([]); }
    finally { await admin.end(); }
  });
});
