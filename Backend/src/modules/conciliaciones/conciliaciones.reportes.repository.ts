import { AppError } from '../../errors/app-error.js';
import type { SecurityTx } from '../../security/repository.js';
import type { CategoriaReporte, CuentaAlCierre, IndicadoresReporte, MesReporte } from './conciliaciones.schema.js';

// Parte del reporte anual que sale de las conciliaciones (tablas 026). Recaudación, cobertura y existencia de
// cuentas dependen de vw_recaudacion_mensual* y fn_cuentas_del_mes (028) y se agregan con la referencia sincronizada.
// Solo cuentan las líneas de versiones no reemplazadas; cada movimiento se suma una vez aunque aparezca en una
// conciliación por cuenta y en otra por banco. Todo el dinero se calcula en SQL numeric y sale como texto.

export type MesConciliado = Pick<MesReporte,
  'mes' | 'estadoMes' | 'saldoInicial' | 'ingresos' | 'egresos' | 'resultado' | 'saldoFinal'>;
export type CuentaConciliadaAlCierre = Omit<CuentaAlCierre, 'existencia' | 'motivo'>;

const VIGENTES = `
  vigentes AS (
    SELECT c.conciliacion_id, c.fecha_desde, c.fecha_hasta
    FROM public.conciliaciones c
    JOIN public.vw_conciliaciones_vigencia v ON v.conciliacion_id = c.conciliacion_id
    WHERE c.junta_id = $1 AND v.reemplazada_por IS NULL
  ),
  lineas AS (
    SELECT d.conciliacion_id, d.cuenta_id, d.fecha, d.linea, d.tipo_linea, d.debe, d.haber, d.saldo,
           d.movimiento_id, d.categoria_id
    FROM public.conciliaciones_detalle d
    JOIN vigentes USING (conciliacion_id)
    WHERE d.junta_id = $1
  ),
  movs AS (
    SELECT DISTINCT ON (movimiento_id) movimiento_id, fecha, debe, haber, categoria_id
    FROM lineas
    WHERE tipo_linea = 'movimiento'
    ORDER BY movimiento_id, conciliacion_id DESC
  )`;

/** Año del reporte: por defecto el de fn_hoy(); un año futuro es inválido. */
export async function resolverAnio(tx: SecurityTx, anio?: number): Promise<number> {
  const [hoy] = await tx.rows<{ anio: number }>('SELECT extract(year FROM public.fn_hoy())::integer AS anio');
  const actual = hoy!.anio;
  if (anio !== undefined && anio > actual) throw new AppError('VALIDATION_ERROR', 'El año del reporte no puede ser futuro');
  return anio ?? actual;
}

/**
 * Doce meses del año. Sin conciliación vigente que cubra el mes, los importes van en null.
 * Saldo inicial y final se toman, por cuenta, de la última línea anterior al mes y de la última del mes.
 */
export async function listarMesesConciliados(tx: SecurityTx, juntaId: number, anio: number): Promise<MesConciliado[]> {
  return tx.rows<MesConciliado>(
    `WITH ${VIGENTES},
     meses AS (
       SELECT g::date AS inicio, (g + interval '1 month' - interval '1 day')::date AS fin
       FROM generate_series(make_date($2, 1, 1)::timestamp, make_date($2, 12, 1)::timestamp, interval '1 month') g
     )
     SELECT to_char(m.inicio, 'YYYY-MM') AS mes,
            CASE WHEN m.inicio > public.fn_hoy() THEN 'futuro'
                 WHEN m.fin < public.fn_hoy() THEN 'terminado'
                 ELSE 'en_curso' END AS "estadoMes",
            t.saldo_inicial::numeric(14, 2)::text AS "saldoInicial",
            t.ingresos::numeric(14, 2)::text AS ingresos,
            t.egresos::numeric(14, 2)::text AS egresos,
            (t.ingresos - t.egresos)::numeric(14, 2)::text AS resultado,
            t.saldo_final::numeric(14, 2)::text AS "saldoFinal"
     FROM meses m
     LEFT JOIN LATERAL (
       SELECT
         (SELECT sum(p.saldo) FROM (
            SELECT DISTINCT ON (l.cuenta_id) l.saldo
            FROM lineas l JOIN vigentes v USING (conciliacion_id)
            WHERE v.fecha_desde <= m.fin AND v.fecha_hasta >= m.inicio
              AND (l.fecha < m.inicio OR (l.tipo_linea = 'saldo_inicial' AND l.fecha = m.inicio))
            ORDER BY l.cuenta_id, l.fecha DESC, l.linea DESC, l.conciliacion_id DESC) p) AS saldo_inicial,
         (SELECT sum(p.saldo) FROM (
            SELECT DISTINCT ON (l.cuenta_id) l.saldo
            FROM lineas l JOIN vigentes v USING (conciliacion_id)
            WHERE v.fecha_desde <= m.fin AND v.fecha_hasta >= m.inicio AND l.fecha <= m.fin
            ORDER BY l.cuenta_id, l.fecha DESC, l.linea DESC, l.conciliacion_id DESC) p) AS saldo_final,
         COALESCE((SELECT sum(debe) FROM movs WHERE fecha BETWEEN m.inicio AND m.fin), 0) AS ingresos,
         COALESCE((SELECT sum(haber) FROM movs WHERE fecha BETWEEN m.inicio AND m.fin), 0) AS egresos
       WHERE EXISTS (SELECT 1 FROM vigentes v WHERE v.fecha_desde <= m.fin AND v.fecha_hasta >= m.inicio)
     ) t ON true
     ORDER BY m.inicio`,
    [juntaId, anio]);
}

