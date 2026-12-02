import type { SqlConnection } from '../../security/repository.js';
import { startIpPurge } from '../registro/ip-purge.js';

export async function purgeConversacionesIa(connection: SqlConnection): Promise<number> {
  const { rows } = await connection.query<{ count: number }>('SELECT public.sp_purgar_conversaciones_ia(90) AS count');
  return rows[0]!.count;
}

export function startConversacionesIaPurge(connection: SqlConnection, log: (message: string) => void) {
  return startIpPurge(() => purgeConversacionesIa(connection), () => log('No se pudieron purgar las conversaciones del asistente de IA'));
}
