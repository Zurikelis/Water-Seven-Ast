import type { SqlConnection } from '../../security/repository.js';
import type { Cargo, CargoContract, CargoQuery, PegueInput } from './cargos.schema.js';

const columns = `c.cargo_id::int AS "cargoId",c.junta_id AS "juntaId",c.conexion_id AS "conexionId",c.tipo,c.periodo::text AS periodo,c.descripcion,
  c.monto::text AS monto,coalesce(a.pagado,0)::numeric(14,2)::text AS pagado,(c.monto-coalesce(a.pagado,0))::numeric(14,2)::text AS saldo,
  c.fecha_emision::text AS "fechaEmision",c.fecha_vencimiento::text AS "fechaVencimiento",c.estado,c.tarifa_id AS "tarifaId"`;
const paid = `LEFT JOIN LATERAL (SELECT sum(pd.monto_aplicado) AS pagado FROM public.pago_detalle pd
  JOIN public.pagos p ON p.pago_id=pd.pago_id AND p.estado='registrado' AND p.estado_verificacion<>'rechazado' WHERE pd.cargo_id=c.cargo_id) a ON true`;
const base = `WITH base AS (SELECT c.cargo_id::int AS "cargoId",c.conexion_id AS "conexionId",co.codigo AS "conexionCodigo",
  concat_ws(' ',ab.primer_nombre,ab.segundo_nombre,ab.primer_apellido,ab.segundo_apellido) AS "abonadoNombre",
  c.tipo,c.periodo::text AS periodo,c.descripcion,c.monto::text AS monto,
  (c.monto-coalesce(a.pagado,0))::numeric(14,2)::text AS saldo,c.estado,
  c.fecha_emision::text AS "fechaEmision",c.fecha_vencimiento::text AS "fechaVencimiento",c.tarifa_id AS "tarifaId",
  CASE WHEN c.estado='anulado' THEN jsonb_build_object('por',c.anulado_por,'en',to_char(c.anulado_en AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'motivo',c.motivo_anulacion) ELSE NULL END AS anulado
  FROM public.cargos c JOIN public.conexiones co ON co.conexion_id=c.conexion_id AND co.junta_id=c.junta_id
  JOIN public.abonados ab ON ab.abonado_id=co.abonado_id AND ab.junta_id=co.junta_id ${paid} WHERE c.junta_id=$1)`;
const filters = `WHERE ($2::int IS NULL OR "conexionId"=$2) AND ($3::text[] IS NULL OR estado=ANY($3))
  AND ($4::text IS NULL OR tipo=$4) AND ($5::date IS NULL OR periodo::date=$5)
  AND ($6::date IS NULL OR "fechaEmision"::date >= $6) AND ($7::date IS NULL OR "fechaEmision"::date <= $7)
  AND ($8::boolean IS NULL OR $8=false OR (saldo::numeric>0 AND "fechaVencimiento"::date<public.fn_hoy()))
  AND ($9::text IS NULL OR position(lower($9) in lower(concat_ws(' ',"conexionCodigo","abonadoNombre",descripcion,tipo)))>0)`;

