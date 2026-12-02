import type { PGlite } from '@electric-sql/pglite';
import type { QueryResultRow } from 'pg';
import { LocalSecurityPool } from '../scripts/local-security-db.js';

// OID de bigint (int8) y numeric en PostgreSQL.
const INT8 = 20;
const NUMERIC = 1700;

/**
 * PGlite entrega bigint y numeric como número, pero `pg` (Neon, Render) los entrega como texto: así quedó oculto el
 * 500 del libro de movimientos (B56). Este pool emula a `pg` para esos dos tipos y deja el resto igual.
 */
export class PgTextTypesPool extends LocalSecurityPool {
  override async query<T extends QueryResultRow>(text: string, values?: unknown[]) {
    const db = this.database as unknown as PGlite;
    const result = await db.query<T>(text, values, { parsers: { [INT8]: (v: string) => v, [NUMERIC]: (v: string) => v } });
    return { rows: result.rows };
  }
}

export type TiposPg = 'texto' | 'numero';

/** Tipos con los que responde la base embebida: 'texto' (como `pg`, por defecto) o 'numero' (PGlite nativo). */
export function tiposPgPorDefecto(): TiposPg {
  return process.env.TEST_PG_TYPES === 'numero' ? 'numero' : 'texto';
}

/** Pool de pruebas sobre PGlite. Toda la suite usa los tipos de `pg` salvo `TEST_PG_TYPES=numero` (solo diagnóstico). */
export function poolDePruebas(db: ConstructorParameters<typeof LocalSecurityPool>[0], tipos: TiposPg = tiposPgPorDefecto()) {
  return tipos === 'texto' ? new PgTextTypesPool(db) : new LocalSecurityPool(db);
}
