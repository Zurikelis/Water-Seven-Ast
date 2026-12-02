import { AppError } from '../../errors/app-error.js';
import { hayNombreRepetido, nombreRepetidoError } from '../../errors/nombres.js';
import type {
  SectorInput,
  UpdateSectorInput,
  CalleInput,
  UpdateCalleInput,
  TipoTarifaInput,
  UpdateTipoTarifaInput,
  TarifaInput,
  UpdateTarifaInput,
} from './catalogos.schema.js';
import type {
  CreateCalendarioInput,
  UpdateCalendarioInput,
} from './calendario.schema.js';
import type { CalendarioRecord } from './calendario.service.js';

export type SectorRecord = {
  sectorId: number;
  juntaId: number;
  nombre: string;
  activo: boolean;
};

export type CalleRecord = {
  calleId: number;
  juntaId: number;
  sectorId: number | null;
  nombre: string;
  activa: boolean;
  sectorNombre?: string | null;
};

export type TipoTarifaRecord = {
  requiereTerceraEdad?: boolean;
  requiereCisterna?: boolean;
  codigo?: string;
  tipoTarifaId: number;
  juntaId: number;
  nombre: string;
  descripcion: string | null;
  activo: boolean;
};

export type TarifaRecord = {
  tarifaId: number;
  juntaId: number;
  tipoTarifaId: number;
  montoMensual: number;
  vigenteDesde: string;
  vigenteHasta: string | null;
  tipoTarifaNombre?: string | null;
  estado?: 'activa' | 'cancelada';
  canceladaEn?: string | null;
  motivoCancelacion?: string | null;
};

// Aliases for compatibility
export type CatalogoRecord = SectorRecord;

export interface CatalogosRepository {
  // Sectores
  listarSectores(juntaId: number): Promise<SectorRecord[]>;
  findSectorById(juntaId: number, sectorId: number): Promise<SectorRecord | null>;
  crearSector(juntaId: number, data: SectorInput): Promise<SectorRecord>;
  actualizarSector(juntaId: number, sectorId: number, data: UpdateSectorInput): Promise<SectorRecord>;
  cambiarEstadoSector(juntaId: number, sectorId: number, activo: boolean): Promise<void>;

  // Calles
  listarCalles(juntaId: number, sectorId?: number): Promise<CalleRecord[]>;
  findCalleById(juntaId: number, calleId: number): Promise<CalleRecord | null>;
  crearCalle(juntaId: number, data: CalleInput): Promise<CalleRecord>;
  actualizarCalle(juntaId: number, calleId: number, data: UpdateCalleInput): Promise<CalleRecord>;
  cambiarEstadoCalle(juntaId: number, calleId: number, activa: boolean): Promise<void>;

  // Tipos de tarifa
  listarTiposTarifa(juntaId: number): Promise<TipoTarifaRecord[]>;
  findTipoTarifaById(juntaId: number, tipoTarifaId: number): Promise<TipoTarifaRecord | null>;
  crearTipoTarifa(juntaId: number, data: TipoTarifaInput): Promise<TipoTarifaRecord>;
  actualizarTipoTarifa(juntaId: number, tipoTarifaId: number, data: UpdateTipoTarifaInput): Promise<TipoTarifaRecord>;
  cambiarEstadoTipoTarifa(juntaId: number, tipoTarifaId: number, activo: boolean): Promise<void>;

  // Tarifas
  listarTarifas(juntaId: number, tipoTarifaId?: number): Promise<TarifaRecord[]>;
  findTarifaById(juntaId: number, tarifaId: number): Promise<TarifaRecord | null>;
  crearTarifa(juntaId: number, data: TarifaInput): Promise<TarifaRecord>;
  actualizarTarifa(juntaId: number, tarifaId: number, data: UpdateTarifaInput): Promise<TarifaRecord>;

  // Calendario (dentro de Catálogos)
  listarCalendario?(juntaId: number, sectorId?: number): Promise<CalendarioRecord[]>;
  findCalendarioById?(juntaId: number, calendarioId: number): Promise<CalendarioRecord | null>;
  crearCalendario?(juntaId: number, data: CreateCalendarioInput): Promise<CalendarioRecord>;
  actualizarCalendario?(juntaId: number, calendarioId: number, data: UpdateCalendarioInput): Promise<CalendarioRecord>;
  cambiarEstadoCalendario?(juntaId: number, calendarioId: number, activo: boolean): Promise<void>;
}

