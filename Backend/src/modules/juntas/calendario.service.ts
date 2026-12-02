import { AppError } from '../../errors/app-error.js';
import type {
  CreateCalendarioInput,
  UpdateCalendarioInput,
} from './calendario.schema.js';

export type CalendarioRecord = {
  calendarioId: number;
  juntaId: number;
  sectorId: number;
  diaSemana: number;
  horaInicio: string;
  horaFin: string;
  activo: boolean;
  sectorNombre?: string | null;
};

export interface CalendarioRepository {
  findByJunta(juntaId: number, sectorId?: number): Promise<CalendarioRecord[]>;
  findById(juntaId: number, id: number): Promise<CalendarioRecord | null>;
  create(juntaId: number, data: CreateCalendarioInput): Promise<CalendarioRecord>;
  update(juntaId: number, id: number, data: UpdateCalendarioInput): Promise<CalendarioRecord>;
  setActive(juntaId: number, id: number, activo: boolean): Promise<void>;
}

export class CalendarioService {
  constructor(private readonly repository: CalendarioRepository) {}

  async list(juntaId: number, sectorId?: number): Promise<CalendarioRecord[]> {
    return this.repository.findByJunta(juntaId, sectorId);
  }

  async get(juntaId: number, id: number): Promise<CalendarioRecord> {
    const calendario = await this.repository.findById(juntaId, id);

    if (!calendario) {
      throw new AppError('NOT_FOUND', 'El horario de distribución no existe');
    }

    return calendario;
  }

  async create(juntaId: number, data: CreateCalendarioInput): Promise<CalendarioRecord> {
    if (data.diaSemana < 1 || data.diaSemana > 7) {
      throw new AppError('BAD_REQUEST', 'El día de la semana debe ser del 1 al 7');
    }
    if (data.horaFin <= data.horaInicio) {
      throw new AppError('BAD_REQUEST', 'La hora final debe ser posterior a la inicial');
    }
    return this.repository.create(juntaId, data);
  }

  async update(
    juntaId: number,
    id: number,
    data: UpdateCalendarioInput,
  ): Promise<CalendarioRecord> {
    const cleaned = Object.entries(data).filter(([, v]) => v !== undefined);
    if (cleaned.length === 0) {
      throw new AppError('BAD_REQUEST', 'Debe indicar al menos un dato para actualizar');
    }

    const existing = await this.get(juntaId, id);

    if (data.diaSemana !== undefined && (data.diaSemana < 1 || data.diaSemana > 7)) {
      throw new AppError('BAD_REQUEST', 'El día de la semana debe ser del 1 al 7');
    }

    const horaInicio = data.horaInicio ?? existing.horaInicio;
    const horaFin = data.horaFin ?? existing.horaFin;

    if (horaFin <= horaInicio) {
      throw new AppError('BAD_REQUEST', 'La hora final debe ser posterior a la inicial');
    }

    return this.repository.update(juntaId, id, data);
  }

  async setActive(juntaId: number, id: number, activo: boolean): Promise<void> {
    await this.get(juntaId, id);
    await this.repository.setActive(juntaId, id, activo);
  }
}
