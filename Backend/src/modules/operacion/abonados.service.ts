import { AppError } from '../../errors/app-error.js';
import type { PostgresAbonadosRepository } from './abonados.repository.js';
import type { AbonadoQuery, CreateAbonado, UpdateAbonado } from './abonados.schema.js';
import { dbCall } from './operacion.sql.js';

export class AbonadosService {
  constructor(private readonly repository: PostgresAbonadosRepository) {}
  list(juntaId: number, q: AbonadoQuery) { return this.repository.list(juntaId, q); }
  private async existing(juntaId: number, id: number) {
    const row = await this.repository.find(juntaId, id, true);
    if (!row) throw new AppError('NOT_FOUND', 'El abonado no existe en esta junta');
    return row;
  }
  private async tarifa(juntaId: number, tipoTarifaId: number) {
    if (!await this.repository.tipoTarifaActivo(juntaId, tipoTarifaId)) throw new AppError('NOT_FOUND', 'El tipo de tarifa no existe o está inactivo en esta junta');
  }
  async get(juntaId: number, id: number) {
    const row = await this.repository.find(juntaId, id);
    if (!row) throw new AppError('NOT_FOUND', 'El abonado no existe en esta junta');
    return { ...row, conexiones: await this.repository.conexionesDe(juntaId, id) };
  }
  async create(juntaId: number, data: CreateAbonado) {
    await this.tarifa(juntaId, data.tipoTarifaId);
    const id = await dbCall(() => this.repository.insert(juntaId, data), 'BAD_REQUEST');
    return (await this.repository.find(juntaId, id))!;
  }
  async update(juntaId: number, id: number, data: UpdateAbonado) {
    await this.existing(juntaId, id);
    if (data.tipoTarifaId !== undefined) await this.tarifa(juntaId, data.tipoTarifaId);
    await dbCall(() => this.repository.update(juntaId, id, data), 'BAD_REQUEST');
    return (await this.repository.find(juntaId, id))!;
  }
  async setActive(juntaId: number, id: number, activo: boolean) {
    await this.existing(juntaId, id);
    if (!activo && await this.repository.conexionesVivas(juntaId, id) > 0) {
      throw new AppError('CONFLICT', 'El abonado tiene conexiones vigentes; cancélelas antes de desactivarlo');
    }
    await this.repository.setEstado(juntaId, id, activo ? 'activo' : 'inactivo');
  }
}
