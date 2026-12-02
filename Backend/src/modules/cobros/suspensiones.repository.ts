import type { SqlConnection } from '../../security/repository.js';
import type { SuspensionItem } from './cobros.schema.js';

export type HistorialFiltro = { conexionId?: number; abiertas?: boolean; limit: number; offset: number };

/** Historial de suspensiones de la junta; las mutaciones viven en operacion/conexiones (sp_suspender/sp_reconectar). */
export class PostgresSuspensionesRepository {
  constructor(private readonly connection: SqlConnection) {}

  async historial(juntaId: number, f: HistorialFiltro): Promise<{ items: SuspensionItem[]; total: number }> {
    const values: unknown[] = [juntaId];
    const conditions = ['co.junta_id=$1'];
    const add = (sql: string, value?: unknown) => {
      if (value !== undefined) { values.push(value); conditions.push(sql.replace('?', `$${values.length}`)); } else conditions.push(sql);
    };
    if (f.conexionId !== undefined) add('s.conexion_id=?', f.conexionId);
    if (f.abiertas === true) add('s.fecha_reconexion IS NULL');
    if (f.abiertas === false) add('s.fecha_reconexion IS NOT NULL');
    const where = conditions.join(' AND ');
    const total = (await this.connection.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM public.suspensiones s JOIN public.conexiones co ON co.conexion_id=s.conexion_id WHERE ${where}`,
      values)).rows[0]!.total;
    const items = (await this.connection.query<SuspensionItem>(`
      SELECT s.suspension_id AS "suspensionId", s.conexion_id AS "conexionId", co.codigo AS "conexionCodigo",
        s.fecha_suspension::text AS "fechaSuspension", s.motivo, s.meses_adeudados::int AS "mesesAdeudados",
        s.fecha_reconexion::text AS "fechaReconexion", s.usuario_id AS "usuarioId",
        s.usuario_reconexion_id AS "usuarioReconexionId", s.cargo_reconexion_id::int AS "cargoReconexionId"
      FROM public.suspensiones s JOIN public.conexiones co ON co.conexion_id=s.conexion_id
      WHERE ${where} ORDER BY s.fecha_suspension DESC, s.suspension_id DESC
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}`, [...values, f.limit, f.offset])).rows;
    return { items, total };
  }
}
