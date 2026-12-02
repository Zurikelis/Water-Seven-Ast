import { AppError } from '../../errors/app-error.js';
import type { SecurityTx } from '../../security/repository.js';
import type { ObtenerCabecera } from './conciliaciones.contrato.js';
import type {
  BigIntTexto, CuentaConciliada, CuentaResumen, EstadoConciliacion, ItemHistorial, LineaDetalle, ResumenHistorial,
} from './conciliaciones.schema.js';

type FilaItem = {
  conciliacionId: string;
  desde: string;
  hasta: string;
  cuentaId: number | null;
  banco: string | null;
  cuentas: CuentaResumen[];
  totalDebe: string;
  totalHaber: string;
  saldoFinal: string;
  diferencia: string | null;
  primerNombre: string;
  primerApellido: string;
  generadoEn: string;
  estado: EstadoConciliacion;
  cambiosCantidad: number;
  cambiosUltimoEn: string | null;
  reemplazadaPor: string | null;
};

// Dinero, ids bigint y fechas salen como texto desde SQL; dentro de json_build_object
// un numeric o bigint se volvería número JSON, por eso también se castean ahí.
const COLUMNAS_ITEM = `
  v.conciliacion_id::text AS "conciliacionId",
  v.fecha_desde::text AS desde,
  v.fecha_hasta::text AS hasta,
  v.cuenta_id AS "cuentaId",
  v.banco,
  COALESCE((
    SELECT json_agg(json_build_object('cuentaId', d.cuenta_id, 'banco', d.banco, 'cuenta', d.cuenta) ORDER BY d.cuenta_id)
    FROM public.conciliaciones_detalle d
    WHERE d.conciliacion_id = v.conciliacion_id AND d.junta_id = v.junta_id AND d.tipo_linea = 'saldo_inicial'
  ), '[]'::json) AS cuentas,
  v.total_debe::text AS "totalDebe",
  v.total_haber::text AS "totalHaber",
  v.saldo_final::text AS "saldoFinal",
  v.diferencia_total::text AS diferencia,
  u.primer_nombre AS "primerNombre",
  u.primer_apellido AS "primerApellido",
  to_char(v.generado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "generadoEn",
  v.estado,
  v.cambios_cantidad AS "cambiosCantidad",
  to_char(v.cambios_ultimo_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "cambiosUltimoEn",
  v.reemplazada_por::text AS "reemplazadaPor"`;

const FROM_ITEM = `
  FROM public.vw_conciliaciones v
  JOIN public.usuarios u ON u.usuario_id = v.generado_por AND u.junta_id = v.junta_id`;

function aItem(f: FilaItem): ItemHistorial {
  return {
    conciliacionId: f.conciliacionId,
    desde: f.desde,
    hasta: f.hasta,
    origen: f.cuentaId !== null ? { tipo: 'cuenta', cuentaId: f.cuentaId } : { tipo: 'banco', banco: f.banco as string },
    cuentas: f.cuentas,
    totalDebe: f.totalDebe,
    totalHaber: f.totalHaber,
    saldoFinal: f.saldoFinal,
    diferencia: f.diferencia,
    // No se guarda el rol con el que se generó; el actual no se presenta como si fuera aquel.
    generadoPor: { primerNombre: f.primerNombre, primerApellido: f.primerApellido, rol: null },
    generadoEn: f.generadoEn,
    estado: f.estado,
    cambiosPosteriores: f.cambiosCantidad > 0 && f.cambiosUltimoEn !== null
      ? { cantidad: f.cambiosCantidad, ultimoEn: f.cambiosUltimoEn }
      : null,
    reemplazadaPor: f.reemplazadaPor,
  };
}

async function existeConciliacion(tx: SecurityTx, juntaId: number, conciliacionId: BigIntTexto) {
  const filas = await tx.rows(
    'SELECT 1 FROM public.conciliaciones WHERE junta_id = $1 AND conciliacion_id = $2::bigint',
    [juntaId, conciliacionId]);
  if (filas.length === 0) throw new AppError('NOT_FOUND', 'Conciliación no encontrada');
}

export type FiltrosHistorial = {
  desde?: string;
  hasta?: string;
  cuentaId?: number;
  estado?: EstadoConciliacion;
  limit: number;
  offset: number;
};