/** Montos del año por categoría; el porcentaje es la parte de su tipo (ingreso o egreso). */
export async function listarCategoriasDelAnio(tx: SecurityTx, juntaId: number, anio: number): Promise<CategoriaReporte[]> {
  return tx.rows<CategoriaReporte>(
    `WITH ${VIGENTES},
     totales AS (
       SELECT cf.nombre AS categoria, cf.tipo, sum(mv.debe + mv.haber) AS monto
       FROM movs mv
       JOIN public.categorias_financieras cf ON cf.categoria_id = mv.categoria_id
       WHERE mv.fecha BETWEEN make_date($2, 1, 1) AND make_date($2, 12, 31)
       GROUP BY cf.nombre, cf.tipo
     )
     SELECT categoria, tipo, monto::text AS monto,
            round(monto * 100 / sum(monto) OVER (PARTITION BY tipo), 2)::text AS porcentaje
     FROM totales
     ORDER BY tipo, monto DESC, categoria`,
    [juntaId, anio]);
}

/** Por cuenta, la última conciliación vigente que cierra dentro del año. */
export async function listarCuentasAlCierre(tx: SecurityTx, juntaId: number, anio: number): Promise<CuentaConciliadaAlCierre[]> {
  return tx.rows<CuentaConciliadaAlCierre>(
    `SELECT DISTINCT ON (p.cuenta_id)
            p.cuenta_id AS "cuentaId", d.banco, d.cuenta,
            p.saldo_final::text AS "saldoLibro", p.saldo_real::text AS "saldoReal", p.diferencia::text AS diferencia
     FROM public.vw_conciliaciones_por_cuenta p
     JOIN public.conciliaciones c ON c.conciliacion_id = p.conciliacion_id
     JOIN public.vw_conciliaciones_vigencia v ON v.conciliacion_id = p.conciliacion_id
     JOIN public.conciliaciones_detalle d
       ON d.conciliacion_id = p.conciliacion_id AND d.cuenta_id = p.cuenta_id AND d.tipo_linea = 'saldo_inicial'
     WHERE p.junta_id = $1 AND v.reemplazada_por IS NULL AND c.fecha_hasta <= make_date($2, 12, 31)
       AND c.fecha_hasta >= make_date($2, 1, 1)
     ORDER BY p.cuenta_id, c.fecha_hasta DESC, p.conciliacion_id DESC`,
    [juntaId, anio]);
}

// ==========================================
// Parte 028: vw_recaudacion_mensual y fn_cuentas_del_mes (tipos leídos del catálogo de development).
// Sin prueba de integración hasta sincronizar la referencia 028.
// ==========================================

export type MesRecaudacionYCobertura = Pick<MesReporte,
  'mes' | 'emitido' | 'cobrado' | 'pendienteVerificar' | 'recaudacionPorcentaje' | 'porCobrar' | 'porCobrarCausa' | 'cobertura'>;

/**
 * Cobertura de un mes terminado (documento de coordinación, B3 regla 5): toda cuenta que existía debe tener
 * conciliación vigente en todos los días del mes. Una cuenta de existencia desconocida lo vuelve no verificable.
 */
