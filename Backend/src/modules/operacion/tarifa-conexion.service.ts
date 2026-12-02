import type { TarifaConexionRepository } from './tarifa-conexion.repository.js';
import type { TarifaConexionQuery } from './tarifa-conexion.schema.js';
import { AppError } from '../../errors/app-error.js';
import { dbCall } from './operacion.sql.js';
export class TarifaConexionService {
  constructor(private readonly repository: TarifaConexionRepository) {}
  list(juntaId: number, q: TarifaConexionQuery) { return this.repository.list(juntaId,q); }
  async detail(juntaId: number, conexionId: number) {
    const row = await this.repository.detail(juntaId,conexionId);
    if (!row) throw new AppError('NOT_FOUND','La conexión no existe en esta junta');
    // Tarifa que aplicaría al quitar la excepción: la del perfil (tercera edad y cisterna), como fn_tarifa_conexion sin excepción.
    const { sinExcepcionTipoId, sinExcepcionTarifa, sinExcepcionNombre, sinExcepcionMonto, ...detail } = row;
    return { ...detail, tarifaSinExcepcion: sinExcepcionTipoId === null ? null
      : { tipoTarifaId: sinExcepcionTipoId, tarifa: sinExcepcionTarifa, tipoTarifaNombre: sinExcepcionNombre, montoVigente: sinExcepcionMonto } };
  }
  async update(juntaId: number, conexionId: number, tipoTarifaId: number | null) {
    const row = await this.repository.lock(juntaId,conexionId);
    if (!row) throw new AppError('NOT_FOUND','La conexión no existe en esta junta');
    if (row.estado === 'cancelada') throw new AppError('CONFLICT','Una conexión cancelada no admite excepción de tarifa');
    if (tipoTarifaId !== null) {
      const tipo = await this.repository.tipo(juntaId,tipoTarifaId);
      if (!tipo) throw new AppError('NOT_FOUND','El tipo de tarifa no existe en esta junta');
      if (tipo.estado !== 'activo') throw new AppError('CONFLICT','El tipo de tarifa está inactivo');
    }
    await dbCall(() => this.repository.update(juntaId,conexionId,tipoTarifaId));
    return { previous: row.tipoTarifaId, detail: await this.detail(juntaId,conexionId) };
  }
}
