import { AppError } from '../../errors/app-error.js';
import type { PostgresCargosRepository } from './cargos.repository.js';
import type { CargoQuery, PegueInput } from './cargos.schema.js';
import { dbCall } from './operacion.sql.js';

export class CargosService {
  constructor(private readonly repository: PostgresCargosRepository) {}
  private async conexion(juntaId: number, conexionId: number) {
    const row = await this.repository.conexion(juntaId, conexionId, true);
    if (!row) throw new AppError('NOT_FOUND', 'La conexión no existe en esta junta');
    return row;
  }
  list(juntaId: number, q: CargoQuery) {
    return this.repository.list(juntaId, q);
  }
  async detail(juntaId: number, cargoId: number) {
    const result = await this.repository.detail(juntaId,cargoId);
    if (!result) throw new AppError('NOT_FOUND', 'El cargo no existe en esta junta');
    return result;
  }
  generarMensualidades(juntaId: number, periodo: string, usuarioId: number) {
    return dbCall(() => this.repository.generarMensualidades(juntaId, periodo, usuarioId));
  }
  async anticipados(juntaId: number, conexionId: number, meses: number, usuarioId: number) {
    await this.conexion(juntaId, conexionId);
    return dbCall(() => this.repository.generarAnticipados(conexionId, meses, usuarioId));
  }
  async crearPegue(juntaId: number, conexionId: number, usuarioId: number, data: PegueInput) {
    const conexion = await this.conexion(juntaId, conexionId);
    if (conexion.estado === 'cancelada') throw new AppError('CONFLICT', 'No se cobra pegue a una conexión cancelada');
    const id = await this.repository.insertPegue(juntaId, conexionId, usuarioId, data);
    return (await this.repository.find(juntaId, id))!;
  }
  async anular(juntaId: number, cargoId: number, usuarioId: number, motivo: string) {
    const cargo = await this.repository.find(juntaId, cargoId, true);
    if (!cargo) throw new AppError('NOT_FOUND', 'El cargo no existe en esta junta');
    if (cargo.estado === 'anulado') throw new AppError('CONFLICT', 'El cargo ya está anulado');
    if (cargo.estado !== 'pendiente') throw new AppError('CONFLICT', 'El cargo tiene pagos aplicados; anule primero los pagos');
    await this.repository.anular(cargoId, usuarioId, motivo);
    return (await this.repository.find(juntaId, cargoId))!;
  }
}
