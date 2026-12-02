import type { SqlConnection } from '../../security/repository.js';
import type { Conexion, ConexionDetalle, ConexionQuery, CreateConexion, Reconexion, UpdateConexion } from './conexiones.schema.js';
import { setClause } from './operacion.sql.js';

const columns = `c.conexion_id AS "conexionId",c.junta_id AS "juntaId",c.sector_id AS "sectorId",c.calle_id AS "calleId",c.abonado_id AS "abonadoId",
  c.codigo,c.direccion,c.estado,c.fecha_solicitud::text AS "fechaSolicitud",c.fecha_alta::text AS "fechaAlta",
  c.requisitos_completos AS "requisitosCompletos",c.observaciones,c.tiene_cisterna AS "tieneCisterna",c.tipo_tarifa_id AS "tipoTarifaId",
  c.bloque,c.numero_casa AS "numeroCasa"`;
const updatable = { sectorId: 'sector_id', calleId: 'calle_id', direccion: 'direccion', tieneCisterna: 'tiene_cisterna',
  requisitosCompletos: 'requisitos_completos', observaciones: 'observaciones', tipoTarifaId: 'tipo_tarifa_id',
  bloque: 'bloque', numeroCasa: 'numero_casa' };

const filters = `WHERE c.junta_id=$1 AND ($2::int IS NULL OR c.abonado_id=$2) AND ($3::int IS NULL OR c.sector_id=$3) AND ($4::text IS NULL OR c.estado=$4)
        AND ($5::text IS NULL OR position(lower($5) in lower(c.codigo||' '||c.direccion))>0)`;