export class PostgresCargosRepository {
  constructor(private readonly connection: SqlConnection) {}
  async conexion(juntaId: number, conexionId: number, lock = false) {
    return (await this.connection.query<{ estado: string }>(`SELECT estado FROM public.conexiones WHERE junta_id=$1 AND conexion_id=$2 ${lock ? 'FOR UPDATE' : ''}`, [juntaId, conexionId])).rows[0] ?? null;
  }
  async list(juntaId: number, q: CargoQuery) {
    const values = [juntaId,q.conexionId ?? null,q.estado?.split(',') ?? null,q.tipo ?? null,q.periodo ?? null,q.desde ?? null,q.hasta ?? null,q.vencidos ?? null,q.q ?? null];
    const items = (await this.connection.query<CargoContract>(`${base} SELECT * FROM base ${filters} ORDER BY "fechaEmision" DESC,"cargoId" DESC LIMIT $10 OFFSET $11`, [...values,q.limit,q.offset])).rows;
    const total = (await this.connection.query<{ total: number }>(`${base} SELECT count(*)::int AS total FROM base ${filters}`, values)).rows[0]!.total;
    const resumen = (await this.connection.query(`${base} SELECT
      coalesce(sum(saldo::numeric) FILTER (WHERE estado<>'anulado'),0)::numeric(14,2)::text AS pendiente,
      coalesce(sum(monto::numeric-saldo::numeric),0)::numeric(14,2)::text AS cobrado,
      jsonb_build_object('cantidad',count(*) FILTER (WHERE estado<>'anulado' AND saldo::numeric>0 AND "fechaVencimiento"::date<public.fn_hoy()),
        'monto',coalesce(sum(saldo::numeric) FILTER (WHERE estado<>'anulado' AND saldo::numeric>0 AND "fechaVencimiento"::date<public.fn_hoy()),0)::numeric(14,2)::text) AS vencidos,
      jsonb_build_object('cantidad',count(*) FILTER (WHERE estado='anulado'),'monto',coalesce(sum(monto::numeric) FILTER (WHERE estado='anulado'),0)::numeric(14,2)::text) AS anulados FROM base`, [juntaId])).rows[0]!;
    return { items,total,resumen };
  }
  async detail(juntaId: number, cargoId: number) {
    const cargo = (await this.connection.query<CargoContract>(`${base} SELECT * FROM base WHERE "cargoId"=$2`, [juntaId,cargoId])).rows[0];
    if (!cargo) return null;
    const aplicaciones = (await this.connection.query(`SELECT p.pago_id::int AS "pagoId",p.numero_recibo AS "numeroRecibo",p.fecha_pago::text AS "fechaPago",pd.monto_aplicado::text AS "montoAplicado"
      FROM public.pago_detalle pd JOIN public.pagos p ON p.pago_id=pd.pago_id WHERE pd.cargo_id=$1 AND p.junta_id=$2 AND p.estado='registrado' AND p.estado_verificacion<>'rechazado' ORDER BY p.fecha_pago,p.pago_id`, [cargoId,juntaId])).rows;
    return { ...cargo,aplicaciones };
  }
  async find(juntaId: number, cargoId: number, lock = false) {
    return (await this.connection.query<Cargo>(`SELECT ${columns} FROM public.cargos c ${paid} WHERE c.junta_id=$1 AND c.cargo_id=$2 ${lock ? 'FOR UPDATE OF c' : ''}`, [juntaId, cargoId])).rows[0] ?? null;
  }
  async generarMensualidades(juntaId: number, periodo: string, usuarioId: number) {
    return (await this.connection.query<{ creadas: number }>('SELECT public.sp_generar_mensualidades($1,$2::date,$3) AS creadas', [juntaId, periodo, usuarioId])).rows[0]!;
  }
  async generarAnticipados(conexionId: number, meses: number, usuarioId: number) {
    return (await this.connection.query<{ creados: number }>('SELECT public.sp_generar_cargos_anticipados($1,$2,$3) AS creados', [conexionId, meses, usuarioId])).rows[0]!;
  }
  async insertPegue(juntaId: number, conexionId: number, usuarioId: number, d: PegueInput) {
    return (await this.connection.query<{ id: number }>(`INSERT INTO public.cargos(junta_id,conexion_id,tipo,descripcion,monto,fecha_emision,fecha_vencimiento,estado,usuario_id)
      SELECT $1,$2,'pegue','Derecho de conexión',coalesce($3::numeric,j.costo_pegue),public.fn_hoy(),coalesce($4::date,public.fn_hoy()),'pendiente',$5
      FROM public.juntas j WHERE j.junta_id=$1 RETURNING cargo_id::int AS id`, [juntaId, conexionId, d.monto ?? null, d.fechaVencimiento ?? null, usuarioId])).rows[0]!.id;
  }
  async anular(cargoId: number, usuarioId: number, motivo: string) {
    await this.connection.query("UPDATE public.cargos SET estado='anulado',anulado_por=$2,anulado_en=now(),motivo_anulacion=$3 WHERE cargo_id=$1", [cargoId, usuarioId, motivo]);
  }
}