export async function listarRecaudacionYCobertura(tx: SecurityTx, juntaId: number, anio: number): Promise<MesRecaudacionYCobertura[]> {
  const filas = await tx.rows<Omit<MesRecaudacionYCobertura, 'cobertura'> & { coberturaEstado: MesReporte['cobertura']['estado']; coberturaCausa: string | null }>(
    `WITH meses AS (
       SELECT g::date AS inicio, (g + interval '1 month' - interval '1 day')::date AS fin
       FROM generate_series(make_date($2, 1, 1)::timestamp, make_date($2, 12, 1)::timestamp, interval '1 month') g
     ),
     vigentes AS (
       SELECT vc.conciliacion_id, vc.fecha_desde, vc.fecha_hasta, vc.estado
       FROM public.vw_conciliaciones vc
       WHERE vc.junta_id = $1 AND vc.reemplazada_por IS NULL
     )
     SELECT to_char(m.inicio, 'YYYY-MM') AS mes,
            r.emitido::numeric(14, 2)::text AS emitido,
            r.cobrado::numeric(14, 2)::text AS cobrado,
            r.pendiente_verificar::numeric(14, 2)::text AS "pendienteVerificar",
            round(r.cobrado * 100 / NULLIF(r.emitido, 0), 2)::text AS "recaudacionPorcentaje",
            r.por_cobrar_al_cierre::numeric(14, 2)::text AS "porCobrar",
            r.por_cobrar_causa AS "porCobrarCausa",
            CASE WHEN m.fin >= public.fn_hoy() THEN 'incompleta'
                 WHEN k.desconocidas > 0 THEN 'no_verificable'
                 WHEN k.sin_cubrir THEN 'incompleta'
                 WHEN k.desactualizada THEN 'desactualizada'
                 ELSE 'completa' END AS "coberturaEstado",
            CASE WHEN m.inicio > public.fn_hoy() THEN 'mes_futuro'
                 WHEN m.fin >= public.fn_hoy() THEN 'mes_en_curso'
                 WHEN k.desconocidas > 0 THEN 'cuentas_de_existencia_desconocida'
                 WHEN k.sin_cubrir THEN 'dias_sin_conciliar'
                 WHEN k.desactualizada THEN 'conciliacion_desactualizada' END AS "coberturaCausa"
     FROM meses m
     LEFT JOIN public.vw_recaudacion_mensual r ON r.junta_id = $1 AND r.mes = m.inicio
     CROSS JOIN LATERAL (
       SELECT
         (SELECT count(*) FROM public.fn_cuentas_del_mes($1, m.inicio) cm WHERE cm.existencia = 'desconocida')::integer AS desconocidas,
         EXISTS (
           SELECT 1
           FROM public.fn_cuentas_del_mes($1, m.inicio) cm
           CROSS JOIN generate_series(m.inicio::timestamp, m.fin::timestamp, interval '1 day') d
           WHERE cm.existencia = 'existia' AND NOT EXISTS (
             SELECT 1 FROM vigentes v
             JOIN public.conciliaciones_detalle dd
               ON dd.conciliacion_id = v.conciliacion_id AND dd.cuenta_id = cm.cuenta_id AND dd.tipo_linea = 'saldo_inicial'
             WHERE d::date BETWEEN v.fecha_desde AND v.fecha_hasta)
         ) AS sin_cubrir,
         EXISTS (
           SELECT 1 FROM vigentes v
           WHERE v.estado = 'desactualizada' AND v.fecha_desde <= m.fin AND v.fecha_hasta >= m.inicio
         ) AS desactualizada
     ) k
     ORDER BY m.inicio`,
    [juntaId, anio]);
  return filas.map(({ coberturaEstado, coberturaCausa, ...f }) => ({ ...f, cobertura: { estado: coberturaEstado, causa: coberturaCausa } }));
}

/** Existencia de cada cuenta en el mes de corte del año: diciembre, o el mes de fn_hoy() si el año está en curso. */
export async function listarExistenciasAlCierre(tx: SecurityTx, juntaId: number, anio: number) {
  return tx.rows<{ cuentaId: number; banco: string; cuenta: string; existencia: CuentaAlCierre['existencia']; motivo: string | null }>(
    `SELECT cm.cuenta_id AS "cuentaId", coalesce(cm.banco, '') AS banco, coalesce(cm.cuenta, '') AS cuenta,
            cm.existencia, cm.motivo
     FROM public.fn_cuentas_del_mes($1, LEAST(make_date($2, 12, 1), date_trunc('month', public.fn_hoy())::date)) cm`,
    [juntaId, anio]);
}

type MesParaIndicadores = Pick<MesReporte, 'mes' | 'estadoMes' | 'ingresos' | 'egresos' | 'saldoFinal' | 'emitido' | 'cobrado' | 'cobertura'>;

/**
 * Indicadores (documento de coordinación, B3 regla 7; fórmulas aprobadas por Astrid el 2026-11-23).
 * Solo entran los meses terminados, con cobertura completa y con conciliación. Margen y recaudación son
 * porcentajes; los meses de gasto cubiertos usan el saldo final del último mes elegible. Todo en SQL numeric.
 */
