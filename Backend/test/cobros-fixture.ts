import type { PGlite } from '@electric-sql/pglite';

/** Usuario que firma cargos y pagos de prueba (demo.admin_a en seedDevelopmentFixture). */
export const USUARIO_FIXTURE = 2;

async function one<T>(db: PGlite, sql: string, args: unknown[]): Promise<T> {
  return (await db.query<T>(sql, args)).rows[0]!;
}

/**
 * Conexión activa con `mesesVencidos` mensualidades de 100.00 vencidas y sin pagar,
 * una por cada mes anterior al mes actual de fn_hoy().
 */
export async function seedConexion(db: PGlite, o: {
  juntaId: number; sector?: string; codigo: string; mesesVencidos: number; dni?: string; nombre?: string;
}): Promise<{ conexionId: number; abonadoId: number; sectorId: number }> {
  const tipo = (await db.query<{ id: number }>(
    `SELECT tipo_tarifa_id AS id FROM tipos_tarifa WHERE junta_id=$1 AND estado='activo' AND NOT requiere_tercera_edad AND NOT requiere_cisterna`,
    [o.juntaId])).rows[0] ?? await one<{ id: number }>(db,
    `INSERT INTO tipos_tarifa(junta_id,codigo,nombre) VALUES($1,'GENERAL','General') RETURNING tipo_tarifa_id AS id`, [o.juntaId]);
  const sectorNombre = o.sector ?? 'Centro';
  const sector = (await db.query<{ id: number }>('SELECT sector_id AS id FROM sectores WHERE junta_id=$1 AND nombre=$2', [o.juntaId, sectorNombre])).rows[0]
    ?? await one<{ id: number }>(db, 'INSERT INTO sectores(junta_id,nombre) VALUES($1,$2) RETURNING sector_id AS id', [o.juntaId, sectorNombre]);
  const abonado = await one<{ id: number }>(db,
    `INSERT INTO abonados(junta_id,tipo_tarifa_id,dni,correo,primer_nombre,primer_apellido) VALUES($1,$2,$3,$5,$4,'Prueba') RETURNING abonado_id AS id`,
    [o.juntaId, tipo.id, o.dni ?? `0801${o.codigo.replace(/\D/g, '').padStart(9, '0')}`, o.nombre ?? `Abonado ${o.codigo}`, `${o.codigo.toLowerCase()}@example.test`]);
  const conexion = await one<{ id: number }>(db,
    `INSERT INTO conexiones(junta_id,sector_id,abonado_id,codigo,direccion,estado,fecha_solicitud,fecha_alta)
     VALUES($1,$2,$3,$4,'Dirección de prueba','activa',date '2020-01-01',date '2020-01-02') RETURNING conexion_id AS id`,
    [o.juntaId, sector.id, abonado.id, o.codigo]);
  for (let i = 1; i <= o.mesesVencidos; i++) {
    await db.query(
      `INSERT INTO cargos(junta_id,conexion_id,tipo,periodo,monto,fecha_emision,fecha_vencimiento,usuario_id)
       SELECT $1,$2,'mensualidad',p,100.00,p,p+9,$3 FROM (SELECT (date_trunc('month',fn_hoy()) - make_interval(months=>$4))::date AS p) x`,
      [o.juntaId, conexion.id, USUARIO_FIXTURE, i]);
  }
  return { conexionId: conexion.id, abonadoId: abonado.id, sectorId: sector.id };
}

/** Paga en efectivo todo el saldo pendiente de la conexión (mensualidades y reconexión). */
export async function pagarDeuda(db: PGlite, conexionId: number, usuarioId = USUARIO_FIXTURE): Promise<void> {
  const { saldo } = await one<{ saldo: string }>(db,
    `SELECT COALESCE(sum(c.monto - COALESCE((SELECT sum(pd.monto_aplicado) FROM pago_detalle pd JOIN pagos p ON p.pago_id=pd.pago_id AND p.estado='registrado' WHERE pd.cargo_id=c.cargo_id),0)),0)::text AS saldo
     FROM cargos c WHERE c.conexion_id=$1 AND c.estado<>'anulado'`, [conexionId]);
  if (saldo === '0' || saldo === '0.00') return;
  await db.query(`INSERT INTO cuentas_bancarias(junta_id,tipo,alias)
    SELECT co.junta_id,'caja','Caja de prueba' FROM conexiones co WHERE co.conexion_id=$1
      AND NOT EXISTS (SELECT 1 FROM cuentas_bancarias cb WHERE cb.junta_id=co.junta_id AND cb.tipo='caja' AND cb.estado='activo')`, [conexionId]);
  await db.query(`SELECT fn_registrar_pago($1,$2::numeric,'efectivo',$3)`, [conexionId, saldo, usuarioId]);
}