export class PostgresConexionesRepository {
  constructor(private readonly connection: SqlConnection) {}
  async list(juntaId: number, q: ConexionQuery) {
    const values = [juntaId, q.abonadoId ?? null, q.sectorId ?? null, q.estado ?? null, q.search ?? null];
    const items = (await this.connection.query<Conexion>(`SELECT ${columns} FROM public.conexiones c ${filters}
      ORDER BY c.fecha_solicitud DESC,c.conexion_id DESC LIMIT $6 OFFSET $7`, [...values,q.limit,q.offset])).rows;
    const total = (await this.connection.query<{ total: number }>(`SELECT count(*)::int AS total FROM public.conexiones c ${filters}`, values)).rows[0]!.total;
    return { items, total };
  }
  async find(juntaId: number, id: number, lock = false) {
    return (await this.connection.query<Conexion>(`SELECT ${columns} FROM public.conexiones c WHERE c.junta_id=$1 AND c.conexion_id=$2 ${lock ? 'FOR UPDATE OF c' : ''}`, [juntaId, id])).rows[0] ?? null;
  }
  async detalle(juntaId: number, id: number): Promise<ConexionDetalle | null> {
    const base = await this.find(juntaId, id);
    if (!base) return null;
    const summary = (await this.connection.query<{ meses: number; saldo: string; totalCargado: string; totalPagado: string }>(`SELECT public.fn_meses_adeudados($2) AS meses,
      coalesce(sum(c.monto),0)::numeric(14,2)::text AS "totalCargado",
      coalesce(sum(a.pagado),0)::numeric(14,2)::text AS "totalPagado",
      coalesce(sum(c.monto - coalesce(a.pagado,0)) FILTER (WHERE c.estado IN ('pendiente','parcial')),0)::numeric(14,2)::text AS saldo
      FROM public.cargos c
      LEFT JOIN LATERAL (SELECT sum(pd.monto_aplicado) AS pagado FROM public.pago_detalle pd
        JOIN public.pagos p ON p.pago_id=pd.pago_id AND p.estado='registrado' AND p.estado_verificacion<>'rechazado' AND p.junta_id=$1
        WHERE pd.cargo_id=c.cargo_id) a ON true
      WHERE c.junta_id=$1 AND c.conexion_id=$2 AND c.estado<>'anulado'`, [juntaId, id])).rows[0]!;
    const open = (await this.connection.query<{ suspensionId: number; fechaSuspension: string; motivo: string }>(`SELECT suspension_id AS "suspensionId",fecha_suspension::text AS "fechaSuspension",motivo
      FROM public.suspensiones WHERE conexion_id=$1 AND fecha_reconexion IS NULL`, [id])).rows[0] ?? null;
    return { ...base, mesesAdeudados: summary.meses, saldoPendiente: summary.saldo,
      totalCargado: summary.totalCargado, totalPagado: summary.totalPagado, suspensionAbierta: open };
  }
  async abonadoActivo(juntaId: number, abonadoId: number) {
    return (await this.connection.query("SELECT 1 FROM public.abonados WHERE junta_id=$1 AND abonado_id=$2 AND estado='activo' FOR UPDATE", [juntaId, abonadoId])).rows.length > 0;
  }
  async sectorActivo(juntaId: number, sectorId: number) {
    return (await this.connection.query("SELECT 1 FROM public.sectores WHERE junta_id=$1 AND sector_id=$2 AND estado='activo'", [juntaId, sectorId])).rows.length > 0;
  }
  async calleDelSector(sectorId: number, calleId: number) {
    return (await this.connection.query('SELECT 1 FROM public.calles WHERE sector_id=$1 AND calle_id=$2', [sectorId, calleId])).rows.length > 0;
  }
  async tipoTarifaActivo(juntaId: number, tipoTarifaId: number) {
    return (await this.connection.query("SELECT 1 FROM public.tipos_tarifa WHERE junta_id=$1 AND tipo_tarifa_id=$2 AND estado='activo'", [juntaId, tipoTarifaId])).rows.length > 0;
  }
  async insert(juntaId: number, d: CreateConexion) {
    return (await this.connection.query<{ id: number }>(`INSERT INTO public.conexiones(junta_id,sector_id,calle_id,abonado_id,codigo,direccion,tiene_cisterna,requisitos_completos,observaciones,tipo_tarifa_id,bloque,numero_casa)
      VALUES($1,$2,$3,$4,$5,$6,coalesce($7,false),coalesce($8,false),$9,$10,$11,$12) RETURNING conexion_id AS id`,
      [juntaId, d.sectorId, d.calleId ?? null, d.abonadoId, d.codigo, d.direccion, d.tieneCisterna ?? null, d.requisitosCompletos ?? null,
        d.observaciones ?? null, d.tipoTarifaId ?? null, d.bloque ?? null, d.numeroCasa ?? null])).rows[0]!.id;
  }
  async update(juntaId: number, id: number, d: UpdateConexion) {
    const set = setClause(updatable, d, 3);
    await this.connection.query(`UPDATE public.conexiones SET ${set.sql} WHERE junta_id=$1 AND conexion_id=$2`, [juntaId, id, ...set.values]);
  }
  async activar(juntaId: number, id: number) {
    await this.connection.query("UPDATE public.conexiones SET estado='activa',fecha_alta=GREATEST(public.fn_hoy(),fecha_solicitud) WHERE junta_id=$1 AND conexion_id=$2", [juntaId, id]);
  }
  async cancelar(juntaId: number, id: number, motivo: string | undefined) {
    await this.connection.query(`UPDATE public.conexiones SET estado='cancelada',
      observaciones=CASE WHEN $3::text IS NULL THEN observaciones ELSE left(coalesce(observaciones||' | ','')||'Cancelada: '||$3,300) END
      WHERE junta_id=$1 AND conexion_id=$2`, [juntaId, id, motivo ?? null]);
  }
  /** Meses adeudados de la conexión y meses de mora desde los que su junta suspende, para explicar un rechazo (solo lectura). */
  async mesesYUmbral(juntaId: number, id: number) {
    return (await this.connection.query<{ meses: number; umbral: number }>(`SELECT public.fn_meses_adeudados(co.conexion_id)::int AS meses,j.meses_suspension::int AS umbral
      FROM public.conexiones co JOIN public.juntas j ON j.junta_id=co.junta_id WHERE co.junta_id=$1 AND co.conexion_id=$2`, [juntaId, id])).rows[0] ?? null;
  }
  async suspender(id: number, usuarioId: number, motivo: string | undefined, forzar: boolean) {
    return (await this.connection.query<{ suspensionId: number }>('SELECT public.sp_suspender_conexion($1,$2,$3,$4) AS "suspensionId"', [id, usuarioId, motivo ?? null, forzar])).rows[0]!;
  }
  async reconectar(id: number, usuarioId: number): Promise<Reconexion> {
    // Ejecutar la función una vez y extraer numeric como texto antes de parsear JSON en JS.
    return (await this.connection.query<Reconexion>(`WITH result AS MATERIALIZED (
      SELECT public.sp_reconectar_conexion($1,$2) AS r
    ) SELECT (r->>'reconectada')::boolean AS reconectada,
      (r->>'mensualidades_adeudadas')::int AS "mensualidadesAdeudadas",
      (r->>'deuda_mensualidades')::numeric(12,2)::text AS "deudaMensualidades",
      (r->>'cargo_reconexion_id')::int AS "cargoReconexionId",
      (r->>'saldo_reconexion')::numeric(12,2)::text AS "saldoReconexion" FROM result`, [id, usuarioId])).rows[0]!;
  }
}
