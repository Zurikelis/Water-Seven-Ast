import { is, SQL } from 'drizzle-orm';
import { getTableConfig, getViewConfig, PgDialect, PgTable, PgView } from 'drizzle-orm/pg-core';
import { readFile } from 'node:fs/promises';
import * as schema from '../src/db/generated-development/schema.js';
import type { DevelopmentDatabase } from './development-fixture.js';

/** Drizzle pull conserva el SQL inicial; schema.ts contiene las definiciones vigentes de las vistas. */
export async function restoreDevelopmentViews(db: DevelopmentDatabase, ddl: string) {
  const dialect = new PgDialect();
  const views = Object.values(schema).filter(value => is(value, PgView)).map(view => getViewConfig(view));
  // El SQL inicial ya está ordenado por dependencias. Las definiciones vienen del esquema vigente.
  const order = [...ddl.matchAll(/^CREATE VIEW "public"\."([^"]+)"/gm)].map(match => match[1]!);
  const ordered = [...order, ...views.map(view => view.name).filter(name => !order.includes(name))];
  const sentencias = ordered.map(name => {
    const view = views.find(view => view.name === name);
    if (!view?.query) throw new Error(`Vista DBA sin definición vigente: ${name}`);
    const query = dialect.sqlToQuery(view.query);
    if (query.params.length) throw new Error(`Vista DBA parametrizada: ${name}`);
    return { name, sql: `CREATE VIEW public."${name.replaceAll('"', '""')}" AS ${query.sql}` };
  });
  // Las vistas que no están en el SQL inicial llegan en el orden alfabético de las exportaciones de schema.ts, que no
  // respeta dependencias (vw_conciliaciones usa vw_conciliaciones_vigencia). Se crean por rondas: una vista cuya
  // dependencia aún no existe (42P01) se reintenta en la siguiente; si una ronda no avanza, se lanza el error real.
  let pendientes = sentencias;
  while (pendientes.length) {
    const fallidas: typeof pendientes = [];
    let ultimoError: unknown;
    for (const vista of pendientes) {
      try { await db.exec(vista.sql); }
      catch (error) {
        if ((error as { code?: string }).code !== '42P01') throw error;
        fallidas.push(vista); ultimoError = error;
      }
    }
    if (fallidas.length === pendientes.length) throw ultimoError;
    pendientes = fallidas;
  }
}

/** Completa exclusivamente la base desechable desde la referencia introspectada, sin reescribirla. */
export async function restoreDevelopmentMetadata(db: DevelopmentDatabase, ddl: string) {
  const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;
  const dialect = new PgDialect();
  for (const table of Object.values(schema)) {
    if (!is(table, PgTable)) continue;
    const config = getTableConfig(table);
    const present = ddl.includes(`CREATE TABLE "${config.name}"`);
    const existing = present ? (await db.query<{ column_name: string;is_nullable:string;is_generated:string }>(
      "SELECT column_name,is_nullable,is_generated FROM information_schema.columns WHERE table_schema='public' AND table_name=$1", [config.name])).rows : [];
    const fields = config.columns.map(column => {
      let field = `${quote(column.name)} ${column.getSQLType()}`;
      if (column.generatedIdentity) field += ' GENERATED ALWAYS AS IDENTITY';
      else if (column.generated) {
        const expression = typeof column.generated.as === 'function' ? column.generated.as() : column.generated.as;
        if (!is(expression, SQL)) throw new Error(`Columna generada sin expresión SQL: ${config.name}.${column.name}`);
        field += ` GENERATED ALWAYS AS (${dialect.sqlToQuery(expression).sql}) STORED`;
      }
      else if (column.default !== undefined) {
        const value = is(column.default, SQL) ? dialect.sqlToQuery(column.default).sql
          : typeof column.default === 'string' ? `'${column.default.replaceAll("'", "''")}'` : String(column.default);
        field += ` DEFAULT ${value}`;
      }
      if (column.primary) field += ' PRIMARY KEY';
      if (column.notNull) field += ' NOT NULL';
      return field;
    });
    if (present) {
      for (const [index, column] of config.columns.entries()) {
        if (!existing.some(item => item.column_name === column.name)) await db.exec(`ALTER TABLE public.${quote(config.name)} ADD COLUMN ${fields[index]}`);
        else if (column.generated && existing.some(item => item.column_name === column.name && item.is_generated === 'NEVER')) {
          // Solo reconstrucción desechable, antes de restaurar vistas: reemplaza la columna plana del SQL inicial.
          await db.exec(`ALTER TABLE public.${quote(config.name)} DROP COLUMN ${quote(column.name)}`);
          await db.exec(`ALTER TABLE public.${quote(config.name)} ADD COLUMN ${fields[index]}`);
        }
        else if(column.notNull&&existing.some(item=>item.column_name===column.name&&item.is_nullable==='YES')) await db.exec(`ALTER TABLE public.${quote(config.name)} ALTER COLUMN ${quote(column.name)} SET NOT NULL`);
      }
    } else {
      for (const key of config.primaryKeys) fields.push(`CONSTRAINT ${quote(key.getName())} PRIMARY KEY (${key.columns.map(c => quote(c.name)).join(',')})`);
      for (const key of config.uniqueConstraints) fields.push(`CONSTRAINT ${quote(key.getName() ?? `${config.name}_${key.columns.map(c => c.name).join("_")}_unique`)} UNIQUE (${key.columns.map(c => quote(c.name)).join(',')})`);
      for (const key of config.foreignKeys) {
        const reference = key.reference();
        fields.push(`CONSTRAINT ${quote(key.getName())} FOREIGN KEY (${reference.columns.map(c => quote(c.name)).join(',')}) REFERENCES public.${quote(getTableConfig(reference.foreignTable).name)} (${reference.foreignColumns.map(c => quote(c.name)).join(',')}) ON DELETE ${key.onDelete ?? 'no action'}`);
      }
      await db.exec(`CREATE TABLE public.${quote(config.name)} (${fields.join(',')})`);
    }
    const constraints = (await db.query<{ conname: string }>('SELECT conname FROM pg_constraint WHERE conrelid=$1::regclass', [`public.${config.name}`])).rows;
    for (const check of config.checks) {
      if (!constraints.some(item => item.conname === check.name)) {
        await db.exec(`ALTER TABLE public.${quote(config.name)} ADD CONSTRAINT ${quote(check.name)} CHECK (${dialect.sqlToQuery(check.value).sql})`);
      }
    }
  }
  const catalog = JSON.parse(await readFile(new URL('../src/db/generated-development/catalog-constraints.json', import.meta.url), 'utf8'));
  for (const index of catalog.indexes) await db.exec(index.definition.replace(/CREATE (UNIQUE )?INDEX /, 'CREATE $1INDEX IF NOT EXISTS '));
}
