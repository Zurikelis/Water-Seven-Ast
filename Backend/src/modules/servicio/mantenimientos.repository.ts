import type { SqlConnection } from '../../security/repository.js';
import { setClause } from '../operacion/operacion.sql.js';
import type { MantenimientoItem, MantenimientosFiltro, MantenimientosResponse } from './servicio.schema.js';
import type { CambiosMantenimiento, MantenimientoActual, MantenimientoNuevo, MantenimientosRepository } from './mantenimientos.service.js';
import { Condiciones, likeLiteral } from './servicio.sql.js';

const columnas: Record<string, string> = {
  titulo: 'titulo', descripcion: 'descripcion', tipo: 'tipo', sectorId: 'sector_id', fechaReporte: 'fecha_reporte', costo: 'costo',
  responsable: 'responsable', estado: 'estado', fechaResolucion: 'fecha_resolucion',
};
const desdeTablas = 'public.mantenimientos m LEFT JOIN public.sectores s ON s.sector_id=m.sector_id';
// Nunca se selecciona la columna foto en listas ni detalle: solo si existe.
const select = `m.mantenimiento_id AS "mantenimientoId", m.sector_id AS "sectorId", s.nombre AS "sectorNombre",
  m.movimiento_id::int AS "movimientoId", m.titulo, m.descripcion, m.tipo, m.fecha_reporte::text AS "fechaReporte",
  m.fecha_resolucion::text AS "fechaResolucion", m.estado, m.costo::numeric(14,2)::text AS costo, m.responsable,
  (m.foto IS NOT NULL) AS "tieneFoto", m.usuario_id AS "usuarioId"`;

export class PostgresMantenimientosRepository implements MantenimientosRepository {
  constructor(private readonly connection: SqlConnection) {}

  async hoy(): Promise<string> {
    return (await this.connection.query<{ hoy: string }>('SELECT public.fn_hoy()::text AS hoy')).rows[0]!.hoy;
  }

  async sector(juntaId: number, sectorId: number): Promise<{ activo: boolean } | null> {
    return (await this.connection.query<{ activo: boolean }>(
      "SELECT (estado='activo') AS activo FROM public.sectores WHERE sector_id=$1 AND junta_id=$2", [sectorId, juntaId])).rows[0] ?? null;
  }

  async bloquear(juntaId: number, id: number): Promise<MantenimientoActual | null> {
    return (await this.connection.query<MantenimientoActual>(
      `SELECT mantenimiento_id AS "mantenimientoId", estado, fecha_reporte::text AS "fechaReporte", sector_id AS "sectorId"
       FROM public.mantenimientos WHERE mantenimiento_id=$1 AND junta_id=$2 FOR UPDATE`, [id, juntaId])).rows[0] ?? null;
  }

  async crear(juntaId: number, d: MantenimientoNuevo, usuarioId: number): Promise<number> {
    return (await this.connection.query<{ id: number }>(
      `INSERT INTO public.mantenimientos(junta_id,sector_id,titulo,descripcion,tipo,fecha_reporte,costo,responsable,usuario_id)
       VALUES($1,$2,$3,$4,$5,$6::date,COALESCE($7::numeric,0),$8,$9) RETURNING mantenimiento_id AS id`,
      [juntaId, d.sectorId ?? null, d.titulo, d.descripcion ?? null, d.tipo, d.fechaReporte, d.costo ?? null, d.responsable ?? null, usuarioId])).rows[0]!.id;
  }

  async actualizar(id: number, cambios: CambiosMantenimiento): Promise<void> {
    const set = setClause(columnas, cambios, 2);
    if (set.values.length === 0) return;
    await this.connection.query(`UPDATE public.mantenimientos SET ${set.sql} WHERE mantenimiento_id=$1`, [id, ...set.values]);
  }

  async obtener(juntaId: number, id: number): Promise<MantenimientoItem | null> {
    return (await this.connection.query<MantenimientoItem>(
      `SELECT ${select} FROM ${desdeTablas} WHERE m.mantenimiento_id=$1 AND m.junta_id=$2`, [id, juntaId])).rows[0] ?? null;
  }

  async listar(juntaId: number, f: MantenimientosFiltro): Promise<MantenimientosResponse> {
    const c = new Condiciones(juntaId).si(f.sectorId, 'm.sector_id=?').si(f.tipo, 'm.tipo=?').si(f.estado, 'm.estado=?')
      .si(f.desde, 'm.fecha_reporte >= ?::date').si(f.hasta, 'm.fecha_reporte <= ?::date');
    if (f.q !== undefined) c.add("(m.titulo ILIKE ? ESCAPE '\\' OR m.responsable ILIKE ? ESCAPE '\\' OR s.nombre ILIKE ? ESCAPE '\\')", ...Array(3).fill(likeLiteral(f.q)));
    const where = c.where('m.junta_id=$1');
    const total = (await this.connection.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${desdeTablas} WHERE ${where}`, c.values)).rows[0]!.n;
    const items = (await this.connection.query<MantenimientoItem>(
      `SELECT ${select} FROM ${desdeTablas} WHERE ${where} ORDER BY m.fecha_reporte DESC, m.mantenimiento_id DESC
       LIMIT $${c.values.length + 1} OFFSET $${c.values.length + 2}`, [...c.values, f.limit, f.offset])).rows;
    // El resumen es de toda la junta y no depende de filtros ni paginación.
    const resumen = (await this.connection.query<MantenimientosResponse['resumen']>(
      `SELECT count(*) FILTER (WHERE estado='pendiente')::int AS pendientes, count(*) FILTER (WHERE estado='en_proceso')::int AS "enProceso",
         count(*) FILTER (WHERE estado='resuelto')::int AS resueltos,
         COALESCE(sum(costo) FILTER (WHERE estado<>'cancelado'),0)::numeric(14,2)::text AS "costoTotal"
       FROM public.mantenimientos WHERE junta_id=$1`, [juntaId])).rows[0]!;
    return { items, total, resumen };
  }

  async guardarFoto(id: number, foto: Buffer): Promise<void> {
    await this.connection.query('UPDATE public.mantenimientos SET foto=$2 WHERE mantenimiento_id=$1', [id, foto]);
  }

  async foto(juntaId: number, id: number): Promise<Buffer | null | undefined> {
    const row = (await this.connection.query<{ foto: Uint8Array | null }>(
      'SELECT foto FROM public.mantenimientos WHERE mantenimiento_id=$1 AND junta_id=$2', [id, juntaId])).rows[0];
    if (!row) return undefined;
    return row.foto === null ? null : Buffer.from(row.foto);
  }
}
