import {config} from 'dotenv';
import {fileURLToPath} from 'node:url';
import {Pool} from 'pg';
import {databaseUrl,databaseTarget} from './database-target.mjs';
import {inspectSecuritySchema} from '../src/security/schema-readiness.js';
config({path:fileURLToPath(new URL('../.env',import.meta.url)),quiet:true});
const pool=new Pool({connectionString:databaseUrl(process.env),connectionTimeoutMillis:10000});
const client=await pool.connect();
try {
  await client.query('BEGIN READ ONLY');
  const result=await inspectSecuritySchema(client);
  console.log(JSON.stringify({environment:databaseTarget(process.env).environment,...result},null,2));
  await client.query('ROLLBACK');
  if(!result.ready)process.exitCode=1;
} catch { console.error('No se pudo verificar el esquema de seguridad del entorno seleccionado');process.exitCode=1; }
finally{client.release();await pool.end();}
