import type { SqlConnection } from '../../security/repository.js';
import { z } from 'zod';

export const purgeDays=(value: string | undefined) => z.coerce.number().int().min(0).max(36500).default(30).parse(value);
export async function purgeSolicitudesIp(connection: SqlConnection,days: number) {
  const result=await connection.query<{ count: number }>('SELECT public.sp_purgar_ip_solicitudes($1) AS count',[days]);
  return result.rows[0]!.count;
}
export function startIpPurge(work: () => Promise<unknown>,log: (message: string) => void) {
  let running: Promise<void> | undefined;
  const run=() => {
    if (running) return;
    running=(async () => { try { await work(); } catch { log('No se pudo purgar la IP de solicitudes'); } })()
      .finally(() => { running=undefined; });
  };
  run();
  const timer=setInterval(run,86_400_000);
  timer.unref?.();
  return async () => { clearInterval(timer); await running; };
}
