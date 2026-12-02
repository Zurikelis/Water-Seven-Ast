import { Pool } from 'pg';
import { databaseUrl } from './database-target.mjs';
import { purgeDays,purgeSolicitudesIp } from '../src/modules/registro/ip-purge.js';

const days=purgeDays(process.env.PURGE_IP_DAYS);
const pool=new Pool({connectionString:databaseUrl(process.env),connectionTimeoutMillis:10000});
try { console.log(await purgeSolicitudesIp(pool,days)); }
catch { console.error('No se pudo purgar la IP de solicitudes'); process.exitCode=1; }
finally { await pool.end(); }
