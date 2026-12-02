import type { SqlConnection } from '../../security/repository.js';
import { AppError } from '../../errors/app-error.js';
import type {
  CreateCategoriaInput,
  UpdateCategoriaInput,
  CreateCuentaInput,
  UpdateCuentaInput,
  CreateGastoManualInput,
  QueryMovimientosInput,
  CreateSaldoBancarioInput,
  QuerySaldosInput,
  Cuenta,
  Movimiento,
  MovimientosRespuesta,
  SaldoBancario,
  ConciliacionItem,
  Categoria,
  Mapeo,
  ResumenMensual,
  ResumenTrimestral,
  GastoCategoria,
  Recaudacion,
} from './finanzas.schema.js';

export class PostgresFinanzasRepository {
  constructor(private readonly pool: SqlConnection) {}

  // ==========================================
  // Categorías Financieras (Global)
  // ==========================================
  async listarCategorias(tipo?: string, estado?: string): Promise<Categoria[]> {
    const clauses: string[] = [];
    const values: unknown[] = [];

    if (tipo !== undefined) {
      values.push(tipo);
      clauses.push(`tipo = $${values.length}`);
    }
    if (estado !== undefined) {
      values.push(estado);
      clauses.push(`estado = $${values.length}`);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const sql = `SELECT categoria_id AS "categoriaId", nombre, tipo, estado
                 FROM public.categorias_financieras
                 ${where}
                 ORDER BY tipo, categoria_id`;
    return (await this.pool.query<Categoria>(sql, values)).rows;
  }

  async findCategoriaById(id: number): Promise<Categoria | null> {
    const sql = `SELECT categoria_id AS "categoriaId", nombre, tipo, estado
                 FROM public.categorias_financieras
                 WHERE categoria_id = $1`;
    return (await this.pool.query<Categoria>(sql, [id])).rows[0] ?? null;
  }

  async findCategoriaByNombreYTipo(nombre: string, tipo: string): Promise<Categoria | null> {
    const sql = `SELECT categoria_id AS "categoriaId", nombre, tipo, estado
                 FROM public.categorias_financieras
                 WHERE LOWER(nombre) = LOWER($1) AND tipo = $2`;
    return (await this.pool.query<Categoria>(sql, [nombre, tipo])).rows[0] ?? null;
  }

  async checkCategoriaEnMapeo(categoriaId: number): Promise<boolean> {
    const sql = `SELECT 1 FROM public.mapeo_cargo_categoria WHERE categoria_id = $1 LIMIT 1`;
    const res = await this.pool.query(sql, [categoriaId]);
    return res.rows.length > 0;
  }

  async crearCategoria(d: CreateCategoriaInput): Promise<Categoria> {
    const sql = `INSERT INTO public.categorias_financieras(nombre, tipo, estado)
                 VALUES ($1, $2, 'activo')
                 RETURNING categoria_id AS "categoriaId", nombre, tipo, estado`;
    return (await this.pool.query<Categoria>(sql, [d.nombre, d.tipo])).rows[0]!;
  }

  async actualizarCategoria(id: number, d: UpdateCategoriaInput): Promise<Categoria> {
    const sql = `UPDATE public.categorias_financieras
                 SET nombre = $2
                 WHERE categoria_id = $1
                 RETURNING categoria_id AS "categoriaId", nombre, tipo, estado`;
    const res = await this.pool.query<Categoria>(sql, [id, d.nombre]);
    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'La categoria financiera no existe');
    return res.rows[0];
  }

