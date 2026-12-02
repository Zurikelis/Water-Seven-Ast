import { AppError } from '../../errors/app-error.js';
import type { PostgresConexionesRepository } from './conexiones.repository.js';
import type { ConexionQuery, CreateConexion, SuspenderInput, UpdateConexion } from './conexiones.schema.js';
import { dbCall } from './operacion.sql.js';

export class ConexionesService {
  constructor(private readonly repository: PostgresConexionesRepository) {}
  list(juntaId: number, q: ConexionQuery) { return this.repository.list(juntaId, q); }
  async get(juntaId: number, id: number) {
    const row = await this.repository.detalle(juntaId, id);
    if (!row) throw new AppError('NOT_FOUND', 'La conexión no existe en esta junta');
    return row;
  }
  private async locked(juntaId: number, id: number) {
    const row = await this.repository.find(juntaId, id, true);
    if (!row) throw new AppError('NOT_FOUND', 'La conexión no existe en esta junta');
    return row;
  }
  private async relations(juntaId: number, d: { abonadoId?: number; sectorId?: number; calleId?: number | null; tipoTarifaId?: number | null }, sectorForStreet?: number) {
    if (d.abonadoId !== undefined && !await this.repository.abonadoActivo(juntaId, d.abonadoId)) throw new AppError('NOT_FOUND', 'El abonado activo no existe en esta junta');
    if (d.sectorId !== undefined && !await this.repository.sectorActivo(juntaId, d.sectorId)) throw new AppError('NOT_FOUND', 'El sector activo no existe en esta junta');
    const sector = d.sectorId ?? sectorForStreet;
    if (d.calleId != null && (sector === undefined || !await this.repository.calleDelSector(sector, d.calleId))) throw new AppError('NOT_FOUND', 'La calle no pertenece al sector indicado');
    if (d.tipoTarifaId != null && !await this.repository.tipoTarifaActivo(juntaId, d.tipoTarifaId)) throw new AppError('NOT_FOUND', 'El tipo de tarifa no existe o está inactivo en esta junta');
  }
  async create(juntaId: number, data: CreateConexion) {
    await this.relations(juntaId, data);
    const id = await dbCall(() => this.repository.insert(juntaId, data), 'BAD_REQUEST');
    return (await this.repository.find(juntaId, id))!;
  }
  async update(juntaId: number, id: number, data: UpdateConexion) {
    const current = await this.locked(juntaId, id);
    if (current.estado === 'cancelada') throw new AppError('CONFLICT', 'Una conexión cancelada no se puede editar');
    await this.relations(juntaId, { ...data, calleId: data.calleId === undefined ? current.calleId : data.calleId }, current.sectorId);
    await dbCall(() => this.repository.update(juntaId, id, data), 'BAD_REQUEST');
    return (await this.repository.find(juntaId, id))!;
  }
  async activar(juntaId: number, id: number) {
    const current = await this.locked(juntaId, id);
    if (current.estado !== 'solicitada') throw new AppError('CONFLICT', `Solo se activa una conexión solicitada (estado: ${current.estado})`);
    if (!current.requisitosCompletos) throw new AppError('CONFLICT', 'La conexión no tiene los requisitos completos');
    await this.repository.activar(juntaId, id);
    return (await this.repository.find(juntaId, id))!;
  }
  async suspender(juntaId: number, id: number, usuarioId: number, input: SuspenderInput) {
    const current = await this.locked(juntaId, id);
    // Antes del procedimiento: si no llega al umbral y no se fuerza, se dice cuánto debe y desde cuándo suspende la junta.
    if (!input.forzar && current.estado === 'activa') {
      const mora = await this.repository.mesesYUmbral(juntaId, id);
      if (mora && mora.meses < mora.umbral) {
        throw new AppError('CONFLICT', `Debe ${mora.meses} mes(es); la junta suspende desde ${mora.umbral}`, { mesesAdeudados: mora.meses, mesesSuspension: mora.umbral });
      }
    }
    return dbCall(() => this.repository.suspender(id, usuarioId, input.motivo, input.forzar));
  }
  async reconectar(juntaId: number, id: number, usuarioId: number) {
    await this.locked(juntaId, id);
    return dbCall(() => this.repository.reconectar(id, usuarioId));
  }
  async cancelar(juntaId: number, id: number, motivo: string | undefined) {
    const current = await this.locked(juntaId, id);
    if (current.estado === 'cancelada') throw new AppError('CONFLICT', 'La conexión ya está cancelada');
    await this.repository.cancelar(juntaId, id, motivo);
    return (await this.repository.find(juntaId, id))!;
  }
}
