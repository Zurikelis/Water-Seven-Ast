import type { PagosPendientesQuery } from './pagos.schema.js';
import type { SqlConnection } from '../../security/repository.js';
import type { Pago, PagoLinea, PagoQuery, RegistrarPago } from './pagos.schema.js';

const instant = (column: string) => `to_char(${column} AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;
const columns = `p.pago_id::int AS "pagoId",p.conexion_id AS "conexionId",co.codigo AS "conexionCodigo",
  concat_ws(' ',ab.primer_nombre,ab.segundo_nombre,ab.primer_apellido,ab.segundo_apellido) AS "abonadoNombre",p.serie,p.numero_recibo AS "numeroRecibo",
  p.fecha_pago::text AS "fechaPago",p.total::text AS total,p.metodo,p.referencia_comprobante AS "referenciaComprobante",p.estado,
  p.estado_verificacion AS "estadoVerificacion",p.descripcion,p.cuenta_id AS "cuentaId",p.usuario_id AS "usuarioId",
  ${instant('p.fecha_registro')} AS "fechaRegistro",p.verificado_por AS "verificadoPor",${instant('p.verificado_en')} AS "verificadoEn",
  CASE WHEN p.estado='anulado' THEN jsonb_build_object('por',p.anulado_por,'en',${instant('p.anulado_en')},'motivo',p.motivo_anulacion) ELSE NULL END AS anulado,
  (SELECT jsonb_build_object('primerNombre',u.primer_nombre,'primerApellido',u.primer_apellido,'rol',
      (SELECT string_agg(CASE WHEN r.codigo='superadmin' THEN 'Superadministrador' ELSE r.nombre END,' · ' ORDER BY r.nombre)
         FROM public.usuarios_roles ur JOIN public.roles r ON r.rol_id=ur.rol_id AND r.junta_id=ur.junta_id
        WHERE ur.usuario_id=u.usuario_id AND ur.junta_id=p.junta_id AND r.estado='activo'))
    FROM public.usuarios u WHERE u.usuario_id=p.usuario_id) AS "registradoPor",
  (SELECT jsonb_build_object('tipo',cb.tipo,'alias',cb.alias,'banco',cb.banco,
      'numeroEnmascarado',CASE WHEN cb.numero_cuenta IS NULL THEN NULL ELSE '•••• '||right(cb.numero_cuenta,4) END)
    FROM public.cuentas_bancarias cb WHERE cb.cuenta_id=p.cuenta_id AND cb.junta_id=p.junta_id) AS "cuenta"`;
const from = `FROM public.pagos p JOIN public.conexiones co ON co.conexion_id=p.conexion_id AND co.junta_id=p.junta_id
  JOIN public.abonados ab ON ab.abonado_id=co.abonado_id AND ab.junta_id=p.junta_id`;
const filters = `WHERE p.junta_id=$1 AND ($2::int IS NULL OR p.conexion_id=$2) AND ($3::date IS NULL OR p.fecha_pago>=$3) AND ($4::date IS NULL OR p.fecha_pago<=$4)
  AND ($5::text IS NULL OR p.metodo=$5) AND ($6::text IS NULL OR p.estado=$6) AND ($7::text IS NULL OR p.estado_verificacion=$7)
  AND ($8::text IS NULL OR position(lower($8) in lower(concat_ws(' ',p.numero_recibo,co.codigo,ab.primer_nombre,ab.segundo_nombre,ab.primer_apellido,ab.segundo_apellido)))>0)`;

export class PostgresPagosRepository {
  constructor(private readonly connection: SqlConnection) {}
  async pendientes(juntaId: number, q: PagosPendientesQuery) {
    const values=[juntaId,q.q??null,q.desde??null,q.hasta??null,q.metodo??null];
    const where=`FROM public.vw_pagos_sin_verificar WHERE junta_id=$1
      AND ($2::text IS NULL OR position(lower($2) in lower(concat_ws(' ',numero_recibo,conexion,referencia_comprobante)))>0)
      AND ($3::date IS NULL OR fecha_pago>=$3) AND ($4::date IS NULL OR fecha_pago<=$4) AND ($5::text IS NULL OR metodo=$5)`;
    const items = (await this.connection.query(`SELECT pago_id::int AS "pagoId",numero_recibo AS "numeroRecibo",fecha_pago::text AS "fechaPago",metodo,
      referencia_comprobante AS "referenciaComprobante",total::text AS total,conexion,greatest(dias_pendiente,0)::int AS "diasPendiente"
      ${where} ORDER BY fecha_pago,pago_id LIMIT $6 OFFSET $7`, [...values,q.limit,q.offset])).rows;
    const row=(await this.connection.query<{cantidad:number;total:string;depositos:{cantidad:number;total:string};transferencias:{cantidad:number;total:string}}>(`SELECT count(*)::int AS cantidad,coalesce(sum(total),0)::numeric(20,2)::text AS total,
      jsonb_build_object('cantidad',count(*) FILTER (WHERE metodo='deposito'),'total',coalesce(sum(total) FILTER (WHERE metodo='deposito'),0)::numeric(20,2)::text) AS depositos,
      jsonb_build_object('cantidad',count(*) FILTER (WHERE metodo='transferencia'),'total',coalesce(sum(total) FILTER (WHERE metodo='transferencia'),0)::numeric(20,2)::text) AS transferencias ${where}`,values)).rows[0]!;
    return { items,total:row.cantidad,resumen:row };
  }
  async conexionExiste(juntaId: number, conexionId: number) {
    return (await this.connection.query('SELECT 1 FROM public.conexiones WHERE junta_id=$1 AND conexion_id=$2', [juntaId, conexionId])).rows.length > 0;
  }
  async list(juntaId: number, q: PagoQuery) {
    const values = [juntaId, q.conexionId ?? null, q.desde ?? null, q.hasta ?? null, q.metodo ?? null, q.estado ?? null, q.estadoVerificacion ?? null, q.q ?? null];
    const items = (await this.connection.query<Pago>(`SELECT ${columns} ${from} ${filters}
      ORDER BY p.fecha_pago DESC,p.pago_id DESC LIMIT $9 OFFSET $10`, [...values,q.limit,q.offset])).rows;
    const total = (await this.connection.query<{ total: number }>(`SELECT count(*)::int AS total ${from} ${filters}`, values)).rows[0]!.total;
    return { items, total };
  }
  async find(juntaId: number, pagoId: number, lock = false) {
    return (await this.connection.query<Pago>(`SELECT ${columns} ${from} WHERE p.junta_id=$1 AND p.pago_id=$2 ${lock ? 'FOR UPDATE OF p' : ''}`, [juntaId, pagoId])).rows[0] ?? null;
  }
  async lineas(pagoId: number) {
    return (await this.connection.query<PagoLinea>(`SELECT c.cargo_id::int AS "cargoId",c.tipo,coalesce(c.descripcion,c.tipo) AS descripcion,c.periodo::text AS periodo,pd.monto_aplicado::text AS "montoAplicado"
      FROM public.pago_detalle pd JOIN public.cargos c ON c.cargo_id=pd.cargo_id WHERE pd.pago_id=$1 ORDER BY c.fecha_vencimiento,c.cargo_id`, [pagoId])).rows;
  }
  async claimIdempotency(juntaId: number, key: string) {
    // Bloqueo transaccional por junta/UUID: otro actor no puede pasar el lookup mientras se cobra.
    return (await this.connection.query<{ claimed: boolean }>(`SELECT pg_try_advisory_xact_lock(
      hashtext('pago_idempotencia_junta_' || $1::text),hashtext(lower($2::uuid::text))) AS claimed`, [juntaId, key])).rows[0]!.claimed;
  }
  async findIdempotency(juntaId: number, key: string, conexionId: number, monto: string) {
    return (await this.connection.query<{ id: number; matches: boolean }>(`SELECT pago_id::int AS id,
      conexion_id=$3 AND total=round($4::numeric,2) AS matches FROM public.pagos
      WHERE junta_id=$1 AND clave_idempotencia=$2::uuid`, [juntaId, key, conexionId, monto])).rows[0] ?? null;
  }
  async registrar(conexionId: number, usuarioId: number, d: RegistrarPago, key?: string) {
    return (await this.connection.query<{ id: number }>(`SELECT public.fn_registrar_pago($1,$2::numeric,$3,$4,$5,$6::date,$7,$8,$9,$10,$11,$12::uuid)::int AS id`,
      [conexionId, d.monto, d.metodo, usuarioId, d.referenciaComprobante ?? null, d.fecha ?? null, d.cuentaId ?? null, d.anticipar, d.serie, d.numeroRecibo ?? null, d.descripcion ?? null, key ?? null])).rows[0]!.id;
  }
  async anular(pagoId: number, usuarioId: number, motivo: string) {
    await this.connection.query('SELECT public.sp_anular_pago($1,$2,$3)', [pagoId, motivo, usuarioId]);
  }
  async verificar(pagoId: number, usuarioId: number, aprobado: boolean) {
    await this.connection.query('SELECT public.sp_pago_verificar($1,$2,$3)', [pagoId, usuarioId, aprobado]);
  }
}
