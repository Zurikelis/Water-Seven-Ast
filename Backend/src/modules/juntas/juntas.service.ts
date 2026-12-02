import { AppError } from '../../errors/app-error.js';
import type { CreateJuntaInput, UpdateJuntaInput } from './juntas.schema.js';

export type JuntaRecord = {
  id: number;
  nombre: string;
  departamento?: string | null;
  municipio?: string | null;
  direccion?: string | null;
  personeriaJuridica?: string | null;
  telefono?: string | null;
  correo?: string | null;
  logoBase64?: string | null;
  activa: boolean;
  fechaCreacion?: string;
};

export interface JuntasRepository {
  findAll(): Promise<JuntaRecord[]>;
  findById(id: number): Promise<JuntaRecord | null>;
  create(data: CreateJuntaInput): Promise<JuntaRecord>;
  update(id: number, data: UpdateJuntaInput): Promise<JuntaRecord>;
  setActive(id: number, activa: boolean): Promise<void>;
}

export class JuntasService {
  constructor(private readonly repository: JuntasRepository) {}

  async list(): Promise<JuntaRecord[]> {
    return this.repository.findAll();
  }

  async get(id: number): Promise<JuntaRecord> {
    const junta = await this.repository.findById(id);

    if (!junta) {
      throw new AppError('NOT_FOUND', 'La junta no existe');
    }

    return junta;
  }

  async create(data: CreateJuntaInput): Promise<JuntaRecord> {
    return this.repository.create(data);
  }

  async update(id: number, data: UpdateJuntaInput): Promise<JuntaRecord> {
    const cleanedEntries = Object.entries(data).filter(([, val]) => val !== undefined);
    if (cleanedEntries.length === 0) {
      throw new AppError('BAD_REQUEST', 'Debe indicar al menos un dato para actualizar');
    }

    await this.get(id);
    return this.repository.update(id, data);
  }

  async setActive(id: number, activa: boolean): Promise<void> {
    await this.get(id);
    await this.repository.setActive(id, activa);
  }
}
