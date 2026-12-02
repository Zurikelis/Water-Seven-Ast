import type { DevelopmentDatabase } from '../scripts/development-fixture.js';
import { USUARIO_FIXTURE, type Categoria } from './finanzas-fixture.js';

/** Usuario de la junta 2 en seedDevelopmentFixture (demo.admin_b). */
export const USUARIO_JUNTA_2 = 4;
/** Usuario de la junta 3 en seedDevelopmentFixture (demo.junta_inactiva). */
export const USUARIO_JUNTA_3 = 6;

export async function crearCuentaBanco(db: DevelopmentDatabase, o: { juntaId: number; banco?: string; alias?: string; saldoInicial?: string }): Promise<number> {
  return (await db.query<{ id: number }>(
    `INSERT INTO cuentas_bancarias(junta_id,tipo,banco,numero_cuenta,alias,saldo_inicial)
     VALUES($1,'ahorro',$2,lpad((floor(random()*1e9))::bigint::text,10,'0'),$3,$4::numeric) RETURNING cuenta_id AS id`,
    [o.juntaId, o.banco ?? 'Banco de prueba', o.alias ?? 'Cuenta de prueba', o.saldoInicial ?? '0'])).rows[0]!.id;
}

/** Inserta un movimiento registrado y devuelve su id como texto (bigint). */
export async function crearMovimiento(db: DevelopmentDatabase, o: { cuentaId: number; categoria: Categoria; fecha: string; monto: string; usuarioId?: number }): Promise<string> {
  return (await db.query<{ id: string }>(
    `INSERT INTO movimientos(categoria_id,cuenta_id,fecha,monto,descripcion,estado,usuario_id)
     SELECT categoria_id,$1,$2::date,$3::numeric,'Movimiento de prueba','registrado',$4 FROM categorias_financieras WHERE nombre=$5
     RETURNING movimiento_id::text AS id`,
    [o.cuentaId, o.fecha, o.monto, o.usuarioId ?? USUARIO_FIXTURE, o.categoria])).rows[0]!.id;
}

/**
 * Conciliación de una cuenta escrita directamente en las tablas 026 (el SQL 028 aún no está en la referencia).
 * Los movimientos dados se crean y se incluyen como líneas; los totales y saldos se calculan en SQL numeric.
 * Con origen 'banco' la cabecera queda sin cuenta_id y con el banco de la cuenta, como una conciliación por banco.
 */
export async function crearConciliacion(db: DevelopmentDatabase, o: {
  juntaId: number;
  cuentaId: number;
  origen?: 'cuenta' | 'banco';
  desde: string;
  hasta: string;
  saldoInicial?: string;
  movimientos?: { fecha: string; categoria: Categoria; monto: string }[];
  saldoReal?: string;
  nota?: string | null;
  generadoPor?: number;
}): Promise<string> {
  const usuarioId = o.generadoPor ?? USUARIO_FIXTURE;
  const saldoInicial = o.saldoInicial ?? '0.00';
  const movs = o.movimientos ?? [];
  const ids: string[] = [];
  for (const m of movs) ids.push(await crearMovimiento(db, { cuentaId: o.cuentaId, ...m, usuarioId }));

  const lineas = `SELECT x.ord, m.movimiento_id, m.categoria_id, m.fecha, m.descripcion,
      CASE WHEN c.tipo = 'ingreso' THEN m.monto ELSE 0 END AS debe,
      CASE WHEN c.tipo = 'egreso' THEN m.monto ELSE 0 END AS haber
    FROM unnest($1::bigint[]) WITH ORDINALITY x(id, ord)
    JOIN movimientos m ON m.movimiento_id = x.id
    JOIN categorias_financieras c ON c.categoria_id = m.categoria_id`;

  const conciliacionId = (await db.query<{ id: string }>(
    `WITH l AS (${lineas}),
     t AS (SELECT greatest($2::numeric, 0) + COALESCE(sum(l.debe), 0) AS debe,
                  greatest(-$2::numeric, 0) + COALESCE(sum(l.haber), 0) AS haber FROM l)
     INSERT INTO conciliaciones(junta_id,cuenta_id,banco,cuenta,fecha_desde,fecha_hasta,saldo_inicial,total_debe,total_haber,saldo_final,generado_por)
     SELECT $3::integer, CASE WHEN $8 = 'banco' THEN NULL ELSE cb.cuenta_id END, cb.banco,
            CASE WHEN $8 = 'banco' THEN NULL ELSE cb.alias END,
            $4::date, $5::date, $2::numeric, t.debe, t.haber, t.debe - t.haber, $6::integer
     FROM cuentas_bancarias cb, t WHERE cb.cuenta_id = $7
     RETURNING conciliacion_id::text AS id`,
    [ids, saldoInicial, o.juntaId, o.desde, o.hasta, usuarioId, o.cuentaId, o.origen ?? 'cuenta'])).rows[0]!.id;

  await db.query(
    `WITH l AS (${lineas})
     INSERT INTO conciliaciones_detalle(conciliacion_id,junta_id,linea,tipo_linea,cuenta_id,banco,cuenta,fecha,concepto,debe,haber,saldo,movimiento_id,categoria_id)
     SELECT $3::bigint, $4::integer, 1, 'saldo_inicial', cb.cuenta_id, cb.banco, cb.alias, $5::date, 'Saldo inicial',
            greatest($2::numeric, 0), greatest(-$2::numeric, 0), $2::numeric, NULL, NULL
     FROM cuentas_bancarias cb WHERE cb.cuenta_id = $6
     UNION ALL
     SELECT $3::bigint, $4::integer, 1 + l.ord::integer, 'movimiento', cb.cuenta_id, cb.banco, cb.alias, l.fecha, l.descripcion,
            l.debe, l.haber, $2::numeric + sum(l.debe - l.haber) OVER (ORDER BY l.ord), l.movimiento_id, l.categoria_id
     FROM l, cuentas_bancarias cb WHERE cb.cuenta_id = $6`,
    [ids, saldoInicial, conciliacionId, o.juntaId, o.desde, o.cuentaId]);

  if (o.saldoReal !== undefined) {
    await db.query(
      `INSERT INTO conciliaciones_saldos_reales(conciliacion_id,junta_id,cuenta_id,saldo_libro,saldo_real,nota)
       SELECT conciliacion_id, junta_id, $2::integer, saldo_final, $3::numeric, $4 FROM conciliaciones WHERE conciliacion_id = $1::bigint`,
      [conciliacionId, o.cuentaId, o.saldoReal, o.nota ?? null]);
  }
  return conciliacionId;
}
