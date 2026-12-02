import { describe, expect, inject, it } from 'vitest';
import { createIntegrationDatabase } from './integration-database.js';
import { referenceInventory } from './reference-inventory.js';

declare module 'vitest' {
  export interface ProvidedContext { pgliteTemplatePath?: string }
}

describe.skipIf(Boolean(process.env.TEST_DATABASE_URL))('plantilla PGlite aislada por ejecución', () => {
  it('recibe una plantilla del esquema DBA para todos los workers', () => {
    expect(inject('pgliteTemplatePath')).toBeTypeOf('string');
  });
  it('cada instancia conserva su esquema y datos independientes', async () => {
    const first = await createIntegrationDatabase();
    let second: Awaited<ReturnType<typeof createIntegrationDatabase>> | undefined;
    try {
      second = await createIntegrationDatabase();
      await first.db.exec('CREATE TABLE fixture_marker(id integer);');
      await first.db.query('INSERT INTO juntas(nombre) VALUES($1)', ['Solo primera']);
      expect((await second.db.query<{ marker: string | null }>("SELECT to_regclass('public.fixture_marker')::text AS marker")).rows).toEqual([{ marker: null }]);
      expect((await second.db.query('SELECT 1 FROM juntas')).rows).toEqual([]);
      const expected = await referenceInventory();
      const expectedTables = expected.tables;
      expect(expectedTables.length).toBeGreaterThan(0);
      expect((await second.db.query<{ n: number }>("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")).rows).toEqual([{ n: expectedTables.length }]);
      expect((await second.db.query<{ name: string }>("SELECT tablename AS name FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(row => row.name)).toEqual(expectedTables);
      expect(expected.routines.length).toBeGreaterThan(0);
      expect(expected.triggers.length).toBeGreaterThan(0);
      expect(expected.views.length).toBeGreaterThan(0);
      expect((await second.db.query<{ n: number }>("SELECT count(*)::int AS n FROM pg_proc WHERE pronamespace='public'::regnamespace AND prolang <> 13")).rows).toEqual([{ n: expected.routines.length }]);
      expect((await second.db.query<{ name: string }>("SELECT proname AS name FROM pg_proc WHERE pronamespace='public'::regnamespace AND prolang <> 13 ORDER BY proname")).rows.map(row => row.name)).toEqual(expected.routines);
      expect((await second.db.query<{ n: number }>("SELECT count(*)::int AS n FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace)")).rows).toEqual([{ n: expected.triggers.length }]);
      expect((await second.db.query<{ name: string }>("SELECT tgname AS name FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace) ORDER BY tgname")).rows.map(row => row.name)).toEqual(expected.triggers);
      expect((await second.db.query<{ name: string }>("SELECT table_name AS name FROM information_schema.views WHERE table_schema='public' ORDER BY table_name")).rows.map(row => row.name)).toEqual(expected.views);
    } finally { await first.db.close(); await second?.db.close(); }
  });
});
