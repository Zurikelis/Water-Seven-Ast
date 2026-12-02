import type { SqlConnection } from '../../security/repository.js';
import { setClause } from '../operacion/operacion.sql.js';
import type { InterrupcionItem, InterrupcionesFiltro, InterrupcionesResponse } from './servicio.schema.js';
import type { CalleJunta, CambiosInterrupcion, InterrupcionActual, InterrupcionNueva, InterrupcionesRepository } from './interrupciones.service.js';
import { Condiciones, instanteJunta, likeLiteral } from './servicio.sql.js';

const columnas: Record<keyof InterrupcionNueva, string> = {
  calleId: 'calle_id', motivo: 'motivo', programada: 'programada', fechaInicio: 'fecha_inicio', fechaFin: 'fecha_fin',
  notificada: 'notificada', medioNotificacion: 'medio_notificacion',
};
const desdeTablas = `public.interrupciones i JOIN public.calles c ON c.calle_id=i.calle_id JOIN public.sectores s ON s.sector_id=c.sector_id`;
const select = `i.interrupcion_id AS "interrupcionId", i.calle_id AS "calleId", c.nombre AS "calleNombre", s.sector_id AS "sectorId",
  s.nombre AS "sectorNombre", i.motivo, i.programada, ${instanteJunta('i.fecha_inicio')} AS "fechaInicio",
  CASE WHEN i.fecha_fin IS NULL THEN NULL ELSE ${instanteJunta('i.fecha_fin')} END AS "fechaFin", i.notificada,
  i.medio_notificacion AS "medioNotificacion", i.usuario_id AS "usuarioId"`;

/** La tabla no tiene junta_id: la pertenencia se resuelve siempre por calle → sector. */
export class PostgresInterrupcionesRepository implements InterrupcionesRepository {
  constructor(private readonly connection: SqlConnection) {}

  async calle(juntaId: number, calleId: number): Promise<CalleJunta | null> {
    return (await this.connection.query<CalleJunta>(
      `SELECT c.calle_id AS "calleId", (c.estado='activo' AND s.estado='activo') AS activa
       FROM public.calles c JOIN public.sectores s ON s.sector_id=c.sector_id WHERE c.calle_id=$1 AND s.junta_id=$2`,
      [calleId, juntaId])).rows[0] ?? null;
  }

  async bloquear(juntaId: number, id: number): Promise<InterrupcionActual | null> {
    return (await this.connection.query<InterrupcionActual>(
      `SELECT i.interrupcion_id AS "interrupcionId", i.calle_id AS "calleId", ${instanteJunta('i.fecha_inicio')} AS "fechaInicio",
         CASE WHEN i.fecha_fin IS NULL THEN NULL ELSE ${instanteJunta('i.fecha_fin')} END AS "fechaFin",
         i.notificada, i.medio_notificacion AS "medioNotificacion"
       FROM ${desdeTablas} WHERE i.interrupcion_id=$1 AND s.junta_id=$2 FOR UPDATE OF i`, [id, juntaId])).rows[0] ?? null;
  }

  async crear(d: InterrupcionNueva, usuarioId: number): Promise<number> {
    return (await this.connection.query<{ id: number }>(
      `INSERT INTO public.interrupciones(calle_id,motivo,programada,fecha_inicio,fecha_fin,notificada,medio_notificacion,usuario_id)
       VALUES($1,$2,$3,$4::timestamptz,$5::timestamptz,$6,$7,$8) RETURNING interrupcion_id AS id`,
      [d.calleId, d.motivo, d.programada, d.fechaInicio, d.fechaFin, d.notificada, d.medioNotificacion, usuarioId])).rows[0]!.id;
  }

  async actualizar(id: number, cambios: CambiosInterrupcion): Promise<void> {
    const set = setClause(columnas, cambios, 2);
    if (set.values.length === 0) return;
    await this.connection.query(`UPDATE public.interrupciones SET ${set.sql} WHERE interrupcion_id=$1`, [id, ...set.values]);
  }

  async obtener(juntaId: number, id: number): Promise<InterrupcionItem> {
    return (await this.connection.query<InterrupcionItem>(
      `SELECT ${select} FROM ${desdeTablas} WHERE i.interrupcion_id=$1 AND s.junta_id=$2`, [id, juntaId])).rows[0]!;
  }

  async listar(juntaId: number, f: InterrupcionesFiltro): Promise<InterrupcionesResponse> {
    const c = new Condiciones(juntaId)
      .si(f.sectorId, 's.sector_id=?').si(f.calleId, 'i.calle_id=?').si(f.programada, 'i.programada=?')
      .si(f.desde, "(i.fecha_inicio AT TIME ZONE 'America/Tegucigalpa')::date >= ?::date")
      .si(f.hasta, "(i.fecha_inicio AT TIME ZONE 'America/Tegucigalpa')::date <= ?::date");
    if (f.estado === 'abierta') c.add('i.fecha_fin IS NULL');
    if (f.estado === 'cerrada') c.add('i.fecha_fin IS NOT NULL');
    if (f.q !== undefined) c.add("(i.motivo ILIKE ? ESCAPE '\\' OR c.nombre ILIKE ? ESCAPE '\\' OR s.nombre ILIKE ? ESCAPE '\\')", ...Array(3).fill(likeLiteral(f.q)));
    const where = c.where('s.junta_id=$1');
    const total = (await this.connection.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${desdeTablas} WHERE ${where}`, c.values)).rows[0]!.n;
    const items = (await this.connection.query<InterrupcionItem>(
      `SELECT ${select} FROM ${desdeTablas} WHERE ${where} ORDER BY i.fecha_inicio DESC, i.interrupcion_id DESC
       LIMIT $${c.values.length + 1} OFFSET $${c.values.length + 2}`, [...c.values, f.limit, f.offset])).rows;
    // El resumen es de toda la junta y no depende de filtros ni paginación.
    const resumen = (await this.connection.query<InterrupcionesResponse['resumen']>(
      `SELECT count(*) FILTER (WHERE i.fecha_inicio <= now())::int AS "enCurso",
         count(*) FILTER (WHERE i.fecha_inicio > now())::int AS programadas,
         count(*) FILTER (WHERE NOT i.notificada)::int AS "sinNotificar"
       FROM ${desdeTablas} WHERE s.junta_id=$1 AND i.fecha_fin IS NULL`, [juntaId])).rows[0]!;
    return { items, total, resumen };
  }
}
