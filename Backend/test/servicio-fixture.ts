import type { PGlite } from '@electric-sql/pglite';

/** Usuario que firma los registros de prueba (demo.admin_a en seedDevelopmentFixture). */
export const USUARIO_FIXTURE = 2;

export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6]);
export const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([1, 2, 3, 4]), Buffer.from('WEBPVP8 ')]);

async function one<T>(db: PGlite, sql: string, args: unknown[]): Promise<T> {
  return (await db.query<T>(sql, args)).rows[0]!;
}

/** Sector (se reutiliza por nombre) y calle de la junta. */
export async function seedCalle(db: PGlite, o: { juntaId: number; sector?: string; calle?: string; sectorActivo?: boolean; calleActiva?: boolean }): Promise<{ sectorId: number; calleId: number }> {
  const sectorNombre = o.sector ?? 'Centro';
  const sector = (await db.query<{ id: number }>('SELECT sector_id AS id FROM sectores WHERE junta_id=$1 AND nombre=$2', [o.juntaId, sectorNombre])).rows[0]
    ?? await one<{ id: number }>(db, 'INSERT INTO sectores(junta_id,nombre) VALUES($1,$2) RETURNING sector_id AS id', [o.juntaId, sectorNombre]);
  if (o.sectorActivo === false) await db.query("UPDATE sectores SET estado='inactivo' WHERE sector_id=$1", [sector.id]);
  const calle = await one<{ id: number }>(db, 'INSERT INTO calles(sector_id,nombre,estado) VALUES($1,$2,$3) RETURNING calle_id AS id',
    [sector.id, o.calle ?? `Calle ${Math.random().toString(36).slice(2, 8)}`, o.calleActiva === false ? 'inactivo' : 'activo']);
  return { sectorId: sector.id, calleId: calle.id };
}

export async function seedInterrupcion(db: PGlite, o: { calleId: number; fechaInicio: string; fechaFin?: string | null; programada?: boolean; notificada?: boolean; motivo?: string }): Promise<number> {
  return (await one<{ id: number }>(db,
    `INSERT INTO interrupciones(calle_id,motivo,programada,fecha_inicio,fecha_fin,notificada,usuario_id)
     VALUES($1,$2,$3,$4::timestamptz,$5::timestamptz,$6,$7) RETURNING interrupcion_id AS id`,
    [o.calleId, o.motivo ?? 'Interrupción de prueba', o.programada ?? true, o.fechaInicio, o.fechaFin ?? null, o.notificada ?? false, USUARIO_FIXTURE])).id;
}

export async function seedMantenimiento(db: PGlite, o: {
  juntaId: number; sectorId?: number | null; titulo?: string; estado?: string; costo?: string; fechaReporte?: string; tipo?: string; responsable?: string | null;
}): Promise<number> {
  return (await one<{ id: number }>(db,
    `INSERT INTO mantenimientos(junta_id,sector_id,titulo,tipo,fecha_reporte,estado,costo,responsable,usuario_id)
     VALUES($1,$2,$3,$4,COALESCE($5::date,fn_hoy()),$6,$7::numeric,$8,$9) RETURNING mantenimiento_id AS id`,
    [o.juntaId, o.sectorId ?? null, o.titulo ?? 'Mantenimiento de prueba', o.tipo ?? 'correctivo', o.fechaReporte ?? null,
      o.estado ?? 'pendiente', o.costo ?? '0', o.responsable ?? null, USUARIO_FIXTURE])).id;
}

export async function hoyMas(db: PGlite, dias = 0): Promise<string> {
  return (await db.query<{ d: string }>('SELECT (fn_hoy() + $1::int)::text AS d', [dias])).rows[0]!.d;
}
