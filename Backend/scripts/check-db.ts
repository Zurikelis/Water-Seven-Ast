import { databaseUrl, databaseTarget } from './database-target.mjs';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { sql } from 'drizzle-orm';
import { createDatabase } from '../src/db/client.js';

config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });

const connectionString = databaseUrl(process.env);
if (!connectionString) {
  console.error('Falta DATABASE_URL en Backend/.env');
  process.exit(1);
}

const { db, pool } = createDatabase(connectionString);
try {
  const result = await db.transaction(async (tx) => {
    await tx.execute(sql`SET TRANSACTION READ ONLY`);
    return tx.execute<{ tables: number; columns: number }>(sql`
      SELECT count(DISTINCT t.table_name)::int AS tables,
             count(c.column_name)::int AS columns
      FROM information_schema.tables t
      JOIN information_schema.columns c
        ON c.table_schema = t.table_schema AND c.table_name = t.table_name
      WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
    `);
  });

  console.log(JSON.stringify({ connection: 'OK', environment: databaseTarget(process.env).environment, schema: 'public', ...result.rows[0] }, null, 2));
} catch {
  console.error('No se pudo verificar PostgreSQL. Revisá la conexión y los permisos de development.');
  process.exitCode = 1;
} finally {
  await pool.end();
}
