import type { PGlite } from '@electric-sql/pglite';

/** Usuario que firma movimientos y saldos de prueba (demo.admin_a en seedDevelopmentFixture). */
export const USUARIO_FIXTURE = 2;
export type Categoria = 'Mensualidades' | 'Otros ingresos' | 'Mantenimiento';

/**
 * Categorías globales de prueba (2 ingresos, 1 egreso) y mapeo mensualidad → Mensualidades.
 * Idempotente: estas tablas no dependen de la junta y sobreviven al TRUNCATE entre pruebas.
 */
export async function seedCategorias(db: PGlite): Promise<void> {
  await db.exec(`INSERT INTO categorias_financieras(nombre,tipo) VALUES ('Mensualidades','ingreso'),('Otros ingresos','ingreso'),('Mantenimiento','egreso')
    ON CONFLICT (nombre,tipo) DO NOTHING`);
  await db.exec(`INSERT INTO mapeo_cargo_categoria(tipo_cargo,categoria_id)
    SELECT 'mensualidad',categoria_id FROM categorias_financieras WHERE nombre='Mensualidades' AND tipo='ingreso'
    ON CONFLICT (tipo_cargo) DO UPDATE SET categoria_id=EXCLUDED.categoria_id`);
}

/** Cuenta de tipo caja (no exige banco ni número de cuenta). */
export async function crearCuenta(db: PGlite, o: { juntaId: number; alias?: string | null; saldoInicial?: string; estado?: 'activo' | 'inactivo' }): Promise<number> {
  return (await db.query<{ id: number }>(
    `INSERT INTO cuentas_bancarias(junta_id,tipo,alias,saldo_inicial,estado,fecha_apertura) VALUES($1,'caja',$2,$3::numeric,$4,'2000-01-01') RETURNING cuenta_id AS id`,
    [o.juntaId, o.alias === undefined ? 'Caja de prueba' : o.alias, o.saldoInicial ?? '0', o.estado ?? 'activo'])).rows[0]!.id;
}

export async function movimiento(db: PGlite, o: { cuentaId: number; categoria: Categoria; fecha: string; monto: string; estado?: 'registrado' | 'anulado' }): Promise<void> {
  await db.query(
    `INSERT INTO movimientos(categoria_id,cuenta_id,fecha,monto,descripcion,estado,usuario_id)
     SELECT categoria_id,$1,$2::date,$3::numeric,'Movimiento de prueba',$4,$5 FROM categorias_financieras WHERE nombre=$6`,
    [o.cuentaId, o.fecha, o.monto, o.estado ?? 'registrado', USUARIO_FIXTURE, o.categoria]);
}

export async function saldoCorte(db: PGlite, o: { cuentaId: number; fechaCorte: string; saldo: string }): Promise<void> {
  await db.query('INSERT INTO saldos_bancarios(cuenta_id,fecha_corte,saldo,usuario_id) VALUES($1,$2::date,$3::numeric,$4)',
    [o.cuentaId, o.fechaCorte, o.saldo, USUARIO_FIXTURE]);
}

/** fn_hoy() desplazado `dias` días, como texto AAAA-MM-DD. */
export async function hoyMas(db: PGlite, dias = 0): Promise<string> {
  return (await db.query<{ d: string }>('SELECT (fn_hoy() + $1::int)::text AS d', [dias])).rows[0]!.d;
}
