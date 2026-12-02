import { AppError } from '../../errors/app-error.js';
import type { SqlConnection } from '../../security/repository.js';
import { maskDni, type MorosoItem } from './cobros.schema.js';

export type MorososFiltro = { sectorId?: number; candidataSuspension?: boolean; q?: string; limit: number; offset: number };
export type MorososResultado = {
  items: MorosoItem[]; total: number; resumen: { conexiones: number; deudaTotal: string; candidatas: number };
};

/** Escapa los comodines de LIKE para que `q` se busque como texto literal. */
export function likeLiteral(q: string): string {
  return `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;
}

const dinero = (col: string) => `COALESCE(${col},0)::numeric(14,2)::text`;

export class PostgresMorososRepository {
  constructor(private readonly connection: SqlConnection) {}

  async listar(juntaId: number, f: MorososFiltro): Promise<MorososResultado> {
    if (f.sectorId !== undefined) {
      const sector = await this.connection.query('SELECT 1 FROM public.sectores WHERE sector_id=$1 AND junta_id=$2', [f.sectorId, juntaId]);
      if (sector.rows.length === 0) throw new AppError('NOT_FOUND', 'El sector no existe en esta junta');
    }
    const values: unknown[] = [juntaId];
    const conditions = ['m.junta_id=$1'];
    const add = (sql: string, value: unknown) => { values.push(value); conditions.push(sql.replaceAll('?', `$${values.length}`)); };
    if (f.sectorId !== undefined) add('co.sector_id=?', f.sectorId);
    if (f.candidataSuspension !== undefined) add('m.candidata_suspension=?', f.candidataSuspension);
    if (f.q !== undefined) {
      // El DNI solo coincide completo: buscar por prefijo permitiría reconstruirlo pese al enmascarado.
      values.push(likeLiteral(f.q), f.q);
      const like = `$${values.length - 1}`, exacto = `$${values.length}`;
      conditions.push(`(m.codigo ILIKE ${like} ESCAPE '\\' OR m.nombre_completo ILIKE ${like} ESCAPE '\\' OR m.dni = ${exacto})`);
    }
    values.push(f.limit, f.offset);
    const rows = (await this.connection.query<MorosoItem & { total: number }>(`
      SELECT m.conexion_id AS "conexionId", m.codigo, m.abonado_id AS "abonadoId", m.dni, m.nombre_completo AS "nombreCompleto",
        m.sector, m.calle, m.bloque, m.numero_casa AS "numeroCasa", m.estado_conexion AS "estadoConexion",
        COALESCE(m.meses_adeudados,0)::int AS "mesesAdeudados", ${dinero('m.deuda_mensualidades')} AS "deudaMensualidades",
        ${dinero('m.deuda_otros')} AS "deudaOtros", ${dinero('m.deuda_total')} AS "deudaTotal",
        m.desde_periodo::text AS "desdePeriodo", m.hasta_periodo::text AS "hastaPeriodo", m.umbral_meses::int AS "umbralMeses",
        COALESCE(m.candidata_suspension,false) AS "candidataSuspension", count(*) OVER ()::int AS total
      FROM public.vw_reporte_morosos m JOIN public.conexiones co ON co.conexion_id=m.conexion_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY m.deuda_total DESC, m.conexion_id
      LIMIT $${values.length - 1} OFFSET $${values.length}`, values)).rows;
    let total = rows[0]?.total;
    if (total === undefined) {
      total = (await this.connection.query<{ total: number }>(`SELECT count(*)::int AS total FROM public.vw_reporte_morosos m
        JOIN public.conexiones co ON co.conexion_id=m.conexion_id WHERE ${conditions.join(' AND ')}`, values.slice(0, -2))).rows[0]!.total;
    }
    const resumen = (await this.connection.query<MorososResultado['resumen']>(`
      SELECT count(*)::int AS conexiones, ${dinero('sum(deuda_total)')} AS "deudaTotal",
        (count(*) FILTER (WHERE candidata_suspension))::int AS candidatas
      FROM public.vw_reporte_morosos WHERE junta_id=$1`, [juntaId])).rows[0]!;
    return { items: rows.map(({ total: _t, ...item }) => ({ ...item, dni: maskDni(item.dni) })), total, resumen };
  }
}