export class CatalogosService {
  constructor(private readonly repository: CatalogosRepository) {}

  // ==================== SECTORES ====================
  async listarSectores(juntaId: number): Promise<SectorRecord[]> {
    return this.repository.listarSectores(juntaId);
  }

  async getSector(juntaId: number, sectorId: number): Promise<SectorRecord> {
    const sector = await this.repository.findSectorById(juntaId, sectorId);
    if (!sector) {
      throw new AppError('NOT_FOUND', 'El sector no existe en esta junta');
    }
    return sector;
  }

  /** Sectores y tipos: nombre único por junta; calles: único dentro del sector (sin distinguir mayúsculas, acentos ni espacios; cuentan también los inactivos). */
  private async verificarSectorLibre(juntaId: number, nombre: string | undefined, excluirId?: number) {
    if (nombre === undefined) return;
    if (hayNombreRepetido(await this.repository.listarSectores(juntaId), nombre, (s) => s.nombre, (s) => s.sectorId, excluirId)) {
      throw nombreRepetidoError('Ya existe un sector con ese nombre en la junta', 'nombre');
    }
  }

  async crearSector(juntaId: number, data: SectorInput): Promise<SectorRecord> {
    await this.verificarSectorLibre(juntaId, data.nombre);
    return this.repository.crearSector(juntaId, data);
  }

  async actualizarSector(
    juntaId: number,
    sectorId: number,
    data: UpdateSectorInput,
  ): Promise<SectorRecord> {
    const cleaned = Object.entries(data).filter(([, v]) => v !== undefined);
    if (cleaned.length === 0) {
      throw new AppError('BAD_REQUEST', 'Debe indicar al menos un campo para actualizar');
    }
    await this.getSector(juntaId, sectorId);
    await this.verificarSectorLibre(juntaId, data.nombre, sectorId);
    return this.repository.actualizarSector(juntaId, sectorId, data);
  }

  async cambiarEstadoSector(
    juntaId: number,
    sectorId: number,
    activo: boolean,
  ): Promise<void> {
    await this.getSector(juntaId, sectorId);
    await this.repository.cambiarEstadoSector(juntaId, sectorId, activo);
  }

  // ==================== CALLES ====================
  async listarCalles(juntaId: number, sectorId?: number): Promise<CalleRecord[]> {
    return this.repository.listarCalles(juntaId, sectorId);
  }

  async getCalle(juntaId: number, calleId: number): Promise<CalleRecord> {
    const calle = await this.repository.findCalleById(juntaId, calleId);
    if (!calle) {
      throw new AppError('NOT_FOUND', 'La calle no existe en esta junta');
    }
    return calle;
  }

  private async verificarCalleLibre(juntaId: number, sectorId: number | null | undefined, nombre: string | undefined, excluirId?: number) {
    if (nombre === undefined || sectorId === null || sectorId === undefined) return;
    if (hayNombreRepetido(await this.repository.listarCalles(juntaId, sectorId), nombre, (c) => c.nombre, (c) => c.calleId, excluirId)) {
      throw nombreRepetidoError('Ya existe una calle con ese nombre en el sector', 'nombre');
    }
  }

  async crearCalle(juntaId: number, data: CalleInput): Promise<CalleRecord> {
    if (data.sectorId) {
      // Validar que el sector exista y pertenezca a la misma junta
      await this.getSector(juntaId, data.sectorId);
    }
    await this.verificarCalleLibre(juntaId, data.sectorId, data.nombre);
    return this.repository.crearCalle(juntaId, data);
  }

  async actualizarCalle(
    juntaId: number,
    calleId: number,
    data: UpdateCalleInput,
  ): Promise<CalleRecord> {
    const cleaned = Object.entries(data).filter(([, v]) => v !== undefined);
    if (cleaned.length === 0) {
      throw new AppError('BAD_REQUEST', 'Debe indicar al menos un campo para actualizar');
    }
    const actual = await this.getCalle(juntaId, calleId);
    if (data.sectorId !== undefined && data.sectorId !== null) {
      await this.getSector(juntaId, data.sectorId);
    }
    // El nombre y el sector que quedarán: solo se comprueba si cambia alguno de los dos.
    if (data.nombre !== undefined || data.sectorId !== undefined) {
      await this.verificarCalleLibre(juntaId, data.sectorId ?? actual.sectorId, data.nombre ?? actual.nombre, calleId);
    }
    return this.repository.actualizarCalle(juntaId, calleId, data);
  }