export async function listarHistorial(tx: SecurityTx, juntaId: number, q: FiltrosHistorial) {
  const where = ['v.junta_id = $1'];
  const args: unknown[] = [juntaId];
  const add = (sql: string, value: unknown) => { args.push(value); where.push(sql.replace('?', `$${args.length}`)); };
  // El rango filtra conciliaciones cuyo periodo se superpone con [desde, hasta].
  if (q.desde) add('v.fecha_hasta >= ?::date', q.desde);
  if (q.hasta) add('v.fecha_desde <= ?::date', q.hasta);
  if (q.cuentaId !== undefined) add('? = ANY(v.cuenta_ids)', q.cuentaId);
  if (q.estado) add('v.estado = ?', q.estado);
  const condicion = where.join(' AND ');

  const [conteo] = await tx.rows<{ total: number }>(
    `SELECT count(*)::integer AS total FROM public.vw_conciliaciones v WHERE ${condicion}`, args);
  const filas = await tx.rows<FilaItem>(
    `SELECT ${COLUMNAS_ITEM} ${FROM_ITEM} WHERE ${condicion}
     ORDER BY v.fecha_hasta DESC, v.generado_en DESC, v.conciliacion_id DESC
     LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
    [...args, q.limit, q.offset]);
  return { items: filas.map(aItem), total: conteo?.total ?? 0 };
}

// Resumen de toda la junta, independiente de los filtros del historial. Cuenta solo versiones no reemplazadas:
// la vista deja una sola por origen y periodo, y los meses se cuentan sin repetir.
export async function obtenerResumenHistorial(tx: SecurityTx, juntaId: number): Promise<ResumenHistorial> {
  const [resumen] = await tx.rows<ResumenHistorial>(
    `WITH vigentes AS (
       SELECT fecha_desde, fecha_hasta, diferencia_total, estado
       FROM public.vw_conciliaciones
       WHERE junta_id = $1 AND reemplazada_por IS NULL
     ),
     meses AS (
       SELECT DISTINCT m::date AS mes
       FROM vigentes,
            generate_series(date_trunc('month', fecha_desde::timestamp), date_trunc('month', fecha_hasta::timestamp), interval '1 month') m
     ),
     rango AS (SELECT min(mes) AS primero, max(mes) AS ultimo FROM meses)
     SELECT
       (SELECT max(fecha_hasta)::text FROM vigentes) AS "ultimoCierre",
       (SELECT count(*)::integer FROM meses) AS "mesesConciliados",
       COALESCE((
         SELECT array_agg(to_char(g, 'YYYY-MM') ORDER BY g)
         FROM rango, generate_series(rango.primero::timestamp, rango.ultimo::timestamp, interval '1 month') g
         WHERE g::date NOT IN (SELECT mes FROM meses)
       ), '{}') AS "mesesConHuecos",
       COALESCE((SELECT sum(diferencia_total) FROM vigentes), 0)::numeric(14, 2)::text AS "diferenciaAcumulada",
       (SELECT count(*)::integer FROM vigentes WHERE estado = 'desactualizada') AS "porRevisar"`,
    [juntaId]);
  return resumen!;
}

export const obtenerCabecera: ObtenerCabecera = async (tx, juntaId, conciliacionId) => {
  const [fila] = await tx.rows<FilaItem>(
    `SELECT ${COLUMNAS_ITEM} ${FROM_ITEM} WHERE v.junta_id = $1 AND v.conciliacion_id = $2::bigint`,
    [juntaId, conciliacionId]);
  if (!fila) throw new AppError('NOT_FOUND', 'Conciliación no encontrada');

  const cuentas = await tx.rows<CuentaConciliada>(
    `SELECT p.cuenta_id AS "cuentaId", d.banco, d.cuenta,
            p.saldo_inicial::text AS "saldoInicial", p.total_debe::text AS "totalDebe",
            p.total_haber::text AS "totalHaber", p.saldo_final::text AS "saldoFinal",
            p.saldo_real::text AS "saldoReal", p.diferencia::text AS diferencia, p.nota
     FROM public.vw_conciliaciones_por_cuenta p
     JOIN public.conciliaciones_detalle d
       ON d.conciliacion_id = p.conciliacion_id AND d.cuenta_id = p.cuenta_id AND d.tipo_linea = 'saldo_inicial'
     WHERE p.junta_id = $1 AND p.conciliacion_id = $2::bigint
     ORDER BY p.cuenta_id`,
    [juntaId, conciliacionId]);
  return { ...aItem(fila), cuentas };
};

export type FiltrosDetalle = { cuentaId?: number; limit: number; offset: number };

export async function listarDetalle(tx: SecurityTx, juntaId: number, conciliacionId: BigIntTexto, q: FiltrosDetalle) {
  await existeConciliacion(tx, juntaId, conciliacionId);
  const args: unknown[] = [juntaId, conciliacionId];
  let condicion = 'd.junta_id = $1 AND d.conciliacion_id = $2::bigint';
  if (q.cuentaId !== undefined) { args.push(q.cuentaId); condicion += ` AND d.cuenta_id = $${args.length}`; }

  const [conteo] = await tx.rows<{ total: number }>(
    `SELECT count(*)::integer AS total FROM public.conciliaciones_detalle d WHERE ${condicion}`, args);
  const items = await tx.rows<LineaDetalle>(
    `SELECT d.linea, d.tipo_linea AS "tipoLinea", d.cuenta_id AS "cuentaId", d.banco, d.cuenta,
            d.fecha::text AS fecha, d.concepto, d.debe::text AS debe, d.haber::text AS haber, d.saldo::text AS saldo,
            d.movimiento_id::text AS "movimientoId", c.nombre AS categoria
     FROM public.conciliaciones_detalle d
     LEFT JOIN public.categorias_financieras c ON c.categoria_id = d.categoria_id
     WHERE ${condicion}
     ORDER BY d.linea
     LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
    [...args, q.limit, q.offset]);
  return { items, total: conteo?.total ?? 0 };
}
