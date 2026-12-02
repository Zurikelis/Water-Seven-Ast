import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { writeFile, mkdir } from 'node:fs/promises';
import pg from 'pg';
import { databaseTarget, databaseUrl } from './database-target.mjs';
config({path:fileURLToPath(new URL('../.env',import.meta.url)),quiet:true});
if(databaseTarget(process.env).environment!=='development') throw new Error('La referencia de pruebas se obtiene exclusivamente de development');
const client=new pg.Client({connectionString:databaseUrl(process.env,true),connectionTimeoutMillis:10000});
try {
  await client.connect();await client.query('BEGIN READ ONLY');
  const functions=(await client.query("SELECT pg_get_functiondef(p.oid) AS ddl FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prokind IN ('f','p') AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e') ORDER BY p.proname")).rows;
  const triggers=(await client.query("SELECT pg_get_triggerdef(oid,true) AS ddl FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace) ORDER BY tgname")).rows;
  const exclusions=(await client.query("SELECT conrelid::regclass::text AS table_name,conname,pg_get_constraintdef(oid,true) AS definition FROM pg_constraint WHERE connamespace='public'::regnamespace AND contype='x'")).rows;
  await client.query('ROLLBACK');
  const directory=new URL('../database/reference/',import.meta.url);await mkdir(directory,{recursive:true});
  await writeFile(new URL('development-behavior.sql',directory),'-- Referencia introspectada en development; solo se ejecuta en fixtures locales.\n'+functions.map(r=>r.ddl+';').join('\n\n')+'\n'+triggers.map(r=>r.ddl+';').join('\n')+'\n'+exclusions.map(r=>`ALTER TABLE public.${r.table_name} ADD CONSTRAINT ${r.conname} ${r.definition};`).join('\n'));
  console.log(`Referencia local: ${functions.length} funciones/procedimientos, ${triggers.length} triggers, ${exclusions.length} exclusiones.`);
} catch { console.error('No se pudo obtener la referencia de comportamiento de development');process.exitCode=1; }
finally{await client.end();}