  async cambiarEstadoCalle(
    juntaId: number,
    calleId: number,
    activa: boolean,
  ): Promise<void> {
    await this.getCalle(juntaId, calleId);
    await this.repository.cambiarEstadoCalle(juntaId, calleId, activa);
  }

  // ==================== TIPOS DE TARIFA ====================
  async listarTiposTarifa(juntaId: number): Promise<TipoTarifaRecord[]> {
    return this.repository.listarTiposTarifa(juntaId);
  }

  async getTipoTarifa(juntaId: number, tipoTarifaId: number): Promise<TipoTarifaRecord> {
    const tipo = await this.repository.findTipoTarifaById(juntaId, tipoTarifaId);
    if (!tipo) {
      throw new AppError('NOT_FOUND', 'El tipo de tarifa no existe en esta junta');
    }
    return tipo;
  }

  private async verificarTipoLibre(juntaId: number, nombre: string | undefined, excluirId?: number) {
    if (nombre === undefined) return;
    if (hayNombreRepetido(await this.repository.listarTiposTarifa(juntaId), nombre, (t) => t.nombre, (t) => t.tipoTarifaId, excluirId)) {
      throw nombreRepetidoError('Ya existe un tipo de tarifa con ese nombre en la junta', 'nombre');
    }
  }

  async crearTipoTarifa(juntaId: number, data: TipoTarifaInput): Promise<TipoTarifaRecord> {
    await this.verificarTipoLibre(juntaId, data.nombre);
    return this.repository.crearTipoTarifa(juntaId, data);
  }

  async actualizarTipoTarifa(
    juntaId: number,
    tipoTarifaId: number,
    data: UpdateTipoTarifaInput,
  ): Promise<TipoTarifaRecord> {
    const cleaned = Object.entries(data).filter(([, v]) => v !== undefined);
    if (cleaned.length === 0) {
      throw new AppError('BAD_REQUEST', 'Debe indicar al menos un campo para actualizar');
    }
    await this.getTipoTarifa(juntaId, tipoTarifaId);
    await this.verificarTipoLibre(juntaId, data.nombre, tipoTarifaId);
    return this.repository.actualizarTipoTarifa(juntaId, tipoTarifaId, data);
  }

  async cambiarEstadoTipoTarifa(
    juntaId: number,
    tipoTarifaId: number,
    activo: boolean,
  ): Promise<void> {
    await this.getTipoTarifa(juntaId, tipoTarifaId);
    await this.repository.cambiarEstadoTipoTarifa(juntaId, tipoTarifaId, activo);
  }

  // ==================== TARIFAS CON VIGENCIA ====================
  async listarTarifas(juntaId: number, tipoTarifaId?: number): Promise<TarifaRecord[]> {
    return this.repository.listarTarifas(juntaId, tipoTarifaId);
  }

  async consultarTarifasPorTipo(juntaId: number, tipoTarifaId: number): Promise<TarifaRecord[]> {
    await this.getTipoTarifa(juntaId, tipoTarifaId);
    return this.repository.listarTarifas(juntaId, tipoTarifaId);
  }

  async getTarifa(juntaId: number, tarifaId: number): Promise<TarifaRecord> {
    const tarifa = await this.repository.findTarifaById(juntaId, tarifaId);
    if (!tarifa) {
      throw new AppError('NOT_FOUND', 'La tarifa no existe en esta junta');
    }
    return tarifa;
  }

  async crearTarifa(juntaId: number, data: TarifaInput): Promise<TarifaRecord> {
    // Validar que el tipo de tarifa exista en la junta
    await this.getTipoTarifa(juntaId, data.tipoTarifaId);
    if (data.montoMensual < 0) {
      throw new AppError('BAD_REQUEST', 'El monto mensual no puede ser negativo');
    }
    if (data.vigenteHasta && data.vigenteHasta < data.vigenteDesde) {
      throw new AppError('BAD_REQUEST', 'La fecha final no puede ser anterior a la inicial');
    }
    return this.repository.crearTarifa(juntaId, data);
  }

