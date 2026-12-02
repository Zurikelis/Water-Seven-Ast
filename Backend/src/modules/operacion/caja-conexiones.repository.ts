import type { SqlConnection } from '../../security/repository.js';
import { maskDni } from '../../security/dni.js';
import type { CajaQuery } from './caja-conexiones.schema.js';
export class CajaConexionesRepository {
  constructor(private readonly connection: SqlConnection) {}
  async search(juntaId: number, q: CajaQuery) {
    // Código y nombre coinciden por fragmento; el DNI solo completo (M-10): un prefijo permitiría reconstruirlo pese a la máscara.
    const rows = (await this.connection.query<{ dni: string | null } & Record<string, unknown>>(`SELECT co.conexion_id AS "conexionId",co.codigo,
      concat_ws(' ',ab.primer_nombre,ab.segundo_nombre,ab.primer_apellido,ab.segundo_apellido) AS "abonadoNombre",
      ab.dni,
      co.direccion,co.estado,t.codigo AS tarifa,tf.monto_mensual::text AS "montoMensual",public.fn_meses_adeudados(co.conexion_id) AS "mesesAdeudados",
      (SELECT coalesce(sum(c.monto-coalesce(ap.pagado,0)),0)::numeric(14,2)::text FROM public.cargos c
        LEFT JOIN LATERAL (SELECT sum(pd.monto_aplicado) AS pagado FROM public.pago_detalle pd JOIN public.pagos p ON p.pago_id=pd.pago_id AND p.estado='registrado' AND p.estado_verificacion<>'rechazado' WHERE pd.cargo_id=c.cargo_id) ap ON true
        WHERE c.conexion_id=co.conexion_id AND c.junta_id=$1 AND c.estado<>'anulado') AS "deudaTotal"
      FROM public.conexiones co JOIN public.abonados ab ON ab.abonado_id=co.abonado_id AND ab.junta_id=co.junta_id
      LEFT JOIN public.tipos_tarifa t ON t.tipo_tarifa_id=public.fn_tarifa_conexion(co.conexion_id)
      LEFT JOIN public.tarifas tf ON tf.tipo_tarifa_id=t.tipo_tarifa_id AND tf.estado='activa' AND public.fn_hoy()>=tf.vigente_desde AND (tf.vigente_hasta IS NULL OR public.fn_hoy()<=tf.vigente_hasta)
      WHERE co.junta_id=$1 AND ($2::text IS NULL OR ab.dni=$2
        OR position(lower($2) in lower(co.codigo))>0
        OR position(lower($2) in lower(concat_ws(' ',ab.primer_nombre,ab.segundo_nombre,ab.primer_apellido,ab.segundo_apellido)))>0)
      ORDER BY co.codigo,co.conexion_id LIMIT $3`, [juntaId,q.q ?? null,q.limit])).rows;
    return rows.map(row => ({ ...row, dni: row.dni === null ? '' : maskDni(row.dni) }));
  }
}
