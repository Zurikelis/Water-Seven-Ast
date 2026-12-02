import type { SqlConnection } from '../../security/repository.js';
import { startIpPurge } from '../registro/ip-purge.js';
export async function purgeInvitaciones(connection: SqlConnection) {
  return (await connection.query<{ count: number }>('SELECT public.sp_purgar_invitaciones(90) AS count')).rows[0]!.count;
}
export const startInvitacionesPurge=(connection: SqlConnection,log: (message:string)=>void)=>
  startIpPurge(()=>purgeInvitaciones(connection),()=>log('No se pudieron purgar las invitaciones'));
