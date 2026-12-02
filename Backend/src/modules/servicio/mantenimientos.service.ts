import { AppError } from '../../errors/app-error.js';
import { tipoPorFirma, type TipoFoto } from './foto.js';
import type {
  CrearMantenimiento, EditarMantenimiento, EstadoMantenimiento, MantenimientoItem, MantenimientosFiltro, MantenimientosResponse,
} from './servicio.schema.js';

/** Flujo aprobado: resuelto y cancelado son finales. */
export const TRANSICIONES: Record<EstadoMantenimiento, EstadoMantenimiento[]> = {
  pendiente: ['en_proceso', 'cancelado'], en_proceso: ['resuelto', 'cancelado'], resuelto: [], cancelado: [],
};
const FINALES: EstadoMantenimiento[] = ['resuelto', 'cancelado'];

export type MantenimientoActual = { mantenimientoId: number; estado: EstadoMantenimiento; fechaReporte: string; sectorId: number | null };
export type MantenimientoNuevo = Omit<CrearMantenimiento, 'fechaReporte'> & { fechaReporte: string };
export type CambiosMantenimiento = Partial<Omit<EditarMantenimiento, 'fechaResolucion'>> & { fechaResolucion?: string };

export interface MantenimientosRepository {
  hoy(): Promise<string>;
  sector(juntaId: number, sectorId: number): Promise<{ activo: boolean } | null>;
  /** Bloquea (FOR UPDATE) solo si es de la junta. */
  bloquear(juntaId: number, id: number): Promise<MantenimientoActual | null>;
  crear(juntaId: number, datos: MantenimientoNuevo, usuarioId: number): Promise<number>;
  actualizar(id: number, cambios: CambiosMantenimiento): Promise<void>;
  obtener(juntaId: number, id: number): Promise<MantenimientoItem | null>;
  listar(juntaId: number, f: MantenimientosFiltro): Promise<MantenimientosResponse>;
  guardarFoto(id: number, foto: Buffer): Promise<void>;
  /** undefined = el mantenimiento no es de la junta; null = no tiene foto. */
  foto(juntaId: number, id: number): Promise<Buffer | null | undefined>;
}

const noExiste = () => new AppError('NOT_FOUND', 'El mantenimiento no existe en esta junta');
const futura = (campo: string) => new AppError('BAD_REQUEST', `La fecha de ${campo} no puede ser futura`);

export class MantenimientosService {
  constructor(private readonly repo: MantenimientosRepository) {}

  private async validarSector(juntaId: number, sectorId: number | null | undefined): Promise<void> {
    if (sectorId == null) return;
    const sector = await this.repo.sector(juntaId, sectorId);
    if (!sector) throw new AppError('NOT_FOUND', 'El sector no existe en esta junta');
    if (!sector.activo) throw new AppError('CONFLICT', 'El sector está inactivo');
  }

  private async abierto(juntaId: number, id: number): Promise<MantenimientoActual> {
    const actual = await this.repo.bloquear(juntaId, id);
    if (!actual) throw noExiste();
    if (FINALES.includes(actual.estado)) throw new AppError('CONFLICT', 'El mantenimiento ya está cerrado');
    return actual;
  }

  private async detalle(juntaId: number, id: number): Promise<MantenimientoItem> {
    const item = await this.repo.obtener(juntaId, id);
    if (!item) throw noExiste();
    return item;
  }

  async crear(juntaId: number, body: CrearMantenimiento, usuarioId: number): Promise<MantenimientoItem> {
    await this.validarSector(juntaId, body.sectorId);
    const hoy = await this.repo.hoy();
    const fechaReporte = body.fechaReporte ?? hoy;
    // Fechas civiles AAAA-MM-DD: el orden de texto es el cronológico.
    if (fechaReporte > hoy) throw futura('reporte');
    const id = await this.repo.crear(juntaId, { ...body, fechaReporte }, usuarioId);
    return this.detalle(juntaId, id);
  }

  async editar(juntaId: number, id: number, body: EditarMantenimiento): Promise<MantenimientoItem> {
    const actual = await this.abierto(juntaId, id);
    const cambia = body.estado !== undefined && body.estado !== actual.estado;
    if (cambia && !TRANSICIONES[actual.estado].includes(body.estado!)) throw new AppError('CONFLICT', 'Cambio de estado no permitido');
    const resuelve = cambia && body.estado === 'resuelto';
    // null equivale a no indicarla: Frontend envía el cuerpo completo con fechaResolucion: null.
    const fechaResolucion = body.fechaResolucion ?? undefined;
    if (fechaResolucion !== undefined && !resuelve) throw new AppError('BAD_REQUEST', 'La fecha de resolución solo se indica al resolver');
    // Solo se valida el sector si cambia: uno desactivado después no impide cerrar el registro.
    if (body.sectorId !== undefined && body.sectorId !== actual.sectorId) await this.validarSector(juntaId, body.sectorId);
    const hoy = await this.repo.hoy();
    if (body.fechaReporte !== undefined && body.fechaReporte > hoy) throw futura('reporte');
    const { fechaResolucion: _f, ...resto } = body;
    const cambios: CambiosMantenimiento = resto;
    if (resuelve) {
      const fecha = fechaResolucion ?? hoy;
      if (fecha < (body.fechaReporte ?? actual.fechaReporte)) throw new AppError('BAD_REQUEST', 'La fecha de resolución no puede ser anterior al reporte');
      if (fecha > hoy) throw futura('resolución');
      cambios.fechaResolucion = fecha;
    }
    if (Object.keys(cambios).length > 0) await this.repo.actualizar(id, cambios);
    return this.detalle(juntaId, id);
  }

  obtener(juntaId: number, id: number): Promise<MantenimientoItem> {
    return this.detalle(juntaId, id);
  }

  listar(juntaId: number, f: MantenimientosFiltro): Promise<MantenimientosResponse> {
    return this.repo.listar(juntaId, f);
  }

  async subirFoto(juntaId: number, id: number, foto: Buffer, declarado: TipoFoto): Promise<{ tipo: TipoFoto; bytes: number }> {
    await this.abierto(juntaId, id);
    const tipo = tipoPorFirma(foto);
    if (tipo === null || tipo !== declarado) throw new AppError('BAD_REQUEST', 'El archivo no es una imagen válida');
    await this.repo.guardarFoto(id, foto);
    return { tipo, bytes: foto.length };
  }

  async leerFoto(juntaId: number, id: number): Promise<{ foto: Buffer; tipo: TipoFoto }> {
    const foto = await this.repo.foto(juntaId, id);
    if (foto === undefined) throw noExiste();
    const tipo = foto === null ? null : tipoPorFirma(foto);
    if (foto === null || tipo === null) throw new AppError('NOT_FOUND', 'El mantenimiento no tiene foto');
    return { foto, tipo };
  }
}
