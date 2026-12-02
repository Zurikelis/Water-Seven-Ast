import { readFile } from 'node:fs/promises';
import { is } from 'drizzle-orm';
import { getTableConfig, getViewConfig, PgTable, PgView } from 'drizzle-orm/pg-core';
import * as schema from '../src/db/generated-development/schema.js';

/** Inventario esperado desde los archivos DBA; nunca desde la base reconstruida bajo prueba. */
export async function referenceInventory() {
  const behavior = await readFile(new URL('../database/reference/development-behavior.sql', import.meta.url), 'utf8');
  return {
    tables: Object.values(schema).filter(value => is(value, PgTable)).map(table => getTableConfig(table).name).sort(),
    views: Object.values(schema).filter(value => is(value, PgView)).map(view => getViewConfig(view).name).sort(),
    routines: [...behavior.matchAll(/^CREATE OR REPLACE (?:FUNCTION|PROCEDURE) public\.(\w+)\(/gm)].map(match => match[1]!).sort(),
    triggers: [...behavior.matchAll(/^CREATE (?:CONSTRAINT )?TRIGGER (\w+) /gm)].map(match => match[1]!).sort(),
  };
}
