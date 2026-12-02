import { AppError } from '../../errors/app-error.js';
import type { SqlConnection } from '../../security/repository.js';
import type { Talonario } from './talonario.schema.js';

// Toda suma y serialización monetaria sucede en numeric SQL antes de entrar a JavaScript.
const cargosDelAnio = `WITH cargos_anio AS (
  SELECT c.*,coalesce(a.pagado,0) AS pagado,coalesce(a.pagos,'[]'::jsonb) AS pagos
  FROM public.cargos c
  LEFT JOIN LATERAL (
    SELECT sum(pd.monto_aplicado) AS pagado,
      jsonb_agg(jsonb_build_object('pagoId',p.pago_id::int,'serie',p.serie,'numeroRecibo',p.numero_recibo,
        'fechaPago',p.fecha_pago::text,'montoAplicado',pd.monto_aplicado::numeric(20,2)::text)
        ORDER BY p.fecha_pago,p.pago_id,pd.pago_detalle_id) AS pagos
    FROM public.pago_detalle pd JOIN public.pagos p ON p.pago_id=pd.pago_id AND p.junta_id=$1
      AND p.estado='registrado' AND p.estado_verificacion<>'rechazado'
    WHERE pd.cargo_id=c.cargo_id AND pd.conexion_id=$2
  ) a ON true
  WHERE c.junta_id=$1 AND c.conexion_id=$2 AND
    CASE WHEN c.tipo='mensualidad' THEN c.periodo ELSE c.fecha_emision END >= make_date($3,1,1)
    AND CASE WHEN c.tipo='mensualidad' THEN c.periodo ELSE c.fecha_emision END < make_date($3+1,1,1)
)`;

export class TalonarioRepository {
  constructor(private readonly connection: SqlConnection) {}

  async get(juntaId: number, conexionId: number, requestedYear?: number): Promise<Talonario> {
    const base = (await this.connection.query<{ conexion: Talonario['conexion']; anio: number; tarifa: Talonario['tarifa'] }>(`
      SELECT jsonb_build_object('conexionId',co.conexion_id,'codigo',co.codigo,
        'abonadoNombre',concat_ws(' ',ab.primer_nombre,ab.segundo_nombre,ab.primer_apellido,ab.segundo_apellido),
        'direccion',co.direccion,'sector',se.nombre,'calle',ca.nombre,'estado',co.estado) AS conexion,
        coalesce($3::int,extract(year FROM public.fn_hoy())::int) AS anio,
        jsonb_build_object('nombre',t.nombre,'montoMensual',tf.monto_mensual::numeric(20,2)::text) AS tarifa
      FROM public.conexiones co
      JOIN public.abonados ab ON ab.abonado_id=co.abonado_id AND ab.junta_id=co.junta_id
      JOIN public.sectores se ON se.sector_id=co.sector_id AND se.junta_id=co.junta_id
      LEFT JOIN public.calles ca ON ca.calle_id=co.calle_id AND ca.sector_id=co.sector_id
      LEFT JOIN public.tipos_tarifa t ON t.tipo_tarifa_id=public.fn_tarifa_conexion(co.conexion_id) AND t.junta_id=co.junta_id
      LEFT JOIN public.tarifas tf ON tf.tipo_tarifa_id=t.tipo_tarifa_id AND tf.estado='activa' AND public.fn_hoy()>=tf.vigente_desde
        AND (tf.vigente_hasta IS NULL OR public.fn_hoy()<=tf.vigente_hasta)
      WHERE co.junta_id=$1 AND co.conexion_id=$2`, [juntaId, conexionId, requestedYear ?? null])).rows[0];
    if (!base) throw new AppError('NOT_FOUND', 'La conexión no existe en esta junta');
    const values = [juntaId, conexionId, base.anio];
    const meses = (await this.connection.query<Talonario['meses'][number]>(`${cargosDelAnio}
      SELECT to_char(m.periodo,'YYYY-MM') AS periodo,c.cargo_id::int AS "cargoId",c.monto::numeric(20,2)::text AS monto,
        c.fecha_vencimiento::text AS "fechaVencimiento",
        CASE WHEN c.cargo_id IS NOT NULL THEN c.estado
          WHEN m.periodo>date_trunc('month',public.fn_hoy())::date THEN 'estimado' ELSE 'sin_emitir' END AS estado,
        coalesce(c.pagado,0)::numeric(20,2)::text AS "montoPagado",
        CASE WHEN c.estado='anulado' THEN 0::numeric ELSE c.monto-c.pagado END::numeric(20,2)::text AS saldo,
        CASE WHEN c.cargo_id IS NULL AND m.periodo>date_trunc('month',public.fn_hoy())::date THEN $4::numeric ELSE NULL END::numeric(20,2)::text AS "montoEstimado",
        coalesce(c.pagos,'[]'::jsonb) AS pagos
      FROM (SELECT make_date($3,n,1) AS periodo FROM generate_series(1,12) n) m
      LEFT JOIN LATERAL (SELECT * FROM cargos_anio c WHERE c.tipo='mensualidad' AND c.periodo=m.periodo
        ORDER BY (c.estado='anulado'),c.cargo_id DESC LIMIT 1) c ON true ORDER BY m.periodo`, [...values, base.tarifa.montoMensual])).rows;
    const otrosCargos = (await this.connection.query<Talonario['otrosCargos'][number]>(`${cargosDelAnio}
      SELECT cargo_id::int AS "cargoId",tipo,descripcion,monto::numeric(20,2)::text AS monto,estado,
        fecha_vencimiento::text AS "fechaVencimiento",pagado::numeric(20,2)::text AS "montoPagado"
      FROM cargos_anio WHERE tipo IN ('pegue','reconexion','multa') ORDER BY fecha_emision,cargo_id`, values)).rows;
    const totales = (await this.connection.query<Talonario['totales']>(`${cargosDelAnio}
      SELECT coalesce(sum(monto),0)::numeric(20,2)::text AS cargado,coalesce(sum(pagado),0)::numeric(20,2)::text AS pagado,
        coalesce(sum(monto-pagado),0)::numeric(20,2)::text AS saldo FROM cargos_anio WHERE estado<>'anulado'`, values)).rows[0]!;
    return { ...base, meses, otrosCargos, totales };
  }
}