export async function calcularIndicadores(tx: SecurityTx, juntaId: number, serie: MesParaIndicadores[]): Promise<IndicadoresReporte> {
  const elegibles = serie.filter(m => m.estadoMes === 'terminado' && m.cobertura.estado === 'completa' && m.ingresos !== null);
  const recaudacionCompleta = elegibles.every(m => m.emitido !== null && m.cobrado !== null);
  if (elegibles.length === 0) {
    const sinMeses = { valor: null, causa: 'sin_meses_con_cobertura_completa' };
    return { margenAnual: sinMeses, mesesDeGastoCubiertos: sinMeses, recaudacionAnual: sinMeses, mayorGasto: null };
  }

  const [r] = await tx.rows<{ margen: string | null; recaudacion: string | null; meses: string | null }>(
    `SELECT CASE WHEN sum(ingresos) = 0 THEN NULL ELSE round((sum(ingresos) - sum(egresos)) * 100 / sum(ingresos), 2)::text END AS margen,
            CASE WHEN COALESCE(sum(emitido), 0) = 0 THEN NULL ELSE round(sum(cobrado) * 100 / sum(emitido), 2)::text END AS recaudacion,
            CASE WHEN avg(egresos) = 0 THEN NULL ELSE round($5::numeric / avg(egresos), 2)::text END AS meses
     FROM unnest($1::numeric[], $2::numeric[], $3::numeric[], $4::numeric[]) AS t(ingresos, egresos, cobrado, emitido)`,
    [elegibles.map(m => m.ingresos), elegibles.map(m => m.egresos), elegibles.map(m => m.cobrado), elegibles.map(m => m.emitido),
      elegibles.at(-1)!.saldoFinal]);

  const [mayor] = await tx.rows<{ categoria: string; monto: string }>(
    `WITH ${VIGENTES}
     SELECT cf.nombre AS categoria, sum(mv.haber)::numeric(14, 2)::text AS monto
     FROM movs mv
     JOIN public.categorias_financieras cf ON cf.categoria_id = mv.categoria_id
     WHERE cf.tipo = 'egreso' AND to_char(mv.fecha, 'YYYY-MM') = ANY($2::text[])
     GROUP BY cf.nombre
     ORDER BY sum(mv.haber) DESC, cf.nombre
     LIMIT 1`,
    [juntaId, elegibles.map(m => m.mes)]);

  return {
    margenAnual: { valor: r!.margen, causa: r!.margen === null ? 'ingresos_en_cero' : null },
    recaudacionAnual: !recaudacionCompleta
      ? { valor: null, causa: 'recaudacion_incompleta' }
      : { valor: r!.recaudacion, causa: r!.recaudacion === null ? 'emitido_en_cero_o_sin_dato' : null },
    mesesDeGastoCubiertos: { valor: r!.meses, causa: r!.meses === null ? 'egresos_en_cero' : null },
    mayorGasto: mayor ?? null,
  };
}

export async function obtenerReporte(tx: SecurityTx, juntaId: number, anioPedido?: number) {
  const anio = await resolverAnio(tx, anioPedido);
  const meses = await listarMesesConciliados(tx, juntaId, anio);
  const recaudacion = new Map((await listarRecaudacionYCobertura(tx, juntaId, anio)).map(r => [r.mes, r]));
  const porCategoria = await listarCategoriasDelAnio(tx, juntaId, anio);
  const existencias = new Map((await listarExistenciasAlCierre(tx, juntaId, anio)).map(e => [e.cuentaId, e]));
  const cuentas = await listarCuentasAlCierre(tx, juntaId, anio);
  const saldos = new Map(cuentas.map(c => [c.cuentaId, c]));
  const cuentaIds = [...new Set([...existencias.keys(), ...saldos.keys()])].sort((a, b) => a - b);

  const serieMensual = meses.map(m => ({ ...m, ...recaudacion.get(m.mes)! }));

  return {
    anio,
    serieMensual,
    porCategoria,
    indicadores: await calcularIndicadores(tx, juntaId, serieMensual),
    // Sin dato de existencia no se afirma que la cuenta existía.
    cuentasAlCierre: cuentaIds.map(cuentaId => {
      const c = saldos.get(cuentaId);
      const e = existencias.get(cuentaId);
      return {
        cuentaId, banco: c?.banco ?? e?.banco ?? '', cuenta: c?.cuenta ?? e?.cuenta ?? '',
        saldoLibro: c?.saldoLibro ?? null, saldoReal: c?.saldoReal ?? null, diferencia: c?.diferencia ?? null,
        existencia: e?.existencia ?? 'desconocida', motivo: e?.motivo ?? 'sin_dato_de_existencia',
      };
    }),
  };
}
