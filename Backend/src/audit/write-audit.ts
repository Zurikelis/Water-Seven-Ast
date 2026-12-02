import type { SqlConnection } from '../security/repository.js';

import type { Cambio } from './cambios.js';

export type AuditDetail = Record<string, string | number | boolean | number[] | string[] | Cambio[] | null>;
// The caller supplies its transaction connection. Audit failure aborts the mutation.
export async function writeAudit(connection: SqlConnection, event: {
  userId: number; juntaId: number | null; action: string; table: string;
  recordId: number | string | null; detail: AuditDetail; module: string; ip: string | null;
}) {
  await connection.query(`INSERT INTO public.bitacora(usuario_id,junta_id,accion,tabla,registro_id,detalle,ip_origen)
    VALUES($1,$2,$3,$4,$5,$6,$7)`, [event.userId, event.juntaId, event.action, event.table,
    event.recordId, JSON.stringify({ ...event.detail, module: event.module }), event.ip]);
}
