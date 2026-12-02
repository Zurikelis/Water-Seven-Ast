import type { SqlConnection } from '../../security/repository.js';
import type { DashboardResponse } from './dashboard.schema.js';

/** Morosidad de la junta: la misma vista que GET /morosos, solo conexiones activas o suspendidas con mensualidades vencidas. */
const morosidad = `FROM public.vw_reporte_morosos v
  WHERE v.junta_id=$1 AND v.estado_conexion IN ('activa','suspendida') AND v.meses_adeudados > 0`;

export class PostgresDashboardRepository {
  constructor(private readonly connection: SqlConnection) {}

  async mesActual(): Promise<string> {
    return (await this.connection.query<{ mes: string }>("SELECT to_char(public.fn_hoy(),'YYYY-MM') AS mes")).rows[0]!.mes;
  }

  async resumen(juntaId: number, mes: string): Promise<DashboardResponse> {
    const indicadores = (await this.connection.query<DashboardResponse['indicadores']>(`
      SELECT (SELECT count(*)::int FROM public.abonados WHERE junta_id=$1 AND estado='activo') AS abonados,
        count(*)::int AS "conexionesMorosas", count(*) FILTER (WHERE v.candidata_suspension)::int AS "debenSuspenderse",
        COALESCE(sum(v.deuda_mensualidades),0)::numeric(14,2)::text AS "deudaMensualidades"
      ${morosidad}`, [juntaId])).rows[0]!;
    // Pagos válidos: registrados (no anulados) y no rechazados en la verificación.
    const pagosPorDia = (await this.connection.query<DashboardResponse['pagosPorDia'][number]>(`
      SELECT fecha_pago::text AS fecha, sum(total)::numeric(14,2)::text AS total
      FROM public.pagos
      WHERE junta_id=$1 AND estado='registrado' AND estado_verificacion <> 'rechazado'
        AND fecha_pago >= ($2 || '-01')::date AND fecha_pago < ($2 || '-01')::date + interval '1 month'
      GROUP BY fecha_pago ORDER BY fecha_pago`, [juntaId, mes])).rows;
    const morosos = (await this.connection.query<DashboardResponse['morosos'][number]>(`
      SELECT v.conexion_id AS "conexionId", v.codigo AS conexion, v.nombre_completo AS abonado, v.calle, v.estado_conexion AS estado,
        v.meses_adeudados::int AS meses, v.deuda_mensualidades::numeric(14,2)::text AS deuda,
        CASE WHEN v.estado_conexion='suspendida' THEN 'ya_suspendida' WHEN v.candidata_suspension THEN 'debe_suspenderse' END AS marca
      ${morosidad}
      ORDER BY v.deuda_mensualidades DESC, v.codigo ASC LIMIT 10`, [juntaId])).rows;
    return { mes, indicadores, pagosPorDia, morosos };
  }
}
