import { AppError } from '../../errors/app-error.js';
import type { CrearInterrupcion, EditarInterrupcion, InterrupcionItem, InterrupcionesFiltro, InterrupcionesResponse } from './servicio.schema.js';

/** activa = la calle y su sector están activos. */
export type CalleJunta = { calleId: number; activa: boolean };
export type InterrupcionActual = {
  interrupcionId: number; calleId: number; fechaInicio: string; fechaFin: string | null; notificada: boolean; medioNotificacion: string | null;
};
export type InterrupcionNueva = {
  calleId: number; motivo: string; programada: boolean; fechaInicio: string; fechaFin: string | null; notificada: boolean; medioNotificacion: string | null;
};
export type CambiosInterrupcion = Partial<InterrupcionNueva>;

export interface InterrupcionesRepository {
  /** Calle de un sector de la junta, o null. */
  calle(juntaId: number, calleId: number): Promise<CalleJunta | null>;
  /** Bloquea (FOR UPDATE) la interrupción solo si su calle es de la junta. */
  bloquear(juntaId: number, id: number): Promise<InterrupcionActual | null>;
  crear(datos: InterrupcionNueva, usuarioId: number): Promise<number>;
  actualizar(id: number, cambios: CambiosInterrupcion): Promise<void>;
  obtener(juntaId: number, id: number): Promise<InterrupcionItem>;
  listar(juntaId: number, f: InterrupcionesFiltro): Promise<InterrupcionesResponse>;
}

// Solo se comparan instantes para ordenarlos; nunca se usa Number para dinero.
const mismoInstante = (a: string, b: string) => Date.parse(a) === Date.parse(b);
function validarFechas(inicio: string, fin: string | null | undefined): void {
  if (fin != null && Date.parse(fin) <= Date.parse(inicio)) throw new AppError('BAD_REQUEST', 'La fecha de fin debe ser posterior al inicio');
}

export class InterrupcionesService {
  constructor(private readonly repo: InterrupcionesRepository) {}

  private async validarCalle(juntaId: number, calleId: number): Promise<void> {
    const calle = await this.repo.calle(juntaId, calleId);
    if (!calle) throw new AppError('NOT_FOUND', 'La calle no existe en esta junta');
    if (!calle.activa) throw new AppError('CONFLICT', 'La calle está inactiva');
  }

  async crear(juntaId: number, body: CrearInterrupcion, usuarioId: number): Promise<InterrupcionItem> {
    await this.validarCalle(juntaId, body.calleId);
    validarFechas(body.fechaInicio, body.fechaFin);
    const id = await this.repo.crear({
      calleId: body.calleId, motivo: body.motivo, programada: body.programada, fechaInicio: body.fechaInicio,
      fechaFin: body.fechaFin ?? null, notificada: body.notificada,
      medioNotificacion: body.notificada ? body.medioNotificacion ?? null : null,
    }, usuarioId);
    return this.repo.obtener(juntaId, id);
  }

  async editar(juntaId: number, id: number, body: EditarInterrupcion): Promise<InterrupcionItem> {
    const actual = await this.repo.bloquear(juntaId, id);
    if (!actual) throw new AppError('NOT_FOUND', 'La interrupción no existe en esta junta');
    const cambios: CambiosInterrupcion = {};
    if (body.calleId !== undefined && body.calleId !== actual.calleId) cambios.calleId = body.calleId;
    if (body.fechaInicio !== undefined && !mismoInstante(body.fechaInicio, actual.fechaInicio)) cambios.fechaInicio = body.fechaInicio;
    if (body.fechaFin !== undefined) cambios.fechaFin = body.fechaFin;
    if (actual.fechaFin !== null && (cambios.calleId !== undefined || cambios.fechaInicio !== undefined || cambios.fechaFin === null)) {
      throw new AppError('CONFLICT', 'La interrupción ya está cerrada');
    }
    if (body.motivo !== undefined) cambios.motivo = body.motivo;
    if (body.programada !== undefined) cambios.programada = body.programada;
    if (body.notificada !== undefined) cambios.notificada = body.notificada;
    if (body.medioNotificacion !== undefined) cambios.medioNotificacion = body.medioNotificacion;
    const notificada = body.notificada ?? actual.notificada;
    if (!notificada && (body.notificada !== undefined || body.medioNotificacion !== undefined)) cambios.medioNotificacion = null;

    if (cambios.calleId !== undefined) await this.validarCalle(juntaId, cambios.calleId);
    validarFechas(cambios.fechaInicio ?? actual.fechaInicio, cambios.fechaFin !== undefined ? cambios.fechaFin : actual.fechaFin);
    if (Object.keys(cambios).length > 0) await this.repo.actualizar(id, cambios);
    return this.repo.obtener(juntaId, id);
  }

  listar(juntaId: number, f: InterrupcionesFiltro): Promise<InterrupcionesResponse> {
    return this.repo.listar(juntaId, f);
  }
}
