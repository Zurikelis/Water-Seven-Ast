import type { SqlConnection } from '../../security/repository.js';
import type { PreviaQuery } from './emision-previa.schema.js';

// Misma elegibilidad que fn_crear_mensualidad; fn_tarifa_conexion resuelve edad actual y excepción.
const base = `WITH period AS (SELECT public.fn_primer_dia_mes($2::date) AS dia), base AS (
  SELECT co.conexion_id AS "conexionId",co.codigo,concat_ws(' ',a.primer_nombre,a.segundo_nombre,a.primer_apellido,a.segundo_apellido) AS abonado,
    concat_ws(' / ',se.nombre,ca.nombre) AS ubicacion,t.codigo AS tarifa,
    CASE WHEN existing.cargo_id IS NOT NULL THEN NULL ELSE tf.monto_mensual::text END AS monto,
    CASE WHEN existing.cargo_id IS NOT NULL THEN 'ya_emitida' WHEN tf.tarifa_id IS NULL THEN 'sin_tarifa' ELSE 'lista' END AS validacion
  FROM public.conexiones co CROSS JOIN period
  JOIN public.abonados a ON a.abonado_id=co.abonado_id AND a.junta_id=co.junta_id
  JOIN public.sectores se ON se.sector_id=co.sector_id LEFT JOIN public.calles ca ON ca.calle_id=co.calle_id
  LEFT JOIN public.tipos_tarifa t ON t.tipo_tarifa_id=public.fn_tarifa_conexion(co.conexion_id)
  LEFT JOIN public.tarifas tf ON tf.tipo_tarifa_id=t.tipo_tarifa_id AND tf.estado='activa' AND period.dia>=tf.vigente_desde AND (tf.vigente_hasta IS NULL OR period.dia<=tf.vigente_hasta)
  LEFT JOIN public.cargos existing ON existing.conexion_id=co.conexion_id AND existing.tipo='mensualidad' AND existing.estado<>'anulado' AND existing.periodo=period.dia
  WHERE co.junta_id=$1 AND co.estado='activa' AND (co.fecha_alta IS NULL OR period.dia>=public.fn_primer_dia_mes(co.fecha_alta)))`;
const filters = `WHERE ($3::text IS NULL OR validacion=$3) AND ($4::text IS NULL OR position(lower($4) in lower(codigo||' '||abonado))>0)`;
export class EmisionPreviaRepository {
  constructor(private readonly connection: SqlConnection) {}
  async list(juntaId: number, q: PreviaQuery) {
    const values = [juntaId,q.periodo,q.validacion ?? null,q.q ?? null];
    const items = (await this.connection.query(`${base} SELECT * FROM base ${filters} ORDER BY codigo,"conexionId" LIMIT $5 OFFSET $6`, [...values,q.limit,q.offset])).rows;
    const total = (await this.connection.query<{ total: number }>(`${base} SELECT count(*)::int AS total FROM base ${filters}`, values)).rows[0]!.total;
    const resumen = (await this.connection.query(`${base} SELECT (SELECT dia::text FROM period) AS periodo,count(*)::int AS "conexionesActivas",
      count(*) FILTER (WHERE validacion='lista')::int AS "porCrear",count(*) FILTER (WHERE validacion='ya_emitida')::int AS "yaExistentes",
      count(*) FILTER (WHERE validacion='sin_tarifa')::int AS "sinTarifa",coalesce(sum(monto::numeric) FILTER (WHERE validacion='lista'),0)::numeric(14,2)::text AS "montoEstimado" FROM base`, [juntaId,q.periodo])).rows[0]!;
    return { items,total,resumen };
  }
}