  async cambiarEstadoCategoria(id: number, activa: boolean): Promise<void> {
    const estado = activa ? 'activo' : 'inactivo';
    const sql = `UPDATE public.categorias_financieras
                 SET estado = $2
                 WHERE categoria_id = $1
                 RETURNING categoria_id`;
    const res = await this.pool.query(sql, [id, estado]);
    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'La categoria financiera no existe');
  }

  // ==========================================
  // Cuentas Bancarias y Cajas (Por Junta)
  // ==========================================
  async listarCuentas(juntaId: number, estado?: string): Promise<Cuenta[]> {
    const clauses: string[] = ['cb.junta_id = $1'];
    const values: unknown[] = [juntaId];

    if (estado !== undefined) {
      values.push(estado);
      clauses.push(`cb.estado = $${values.length}`);
    }

    const sql = `SELECT
                   cb.cuenta_id AS "cuentaId",
                   cb.banco,
                   cb.numero_cuenta AS "numeroCuenta",
                   cb.tipo,
                   cb.alias,
                   cb.estado,
                   to_char(cb.saldo_inicial, 'FM999999999990.00') AS "saldoInicial",
                   to_char(
                     cb.saldo_inicial + COALESCE(
                       (
                         SELECT SUM(CASE WHEN cf.tipo = 'ingreso' THEN m.monto ELSE -m.monto END)
                         FROM public.movimientos m
                         JOIN public.categorias_financieras cf ON cf.categoria_id = m.categoria_id
                         WHERE m.cuenta_id = cb.cuenta_id AND m.estado = 'registrado'
                       ), 0
                     ),
                     'FM999999999990.00'
                   ) AS "saldoCalculado"
                 FROM public.cuentas_bancarias cb
                 WHERE ${clauses.join(' AND ')}
                 ORDER BY cb.alias NULLS LAST, cb.cuenta_id`;
    return (await this.pool.query<Cuenta>(sql, values)).rows;
  }

  async findCuentaById(juntaId: number, cuentaId: number): Promise<Cuenta | null> {
    const sql = `SELECT
                   cb.cuenta_id AS "cuentaId",
                   cb.banco,
                   cb.numero_cuenta AS "numeroCuenta",
                   cb.tipo,
                   cb.alias,
                   cb.estado,
                   to_char(cb.saldo_inicial, 'FM999999999990.00') AS "saldoInicial",
                   to_char(
                     cb.saldo_inicial + COALESCE(
                       (
                         SELECT SUM(CASE WHEN cf.tipo = 'ingreso' THEN m.monto ELSE -m.monto END)
                         FROM public.movimientos m
                         JOIN public.categorias_financieras cf ON cf.categoria_id = m.categoria_id
                         WHERE m.cuenta_id = cb.cuenta_id AND m.estado = 'registrado'
                       ), 0
                     ),
                     'FM999999999990.00'
                   ) AS "saldoCalculado"
                 FROM public.cuentas_bancarias cb
                 WHERE cb.junta_id = $1 AND cb.cuenta_id = $2`;
    return (await this.pool.query<Cuenta>(sql, [juntaId, cuentaId])).rows[0] ?? null;
  }

  /** Nombres cortos de las cuentas de la junta (activas e inactivas). Toma un candado por junta para que dos altas simultáneas no pasen ambas la comprobación. */
  async aliasDeCuentas(juntaId: number): Promise<{ cuentaId: number; alias: string }[]> {
    await this.pool.query(`SELECT pg_advisory_xact_lock(hashtext('cuentas_alias:' || $1::text))`, [juntaId]);
    return (await this.pool.query<{ cuentaId: number; alias: string }>(
      `SELECT cuenta_id AS "cuentaId", alias FROM public.cuentas_bancarias WHERE junta_id = $1 AND alias IS NOT NULL ORDER BY cuenta_id`, [juntaId])).rows;
  }

  /**
   * Bloquea la fila de la cuenta y dice si su saldo alcanza para un egreso (la comparación se hace en SQL con numeric).
   * Con la fila bloqueada, dos gastos simultáneos de una caja no pueden dejarla en negativo entre los dos.
   */
  async saldoParaEgreso(juntaId: number, cuentaId: number, monto: string): Promise<{ saldo: string; alcanza: boolean } | null> {
    const sql = `WITH bloqueo AS (
                   SELECT cuenta_id, saldo_inicial FROM public.cuentas_bancarias WHERE junta_id = $1 AND cuenta_id = $2 FOR UPDATE
                 ), actual AS (
                   SELECT b.saldo_inicial + COALESCE((
                     SELECT SUM(CASE WHEN cf.tipo = 'ingreso' THEN m.monto ELSE -m.monto END)
                       FROM public.movimientos m JOIN public.categorias_financieras cf ON cf.categoria_id = m.categoria_id
                      WHERE m.cuenta_id = b.cuenta_id AND m.estado = 'registrado'), 0) AS saldo
                   FROM bloqueo b
                 )
                 SELECT to_char(saldo, 'FM999999999990.00') AS saldo, (saldo >= $3::numeric) AS alcanza FROM actual`;
    return (await this.pool.query<{ saldo: string; alcanza: boolean }>(sql, [juntaId, cuentaId, monto])).rows[0] ?? null;
  }

  async crearCuenta(juntaId: number, d: CreateCuentaInput): Promise<Cuenta> {
    const banco = d.tipo === 'caja' ? null : (d.banco ?? null);
    const numeroCuenta = d.tipo === 'caja' ? null : (d.numeroCuenta ?? null);
    const saldoInicial = d.saldoInicial ?? '0.00';

    // La fecha de apertura y de cierre las pone el trigger fn_cuentas_bancarias_control (día civil de Honduras).
    const sql = `INSERT INTO public.cuentas_bancarias(junta_id, alias, tipo, banco, numero_cuenta, saldo_inicial, estado)
                 VALUES ($1, $2, $3, $4, $5, $6::numeric, 'activo')
                 RETURNING cuenta_id AS "cuentaId"`;
    const res = await this.pool.query<{ cuentaId: number }>(sql, [
      juntaId,
      d.alias ?? null,
      d.tipo,
      banco,
      numeroCuenta,
      saldoInicial,
    ]);
    return (await this.findCuentaById(juntaId, res.rows[0]!.cuentaId))!;
  }

  async actualizarCuenta(juntaId: number, cuentaId: number, d: UpdateCuentaInput): Promise<Cuenta> {
    const entries = Object.entries(d).filter(([_, v]) => v !== undefined);
    if (!entries.length) throw new AppError('BAD_REQUEST', 'Indique al menos un cambio');

    const mapping: Record<string, string> = {
      alias: 'alias',
      banco: 'banco',
      numeroCuenta: 'numero_cuenta',
    };

    const setClauses: string[] = [];
    const values: unknown[] = [juntaId, cuentaId];

    for (const [k, v] of entries) {
      if (k in mapping) {
        values.push(v);
        setClauses.push(`${mapping[k]} = $${values.length}`);
      }
    }

    const sql = `UPDATE public.cuentas_bancarias
                 SET ${setClauses.join(', ')}
                 WHERE junta_id = $1 AND cuenta_id = $2
                 RETURNING cuenta_id`;
    const res = await this.pool.query(sql, values);
    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'La cuenta bancaria o caja no existe en esta junta');
    return (await this.findCuentaById(juntaId, cuentaId))!;
  }

  async cambiarEstadoCuenta(juntaId: number, cuentaId: number, activa: boolean): Promise<void> {
    const estado = activa ? 'activo' : 'inactivo';
    const sql = `UPDATE public.cuentas_bancarias
                 SET estado = $3
                 WHERE junta_id = $1 AND cuenta_id = $2
                 RETURNING cuenta_id`;
    const res = await this.pool.query(sql, [juntaId, cuentaId, estado]);
    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'La cuenta bancaria o caja no existe en esta junta');
  }

  // ==========================================
  // Mapeo de Cargos (Global)
  // ==========================================
  async listarMapeosCargos(): Promise<Mapeo[]> {
    const sql = `SELECT
                   m.tipo_cargo AS "tipoCargo",
                   m.categoria_id AS "categoriaId",
                   c.nombre AS "categoria"
                 FROM public.mapeo_cargo_categoria m
                 JOIN public.categorias_financieras c USING(categoria_id)
                 ORDER BY m.tipo_cargo`;
    return (await this.pool.query<Mapeo>(sql)).rows;
  }

  async findMapeoCargo(tipoCargo: string): Promise<Mapeo | null> {
    const sql = `SELECT
                   m.tipo_cargo AS "tipoCargo",
                   m.categoria_id AS "categoriaId",
                   c.nombre AS "categoria"
                 FROM public.mapeo_cargo_categoria m
                 JOIN public.categorias_financieras c USING(categoria_id)
                 WHERE m.tipo_cargo = $1`;
    return (await this.pool.query<Mapeo>(sql, [tipoCargo])).rows[0] ?? null;
  }

  async actualizarMapeoCargo(tipoCargo: string, categoriaId: number): Promise<Mapeo> {
    const sql = `UPDATE public.mapeo_cargo_categoria
                 SET categoria_id = $2
                 WHERE tipo_cargo = $1
                 RETURNING tipo_cargo`;
    const res = await this.pool.query(sql, [tipoCargo, categoriaId]);
    if (!res.rows[0]) throw new AppError('NOT_FOUND', `No existe el mapeo para el tipo de cargo '${tipoCargo}'`);
    return (await this.findMapeoCargo(tipoCargo))!;
  }

  // ==========================================
  // Movimientos
  // ==========================================
  async listarMovimientos(juntaId: number, filtros: QueryMovimientosInput): Promise<MovimientosRespuesta> {
    const clauses: string[] = ['cb.junta_id = $1'];
    const values: unknown[] = [juntaId];

    if (filtros.cuentaId !== undefined) {
      values.push(filtros.cuentaId);
      clauses.push(`m.cuenta_id = $${values.length}`);
    }
    if (filtros.categoriaId !== undefined) {
      values.push(filtros.categoriaId);
      clauses.push(`m.categoria_id = $${values.length}`);
    }
    if (filtros.tipo !== undefined) {
      values.push(filtros.tipo);
      clauses.push(`cf.tipo = $${values.length}`);
    }
    if (filtros.estado !== undefined) {
      values.push(filtros.estado);
      clauses.push(`m.estado = $${values.length}`);
    }
    if (filtros.desde !== undefined) {
      values.push(filtros.desde);
      clauses.push(`m.fecha >= $${values.length}::date`);
    }
    if (filtros.hasta !== undefined) {
      values.push(filtros.hasta);
      clauses.push(`m.fecha <= $${values.length}::date`);
    }
    if (filtros.q !== undefined && filtros.q.trim() !== '') {
      values.push(`%${filtros.q.trim()}%`);
      const qPlaceholder = `$${values.length}`;
      clauses.push(
        `(m.descripcion ILIKE ${qPlaceholder} OR m.comprobante_ref ILIKE ${qPlaceholder} OR cf.nombre ILIKE ${qPlaceholder} OR cb.alias ILIKE ${qPlaceholder} OR cb.banco ILIKE ${qPlaceholder})`
      );
    }

    const where = clauses.join(' AND ');

    // 1. Resumen y Total sobre los movimientos que cumplen los filtros
    const summarySql = `SELECT
                          COUNT(*)::integer AS total,
                          to_char(COALESCE(SUM(CASE WHEN m.estado = 'registrado' AND cf.tipo = 'ingreso' THEN m.monto ELSE 0 END), 0), 'FM999999999990.00') AS ingresos,
                          to_char(COALESCE(SUM(CASE WHEN m.estado = 'registrado' AND cf.tipo = 'egreso' THEN m.monto ELSE 0 END), 0), 'FM999999999990.00') AS egresos,
                          to_char(COALESCE(SUM(CASE WHEN m.estado = 'registrado' AND cf.tipo = 'ingreso' THEN m.monto WHEN m.estado = 'registrado' AND cf.tipo = 'egreso' THEN -m.monto ELSE 0 END), 0), 'FM999999999990.00') AS neto
                        FROM public.movimientos m
                        JOIN public.cuentas_bancarias cb ON cb.cuenta_id = m.cuenta_id
                        JOIN public.categorias_financieras cf ON cf.categoria_id = m.categoria_id
                        WHERE ${where}`;

    const summaryRow = (
      await this.pool.query<{
        total: number;
        ingresos: string;
        egresos: string;
        neto: string;
      }>(summarySql, values)
    ).rows[0]!;

    // 2. Elementos paginados
    const itemsValues = [...values, filtros.limit, filtros.offset];
    const limitPlaceholder = `$${itemsValues.length - 1}`;
    const offsetPlaceholder = `$${itemsValues.length}`;

    const itemsSql = `SELECT
                        m.movimiento_id::integer AS "movimientoId",
                        to_char(m.fecha, 'YYYY-MM-DD') AS fecha,
                        m.pago_id::integer AS "pagoId",
                        m.categoria_id AS "categoriaId",
                        cf.nombre AS categoria,
                        cf.tipo AS "tipoMovimiento",
                        m.cuenta_id AS "cuentaId",
                        cb.alias AS "cuentaAlias",
                        cb.banco,
                        cb.tipo AS "tipoCuenta",
                        to_char(m.monto, 'FM999999999990.00') AS monto,
                        m.descripcion,
                        m.comprobante_ref AS "comprobanteRef",
                        m.estado,
                        m.usuario_id AS "usuarioId",
                        to_char(m.fecha_registro AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "fechaRegistro",
                        m.anulado_por AS "anuladoPor",
                        to_char(m.anulado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "anuladoEn",
                        m.motivo_anulacion AS "motivoAnulacion"
                      FROM public.movimientos m
                      JOIN public.cuentas_bancarias cb ON cb.cuenta_id = m.cuenta_id
                      JOIN public.categorias_financieras cf ON cf.categoria_id = m.categoria_id
                      WHERE ${where}
                      ORDER BY m.fecha DESC, m.movimiento_id DESC
                      LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`;

    const rows = (await this.pool.query<any>(itemsSql, itemsValues)).rows;

    const items: Movimiento[] = rows.map(r => ({
      movimientoId: r.movimientoId,
      fecha: r.fecha,
      pagoId: r.pagoId ?? null,
      categoriaId: r.categoriaId,
      categoria: r.categoria,
      tipoMovimiento: r.tipoMovimiento,
      cuentaId: r.cuentaId,
      cuentaAlias: r.cuentaAlias ?? null,
      banco: r.banco ?? null,
      tipoCuenta: r.tipoCuenta,
      monto: r.monto,
      descripcion: r.descripcion,
      comprobanteRef: r.comprobanteRef ?? null,
      estado: r.estado,
      usuarioId: r.usuarioId,
      fechaRegistro: r.fechaRegistro,
      anulado:
        r.estado === 'anulado' && r.anuladoPor
          ? {
              por: r.anuladoPor,
              en: r.anuladoEn,
              motivo: r.motivoAnulacion ?? '',
            }
          : null,
    }));

    return {
      items,
      total: summaryRow.total,
      resumen: {
        ingresos: summaryRow.ingresos,
        egresos: summaryRow.egresos,
        neto: summaryRow.neto,
      },
    };
  }

  async findMovimientoById(juntaId: number, movimientoId: number): Promise<Movimiento | null> {
    const sql = `SELECT
                   m.movimiento_id::integer AS "movimientoId",
                   to_char(m.fecha, 'YYYY-MM-DD') AS fecha,
                   m.pago_id::integer AS "pagoId",
                   m.categoria_id AS "categoriaId",
                   cf.nombre AS categoria,
                   cf.tipo AS "tipoMovimiento",
                   m.cuenta_id AS "cuentaId",
                   cb.alias AS "cuentaAlias",
                   cb.banco,
                   cb.tipo AS "tipoCuenta",
                   to_char(m.monto, 'FM999999999990.00') AS monto,
                   m.descripcion,
                   m.comprobante_ref AS "comprobanteRef",
                   m.estado,
                   m.usuario_id AS "usuarioId",
                   to_char(m.fecha_registro AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "fechaRegistro",
                   m.anulado_por AS "anuladoPor",
                   to_char(m.anulado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "anuladoEn",
                   m.motivo_anulacion AS "motivoAnulacion"
                 FROM public.movimientos m
                 JOIN public.cuentas_bancarias cb ON cb.cuenta_id = m.cuenta_id
                 JOIN public.categorias_financieras cf ON cf.categoria_id = m.categoria_id
                 WHERE cb.junta_id = $1 AND m.movimiento_id = $2`;

    const r = (await this.pool.query<any>(sql, [juntaId, movimientoId])).rows[0];
    if (!r) return null;

    return {
      movimientoId: r.movimientoId,
      fecha: r.fecha,
      pagoId: r.pagoId ?? null,
      categoriaId: r.categoriaId,
      categoria: r.categoria,
      tipoMovimiento: r.tipoMovimiento,
      cuentaId: r.cuentaId,
      cuentaAlias: r.cuentaAlias ?? null,
      banco: r.banco ?? null,
      tipoCuenta: r.tipoCuenta,
      monto: r.monto,
      descripcion: r.descripcion,
      comprobanteRef: r.comprobanteRef ?? null,
      estado: r.estado,
      usuarioId: r.usuarioId,
      fechaRegistro: r.fechaRegistro,
      anulado:
        r.estado === 'anulado' && r.anuladoPor
          ? {
              por: r.anuladoPor,
              en: r.anuladoEn,
              motivo: r.motivoAnulacion ?? '',
            }
          : null,
    };
  }

  async crearGastoManual(
    juntaId: number,
    usuarioId: number,
    d: CreateGastoManualInput
  ): Promise<Movimiento> {
    const fecha = d.fecha ?? new Date().toISOString().slice(0, 10);
    const sql = `INSERT INTO public.movimientos(categoria_id, cuenta_id, fecha, monto, descripcion, comprobante_ref, usuario_id, estado)
                 SELECT $2, cuenta_id, $3::date, $4::numeric, $5, $6, $7, 'registrado'
                 FROM public.cuentas_bancarias
                 WHERE junta_id = $1 AND cuenta_id = $8
                 RETURNING movimiento_id AS id`;

    const row = (
      await this.pool.query<{ id: number }>(sql, [
        juntaId,
        d.categoriaId,
        fecha,
        d.monto,
        d.descripcion,
        d.comprobanteRef ?? null,
        usuarioId,
        d.cuentaId,
      ])
    ).rows[0];

    if (!row) throw new AppError('NOT_FOUND', 'La cuenta bancaria o caja no pertenece a esta junta');
    return (await this.findMovimientoById(juntaId, row.id))!;
  }

  async anularMovimiento(
    juntaId: number,
    movimientoId: number,
    usuarioId: number,
    motivo: string
  ): Promise<Movimiento> {
    const sql = `UPDATE public.movimientos m
                 SET estado = 'anulado', anulado_por = $3, anulado_en = now(), motivo_anulacion = $4
                 FROM public.cuentas_bancarias cb
                 WHERE m.cuenta_id = cb.cuenta_id AND cb.junta_id = $1 AND m.movimiento_id = $2 AND m.estado = 'registrado'
                 RETURNING m.movimiento_id AS id`;

    const res = await this.pool.query(sql, [juntaId, movimientoId, usuarioId, motivo]);
    if (!res.rows[0]) throw new AppError('NOT_FOUND', 'El movimiento no existe o ya no puede ser anulado');
    return (await this.findMovimientoById(juntaId, movimientoId))!;
  }

  // ==========================================
  // Saldos Bancarios y Conciliación
  // ==========================================
  async listarSaldos(juntaId: number, filtros: QuerySaldosInput): Promise<SaldoBancario[]> {
    const clauses: string[] = ['cb.junta_id = $1'];
    const values: unknown[] = [juntaId];

    if (filtros.cuentaId !== undefined) {
      values.push(filtros.cuentaId);
      clauses.push(`sb.cuenta_id = $${values.length}`);
    }
    if (filtros.desde !== undefined) {
      values.push(filtros.desde);
      clauses.push(`sb.fecha_corte >= $${values.length}::date`);
    }
    if (filtros.hasta !== undefined) {
      values.push(filtros.hasta);
      clauses.push(`sb.fecha_corte <= $${values.length}::date`);
    }

    values.push(filtros.limit);
    const limitPlaceholder = `$${values.length}`;
    values.push(filtros.offset);
    const offsetPlaceholder = `$${values.length}`;

    const sql = `SELECT
                   sb.saldo_id AS "saldoId",
                   sb.cuenta_id AS "cuentaId",
                   cb.alias AS "cuentaAlias",
                   to_char(sb.fecha_corte, 'YYYY-MM-DD') AS "fechaCorte",
                   to_char(sb.saldo, 'FM999999999990.00') AS saldo,
                   sb.usuario_id AS "usuarioId"
                 FROM public.saldos_bancarios sb
                 JOIN public.cuentas_bancarias cb ON cb.cuenta_id = sb.cuenta_id
                 WHERE ${clauses.join(' AND ')}
                 ORDER BY sb.fecha_corte DESC, sb.saldo_id DESC
                 LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`;
    return (await this.pool.query<SaldoBancario>(sql, values)).rows;
  }

  async findSaldoById(juntaId: number, saldoId: number): Promise<SaldoBancario | null> {
    const sql = `SELECT
                   sb.saldo_id AS "saldoId",
                   sb.cuenta_id AS "cuentaId",
                   cb.alias AS "cuentaAlias",
                   to_char(sb.fecha_corte, 'YYYY-MM-DD') AS "fechaCorte",
                   to_char(sb.saldo, 'FM999999999990.00') AS saldo,
                   sb.usuario_id AS "usuarioId"
                 FROM public.saldos_bancarios sb
                 JOIN public.cuentas_bancarias cb ON cb.cuenta_id = sb.cuenta_id
                 WHERE cb.junta_id = $1 AND sb.saldo_id = $2`;
    return (await this.pool.query<SaldoBancario>(sql, [juntaId, saldoId])).rows[0] ?? null;
  }

  async existeSaldoEnFecha(cuentaId: number, fechaCorte: string): Promise<boolean> {
    const sql = `SELECT 1 FROM public.saldos_bancarios WHERE cuenta_id = $1 AND fecha_corte = $2::date LIMIT 1`;
    const res = await this.pool.query(sql, [cuentaId, fechaCorte]);
    return res.rows.length > 0;
  }

  async registrarSaldo(
    juntaId: number,
    usuarioId: number,
    d: CreateSaldoBancarioInput
  ): Promise<SaldoBancario> {
    const sql = `INSERT INTO public.saldos_bancarios(cuenta_id, fecha_corte, saldo, usuario_id)
                 SELECT cuenta_id, $3::date, $4::numeric, $5
                 FROM public.cuentas_bancarias
                 WHERE junta_id = $1 AND cuenta_id = $2
                 RETURNING saldo_id AS id`;

    const row = (
      await this.pool.query<{ id: number }>(sql, [juntaId, d.cuentaId, d.fechaCorte, d.saldo, usuarioId])
    ).rows[0];

    if (!row) throw new AppError('NOT_FOUND', 'La cuenta bancaria o caja no pertenece a esta junta');
    return (await this.findSaldoById(juntaId, row.id))!;
  }

  async obtenerConciliacion(juntaId: number, fechaCorte: string): Promise<ConciliacionItem[]> {
    const sql = `SELECT
                   cb.cuenta_id AS "cuentaId",
                   cb.alias,
                   to_char(
                     cb.saldo_inicial + COALESCE(
                       (
                         SELECT SUM(CASE WHEN cf.tipo = 'ingreso' THEN m.monto ELSE -m.monto END)
                         FROM public.movimientos m
                         JOIN public.categorias_financieras cf ON cf.categoria_id = m.categoria_id
                         WHERE m.cuenta_id = cb.cuenta_id AND m.estado = 'registrado' AND m.fecha <= $2::date
                       ), 0
                     ),
                     'FM999999999990.00'
                   ) AS "saldoCalculado",
                   CASE WHEN sb.saldo IS NOT NULL THEN to_char(sb.saldo, 'FM999999999990.00') ELSE NULL END AS "saldoRegistrado",
                   CASE WHEN sb.saldo IS NOT NULL THEN
                     to_char(
                       sb.saldo - (
                         cb.saldo_inicial + COALESCE(
                           (
                             SELECT SUM(CASE WHEN cf.tipo = 'ingreso' THEN m.monto ELSE -m.monto END)
                             FROM public.movimientos m
                             JOIN public.categorias_financieras cf ON cf.categoria_id = m.categoria_id
                             WHERE m.cuenta_id = cb.cuenta_id AND m.estado = 'registrado' AND m.fecha <= $2::date
                           ), 0
                         )
                       ),
                       'FM999999999990.00'
                     )
                   ELSE NULL END AS "diferencia"
                 FROM public.cuentas_bancarias cb
                 LEFT JOIN public.saldos_bancarios sb ON sb.cuenta_id = cb.cuenta_id AND sb.fecha_corte = $2::date
                 LEFT JOIN public.fn_cuentas_del_mes($1, $2::date) cm ON cm.cuenta_id = cb.cuenta_id
                 WHERE cb.junta_id = $1 AND cb.estado = 'activo'
                   -- Regla oficial del DBA (la misma de los reportes de conciliación): una cuenta que aún no existía en el mes del corte no se lista,
                   -- salvo que ya tenga un saldo registrado a esa fecha. Si no se puede saber («desconocida»), se lista.
                   AND (cm.existencia IS DISTINCT FROM 'no_existia' OR sb.saldo_id IS NOT NULL)
                 ORDER BY cb.alias NULLS LAST, cb.cuenta_id`;

    return (await this.pool.query<ConciliacionItem>(sql, [juntaId, fechaCorte])).rows;
  }

  // ==========================================
  // Informes Financieros
  // ==========================================
  async obtenerResumenMensual(juntaId: number, desde?: string, hasta?: string): Promise<ResumenMensual[]> {
    const clauses: string[] = ['junta_id = $1'];
    const values: unknown[] = [juntaId];

    if (desde !== undefined) {
      values.push(desde);
      clauses.push(`mes >= date_trunc('month', $${values.length}::date)::date`);
    }
    if (hasta !== undefined) {
      values.push(hasta);
      clauses.push(`mes <= $${values.length}::date`);
    }

    const sql = `SELECT
                   to_char(mes, 'YYYY-MM-DD') AS mes,
                   to_char(ingresos, 'FM999999999990.00') AS ingresos,
                   to_char(egresos, 'FM999999999990.00') AS egresos,
                   to_char(resultado_neto, 'FM999999999990.00') AS "resultadoNeto"
                 FROM public.vw_resumen_financiero_mensual
                 WHERE ${clauses.join(' AND ')}
                 ORDER BY mes`;
    return (await this.pool.query<ResumenMensual>(sql, values)).rows;
  }

  async obtenerResumenTrimestral(juntaId: number, anio?: number): Promise<ResumenTrimestral[]> {
    const clauses: string[] = ['junta_id = $1'];
    const values: unknown[] = [juntaId];

    if (anio !== undefined) {
      values.push(anio);
      clauses.push(`anio = $${values.length}`);
    }

    const sql = `SELECT
                   anio,
                   trimestre,
                   to_char(inicio, 'YYYY-MM-DD') AS inicio,
                   to_char(fin, 'YYYY-MM-DD') AS fin,
                   to_char(saldo_inicial, 'FM999999999990.00') AS "saldoInicial",
                   to_char(ingresos_mensualidades, 'FM999999999990.00') AS "ingresosMensualidades",
                   to_char(otros_ingresos, 'FM999999999990.00') AS "otrosIngresos",
                   to_char(gastos, 'FM999999999990.00') AS gastos,
                   to_char(saldo_calculado, 'FM999999999990.00') AS "saldoCalculado",
                   CASE WHEN saldo_registrado IS NOT NULL AND fin < fn_hoy() THEN to_char(saldo_registrado, 'FM999999999990.00') ELSE NULL END AS "saldoRegistrado",
                   CASE WHEN diferencia IS NOT NULL AND fin < fn_hoy() THEN to_char(diferencia, 'FM999999999990.00') ELSE NULL END AS diferencia
                 FROM public.vw_resumen_trimestral
                 WHERE ${clauses.join(' AND ')}
                 ORDER BY anio DESC, trimestre DESC`;
    return (await this.pool.query<ResumenTrimestral>(sql, values)).rows;
  }

  async obtenerGastosPorCategoria(juntaId: number, desde?: string, hasta?: string): Promise<GastoCategoria[]> {
    const clauses: string[] = ['junta_id = $1'];
    const values: unknown[] = [juntaId];

    if (desde !== undefined) {
      values.push(desde);
      clauses.push(`mes >= date_trunc('month', $${values.length}::date)::date`);
    }
    if (hasta !== undefined) {
      values.push(hasta);
      clauses.push(`mes <= $${values.length}::date`);
    }

    const sql = `SELECT
                   to_char(mes, 'YYYY-MM-DD') AS mes,
                   categoria_id AS "categoriaId",
                   categoria,
                   cantidad_movimientos::integer AS "cantidadMovimientos",
                   to_char(total_egresos, 'FM999999999990.00') AS "totalEgresos"
                 FROM public.vw_gastos_por_mes_categoria
                 WHERE ${clauses.join(' AND ')}
                 ORDER BY mes, categoria`;
    return (await this.pool.query<GastoCategoria>(sql, values)).rows;
  }

  async obtenerRecaudacionPorConcepto(juntaId: number, desde?: string, hasta?: string): Promise<Recaudacion[]> {
    const clauses: string[] = ['junta_id = $1'];
    const values: unknown[] = [juntaId];

    if (desde !== undefined) {
      values.push(desde);
      clauses.push(`fecha_pago >= $${values.length}::date`);
    }
    if (hasta !== undefined) {
      values.push(hasta);
      clauses.push(`fecha_pago <= $${values.length}::date`);
    }

    const sql = `SELECT
                   to_char(fecha_pago, 'YYYY-MM-DD') AS "fechaPago",
                   concepto,
                   aplicaciones::integer AS aplicaciones,
                   to_char(monto_recaudado, 'FM999999999990.00') AS "montoRecaudado"
                 FROM public.vw_recaudacion_por_concepto
                 WHERE ${clauses.join(' AND ')}
                 ORDER BY fecha_pago, concepto`;
    return (await this.pool.query<Recaudacion>(sql, values)).rows;
  }
}
