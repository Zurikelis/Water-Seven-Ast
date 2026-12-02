import { databaseUrl, databaseTarget } from './database-target.mjs';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import pg from 'pg';

config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
if (databaseTarget(process.env).environment !== 'development') throw new Error('La normalización de referencia requiere development');
const directory = new URL(`../${process.env.DB_SCHEMA_OUT || 'src/db/generated-development'}/`, import.meta.url);
const client = new pg.Client({ connectionString: databaseUrl(process.env, true), connectionTimeoutMillis: 10000 });
const camel = (name) => name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
const quote = (name) => '"' + name.replaceAll('"', '""') + '"';
try {
  await client.connect();
  await client.query('BEGIN READ ONLY');
  const { rows: keys } = await client.query(`
    SELECT c.conname AS name, t.relname AS table_name, r.relname AS target,
      pg_get_constraintdef(c.oid) AS definition,
      ARRAY(SELECT a.attname FROM unnest(c.conkey) WITH ORDINALITY k(n,pos)
        JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=k.n ORDER BY k.pos)::text[] AS columns_from,
      ARRAY(SELECT a.attname FROM unnest(c.confkey) WITH ORDINALITY k(n,pos)
        JOIN pg_attribute a ON a.attrelid=c.confrelid AND a.attnum=k.n ORDER BY k.pos)::text[] AS columns_to
    FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_class r ON r.oid=c.confrelid
    JOIN pg_namespace n ON n.oid=t.relnamespace WHERE c.contype='f' AND n.nspname='public'
    ORDER BY t.relname,c.conname`);
  const { rows: indexes } = await client.query(`
    SELECT ic.relname AS name, t.relname AS table_name, i.indisunique AS is_unique, am.amname AS method,
      pg_get_indexdef(i.indexrelid) AS definition,pg_get_expr(i.indpred,i.indrelid) AS predicate,
      ARRAY(SELECT pg_get_indexdef(i.indexrelid,k,false) FROM generate_series(1,i.indnkeyatts) k) AS expressions,
      (SELECT jsonb_agg(jsonb_build_object(
        'expression',COALESCE(a.attname,pg_get_indexdef(i.indexrelid,k,false)),
        'isExpression',a.attname IS NULL,'asc',(i.indoption[k-1] & 1)=0,
        'nulls',CASE WHEN (i.indoption[k-1] & 2)=2 THEN 'first' ELSE 'last' END,
        'opclass',o.opcname) ORDER BY k)
       FROM generate_series(1,i.indnkeyatts) k
       LEFT JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=i.indkey[k-1]
       LEFT JOIN pg_opclass o ON o.oid=i.indclass[k-1]) AS snapshot_columns
    FROM pg_index i JOIN pg_class ic ON ic.oid=i.indexrelid JOIN pg_class t ON t.oid=i.indrelid
    JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_am am ON am.oid=ic.relam
    WHERE n.nspname='public' AND NOT i.indisprimary
      AND NOT EXISTS(SELECT 1 FROM pg_constraint c WHERE c.conindid=i.indexrelid AND c.contype IN ('p','u','x'))
    ORDER BY ic.relname`);
  await client.query('COMMIT');
  let source = readFileSync(new URL('schema.ts', directory), 'utf8');
  if (source.includes("failed to parse database type 'bytea'")) {
    source = source.replace('pgTable,', 'pgTable, customType,');
    source = source.replace(/\/\/ TODO: failed to parse database type 'bytea'\r?\n\s*(\w+): unknown\(/g, '$1: bytea(');
    source = source.replace(/(import \{ sql \} from [^\n]+\n)/, "$1\nconst bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });\n");
  }
  const tables = new Map([...source.matchAll(/export const (\w+) = pgTable\("([^"]+)"/g)].map((m) => [m[2], m[1]]));
  source = source.replace(/foreignKey\(\{[\s\S]*?name:\s*"([^"]+)"[\s\S]*?\}\)/g, (block, name, offset) => {
    const tableName = [...source.slice(0, offset).matchAll(/export const \w+ = pgTable\("([^"]+)"/g)].at(-1)?.[1];
    const fk = keys.find((key) => key.name === name && key.table_name === tableName);
    if (!fk) throw new Error(`FK sin correspondencia en catálogo: ${name}`);
    return block.replace(/columns:\s*\[[^\]]*\]/, `columns: [${fk.columns_from.map((c) => `table.${camel(c)}`).join(', ')}]`)
      .replace(/foreignColumns:\s*\[[^\]]*\]/, `foreignColumns: [${fk.columns_to.map((c) => `${tables.get(fk.target)}.${camel(c)}`).join(', ')}]`);
  });
  source = source.replace(/^\s*(?:uniqueIndex|index)\("([^"]+)"\).*,$/gm, (line, name) => {
    const index = indexes.find((i) => i.name === name);
    if (!index) throw new Error(`Índice sin correspondencia en catálogo: ${name}`);
    return `\t${index.is_unique ? 'uniqueIndex' : 'index'}(${JSON.stringify(name)}).using(${JSON.stringify(index.method)}, ${index.expressions.map((e) => `sql.raw(${JSON.stringify(e)})`).join(', ')})${index.predicate ? `.where(sql.raw(${JSON.stringify(index.predicate)}))` : ''},`;
  });
  writeFileSync(new URL('schema.ts', directory), source);
  const imports = [...tables.values()];
  let relations = `// Generado desde pg_constraint conservando el orden de cada FK compuesta.\nimport { relations } from 'drizzle-orm/relations';\nimport { ${imports.join(', ')} } from './schema.js';\n`;
  for (const [name, variable] of tables) {
    const outbound = keys.filter((k) => k.table_name === name);
    const inbound = keys.filter((k) => k.target === name);
    if (!outbound.length && !inbound.length) continue;
    relations += `\nexport const ${variable}Relations = relations(${variable}, ({ one, many }) => ({\n`;
    for (const fk of outbound) relations += `  ${JSON.stringify(fk.name)}: one(${tables.get(fk.target)}, { fields: [${fk.columns_from.map((c) => `${variable}.${camel(c)}`).join(', ')}], references: [${fk.columns_to.map((c) => `${tables.get(fk.target)}.${camel(c)}`).join(', ')}], relationName: ${JSON.stringify(fk.name)} }),\n`;
    for (const fk of inbound) relations += `  ${JSON.stringify(fk.name + '_reverse')}: many(${tables.get(fk.table_name)}, { relationName: ${JSON.stringify(fk.name)} }),\n`;
    relations += '}));\n';
  }
  writeFileSync(new URL('relations.ts', directory), relations);
  for (const file of readdirSync(directory).filter((name) => name.endsWith('.sql'))) {
    let ddl = readFileSync(new URL(file, directory), 'utf8');
    ddl = ddl.replace(/ALTER TABLE "([^"]+)" ADD CONSTRAINT "([^"]+)" FOREIGN KEY[^;]+;/g, (line, table, name) => {
      const fk = keys.find((k) => k.name === name && k.table_name === table);
      return fk ? `ALTER TABLE ${quote(table)} ADD CONSTRAINT ${quote(name)} ${fk.definition};` : line;
    });
    ddl = ddl.replace(/CREATE (?:UNIQUE )?INDEX "([^"]+)"[^;]+;/g, (line, name) => {
      const index = indexes.find((i) => i.name === name);
      return index ? index.definition + ';' : line;
    });
    // Drizzle no garantiza el orden de dependencia de las vistas.
    const views = [...ddl.matchAll(/^CREATE VIEW [^\n]+/gm)].map(m => ({ text: m[0], name: m[0].match(/"public"\."([^"]+)"/)[1] }));
    const ordered = [], remaining = [...views];
    while (remaining.length) {
      const at = remaining.findIndex(v => !remaining.some(other => other.name !== v.name && new RegExp(`\\b${other.name}\\b`).test(v.text.slice(v.text.indexOf(' AS ') + 4))));
      if (at < 0) throw new Error('Dependencias de vistas no resueltas');
      ordered.push(remaining.splice(at, 1)[0].text);
    }
    if (views.length) ddl = ddl.replace(/^CREATE VIEW [^\n]+/gm, '').replace(/\*\/\s*$/, ordered.join('\n') + '\n*/\n');
    writeFileSync(new URL(file, directory), ddl);
  }
  for (const file of readdirSync(new URL('meta/', directory)).filter((name) => name.endsWith('_snapshot.json'))) {
    const path = new URL(`meta/${file}`, directory);
    const snapshot = JSON.parse(readFileSync(path, 'utf8'));
    for (const table of Object.values(snapshot.tables)) {
      for (const fk of Object.values(table.foreignKeys ?? {})) {
        const key = keys.find((k) => k.name === fk.name && k.table_name === fk.tableFrom);
        if (key) { fk.columnsFrom = key.columns_from; fk.columnsTo = key.columns_to; }
      }
      for (const index of Object.values(table.indexes ?? {})) {
        const canonical = indexes.find((i) => i.name === index.name);
        if (canonical) {
          index.columns = canonical.snapshot_columns;
          index.method = canonical.method;
          index.isUnique = canonical.is_unique;
          if (canonical.predicate) index.where = canonical.predicate;
          else delete index.where;
        }
      }
    }
    writeFileSync(path, JSON.stringify(snapshot, null, 2) + '\n');
  }
  writeFileSync(new URL('catalog-constraints.json', directory), JSON.stringify({ foreignKeys: keys, indexes }, null, 2) + '\n');
  console.log(`Catálogo verificado: ${keys.length} claves foráneas y ${indexes.length} índices; orden de columnas preservado.`);
} catch (error) {
  console.error('No se pudo normalizar el esquema contra el catálogo de PostgreSQL. Revisá development y DATABASE_URL_DIRECT_DEV.');
  console.error(error instanceof Error ? error.message.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[conexión oculta]') : 'Error de catálogo');
  process.exitCode = 1;
} finally { await client.end(); }