  async actualizarTarifa(
    juntaId: number,
    tarifaId: number,
    data: UpdateTarifaInput,
  ): Promise<TarifaRecord> {
    const cleaned = Object.entries(data).filter(([, v]) => v !== undefined);
    if (cleaned.length === 0) {
      throw new AppError('BAD_REQUEST', 'Debe indicar al menos un campo para actualizar');
    }
    const existing = await this.getTarifa(juntaId, tarifaId);
    if (data.tipoTarifaId !== undefined) {
      await this.getTipoTarifa(juntaId, data.tipoTarifaId);
    }
    if (data.montoMensual !== undefined && data.montoMensual < 0) {
      throw new AppError('BAD_REQUEST', 'El monto mensual no puede ser negativo');
    }
    const desde = data.vigenteDesde ?? existing.vigenteDesde;
    const hasta = data.vigenteHasta !== undefined ? data.vigenteHasta : existing.vigenteHasta;
    if (hasta && hasta < desde) {
      throw new AppError('BAD_REQUEST', 'La fecha final no puede ser anterior a la inicial');
    }
    return this.repository.actualizarTarifa(juntaId, tarifaId, data);
  }

  // ==================== CALENDARIO DE DISTRIBUCIÓN ====================
  async listarCalendario(juntaId: number, sectorId?: number): Promise<CalendarioRecord[]> {
    if (!this.repository.listarCalendario) {
      throw new AppError('INTERNAL_ERROR', 'Operación de calendario no soportada por el repositorio');
    }
    return this.repository.listarCalendario(juntaId, sectorId);
  }

  async getCalendario(juntaId: number, calendarioId: number): Promise<CalendarioRecord> {
    if (!this.repository.findCalendarioById) {
      throw new AppError('INTERNAL_ERROR', 'Operación de calendario no soportada por el repositorio');
    }
    const cal = await this.repository.findCalendarioById(juntaId, calendarioId);
    if (!cal) {
      throw new AppError('NOT_FOUND', 'El horario de distribución no existe en esta junta');
    }
    return cal;
  }

  async crearCalendario(juntaId: number, data: CreateCalendarioInput): Promise<CalendarioRecord> {
    // Validar sector en la junta
    await this.getSector(juntaId, data.sectorId);
    if (data.diaSemana < 1 || data.diaSemana > 7) {
      throw new AppError('BAD_REQUEST', 'El día de la semana debe ser del 1 al 7');
    }
    if (data.horaFin <= data.horaInicio) {
      throw new AppError('BAD_REQUEST', 'La hora final debe ser posterior a la inicial');
    }
    if (!this.repository.crearCalendario) {
      throw new AppError('INTERNAL_ERROR', 'Operación de calendario no soportada por el repositorio');
    }
    return this.repository.crearCalendario(juntaId, data);
  }

  async actualizarCalendario(
    juntaId: number,
    calendarioId: number,
    data: UpdateCalendarioInput,
  ): Promise<CalendarioRecord> {
    const cleaned = Object.entries(data).filter(([, v]) => v !== undefined);
    if (cleaned.length === 0) {
      throw new AppError('BAD_REQUEST', 'Debe indicar al menos un campo para actualizar');
    }
    const existing = await this.getCalendario(juntaId, calendarioId);
    if (data.sectorId !== undefined) {
      await this.getSector(juntaId, data.sectorId);
    }
    if (data.diaSemana !== undefined && (data.diaSemana < 1 || data.diaSemana > 7)) {
      throw new AppError('BAD_REQUEST', 'El día de la semana debe ser del 1 al 7');
    }
    const hInicio = data.horaInicio ?? existing.horaInicio;
    const hFin = data.horaFin ?? existing.horaFin;
    if (hFin <= hInicio) {
      throw new AppError('BAD_REQUEST', 'La hora final debe ser posterior a la inicial');
    }
    if (!this.repository.actualizarCalendario) {
      throw new AppError('INTERNAL_ERROR', 'Operación de calendario no soportada por el repositorio');
    }
    return this.repository.actualizarCalendario(juntaId, calendarioId, data);
  }

  async cambiarEstadoCalendario(
    juntaId: number,
    calendarioId: number,
    activo: boolean,
  ): Promise<void> {
    await this.getCalendario(juntaId, calendarioId);
    if (!this.repository.cambiarEstadoCalendario) {
      throw new AppError('INTERNAL_ERROR', 'Operación de calendario no soportada por el repositorio');
    }
    await this.repository.cambiarEstadoCalendario(juntaId, calendarioId, activo);
  }
}
