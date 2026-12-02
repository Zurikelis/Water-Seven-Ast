import type { SecurityTx } from '../../security/repository.js';
import type {
  PagoPorVerificar, PreviaCuenta, ProblemaConciliacion,
} from './conciliaciones.schema.js';

// Lee fn_conciliacion_previa y fn_conciliacion_problemas (028). Tipos leídos del catálogo de development;
// la prueba de integración espera la referencia 028 sincronizada (guía §7 Paso 3).
// Los casts dejan dinero, ids bigint y fechas como texto antes de llegar a JS.

export type FiltrosPrevia = {
  desde: string;
  hasta: string;
  tipoOrigen: 'cuenta' | 'banco';
  cuentaId?: number;
  banco?: string;
};

type FilaPrevia = Omit<PreviaCuenta, 'ultimaConciliacion'> & {
  ultimaConciliacionId: string | null;
  ultimaHasta: string | null;
};

type FilaProblema = Omit<ProblemaConciliacion, 'cuenta'>;

export async function obtenerPrevia(tx: SecurityTx, juntaId: number, q: FiltrosPrevia) {
  const cuentaId = q.tipoOrigen === 'cuenta' ? q.cuentaId ?? null : null;
  const banco = q.tipoOrigen === 'banco' ? q.banco ?? null : null;
  const args = [juntaId, q.desde, q.hasta, cuentaId, banco];

  const filas = await tx.rows<FilaPrevia>(
    `SELECT p.cuenta_id AS "cuentaId", p.banco, p.cuenta, p.activa,
            p.saldo_inicial::numeric(14, 2)::text AS "saldoInicial", p.primera, p.arrastre_ok AS "arrastreOk", p.motivo,
            p.ultima_conciliacion_id::text AS "ultimaConciliacionId", p.ultima_hasta::text AS "ultimaHasta",
            p.siguiente_desde::text AS "siguienteDesde", p.reemplazable_id::text AS "reemplazableId",
            p.ingresos::numeric(14, 2)::text AS ingresos, p.egresos::numeric(14, 2)::text AS egresos,
            p.saldo_final::numeric(14, 2)::text AS "saldoFinal",
            p.num_movimientos AS movimientos, p.pagos_pendientes AS "pagosPendientes",
            p.alerta_inactiva_con_saldo AS "alertaInactivaConSaldo"
     FROM public.fn_conciliacion_previa($1::integer, $2::date, $3::date, $4::integer, $5::varchar) p
     ORDER BY p.cuenta_id`,
    args);

  const problemas = await tx.rows<FilaProblema>(
    `SELECT x.movimiento_id::text AS "movimientoId", x.pago_id::text AS "pagoId", x.fecha::text AS fecha,
            x.concepto, x.cuenta_id AS "cuentaId", x.monto::numeric(14, 2)::text AS monto, x.problema, x.bloquea
     FROM public.fn_conciliacion_problemas($1::integer, $2::date, $3::date, $4::integer, $5::varchar) x
     ORDER BY x.fecha NULLS LAST, x.cuenta_id`,
    args);

  const cuentas: PreviaCuenta[] = filas.map(({ ultimaConciliacionId, ultimaHasta, ...f }) => ({
    ...f,
    ultimaConciliacion: ultimaConciliacionId !== null && ultimaHasta !== null
      ? { id: ultimaConciliacionId, hasta: ultimaHasta }
      : null,
  }));

  // fn_conciliacion_problemas solo devuelve cuenta_id; el nombre sale de la propia previa o de cuentas_bancarias.
  const nombres = await nombresDeCuentas(tx, juntaId, filas, problemas);
  const motivos = [...new Set(filas.filter(f => f.activa).map(f => f.motivo).filter((m): m is string => m !== null))];

  return {
    periodo: { valido: motivos.length === 0, motivo: motivos.length > 0 ? motivos.join('; ') : null },
    cuentas,
    pagosPorVerificar: await pagosPorVerificar(tx, juntaId, problemas),
    problemas: problemas.map(p => ({ ...p, cuenta: nombres.get(p.cuentaId) ?? '' })),
  };
}

// La previa 028 incluye las cuentas inactivas del banco con saldo como filas informativas.
async function nombresDeCuentas(tx: SecurityTx, juntaId: number, filas: FilaPrevia[], problemas: FilaProblema[]) {
  const nombres = new Map(filas.map(f => [f.cuentaId, f.cuenta]));
  const faltantes = [...new Set(problemas.map(p => p.cuentaId).filter(id => !nombres.has(id)))];
  if (faltantes.length > 0) {
    const extra = await tx.rows<{ cuentaId: number; cuenta: string }>(
      `SELECT cuenta_id AS "cuentaId", coalesce(numero_cuenta, alias, '') AS cuenta
       FROM public.cuentas_bancarias WHERE junta_id = $1 AND cuenta_id = ANY($2::integer[])`,
      [juntaId, faltantes]);
    for (const e of extra) nombres.set(e.cuentaId, e.cuenta);
  }
  return nombres;
}

// Los pagos pendientes de verificar son los problemas 'pago_pendiente', los únicos que bloquean.
async function pagosPorVerificar(tx: SecurityTx, juntaId: number, problemas: FilaProblema[]): Promise<PagoPorVerificar[]> {
  const ids = [...new Set(problemas.filter(p => p.bloquea && p.pagoId !== null).map(p => p.pagoId as string))];
  if (ids.length === 0) return [];
  return tx.rows<PagoPorVerificar>(
    `SELECT p.pago_id::text AS "pagoId", p.numero_recibo AS "numeroRecibo", p.fecha_pago::text AS fecha,
            concat_ws(' ', ab.primer_nombre, ab.segundo_nombre, ab.primer_apellido, ab.segundo_apellido) AS abonado,
            p.metodo, p.total::text AS monto
     FROM public.pagos p
     JOIN public.conexiones co ON co.conexion_id = p.conexion_id AND co.junta_id = p.junta_id
     JOIN public.abonados ab ON ab.abonado_id = co.abonado_id AND ab.junta_id = p.junta_id
     WHERE p.junta_id = $1 AND p.pago_id = ANY($2::bigint[])
     ORDER BY p.fecha_pago, p.pago_id`,
    [juntaId, ids]);
}
