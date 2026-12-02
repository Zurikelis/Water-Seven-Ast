import type { PagosPendientesQuery } from './pagos.schema.js';
import { AppError } from '../../errors/app-error.js';
import { dbCall } from './operacion.sql.js';
import type { PostgresPagosRepository } from './pagos.repository.js';
import type { PagoQuery, RegistrarPago } from './pagos.schema.js';

export class PagosService {
  constructor(private readonly repository: PostgresPagosRepository) {}
  pendientes(juntaId: number, q: PagosPendientesQuery) { return this.repository.pendientes(juntaId,q); }
  list(juntaId: number, q: PagoQuery) { return this.repository.list(juntaId, q); }
  async get(juntaId: number, pagoId: number) {
    const pago = await this.repository.find(juntaId, pagoId);
    if (!pago) throw new AppError('NOT_FOUND', 'El pago no existe en esta junta');
    return { ...pago, detalle: await this.repository.lineas(pagoId) };
  }
  async registrar(juntaId: number, conexionId: number, usuarioId: number, data: RegistrarPago, key?: string) {
    if (!await this.repository.conexionExiste(juntaId, conexionId)) throw new AppError('NOT_FOUND', 'La conexión no existe en esta junta');
    if (key) {
      if (!await this.repository.claimIdempotency(juntaId, key)) throw new AppError('CONFLICT', 'Hay un cobro en curso con esta clave; vuelva a intentar');
      const previous = await this.repository.findIdempotency(juntaId, key, conexionId, data.monto);
      if (previous) {
        if (!previous.matches) throw new AppError('CONFLICT', 'La clave de idempotencia ya se usó con otros datos');
        return { pago: await this.get(juntaId, previous.id), replayed: true };
      }
    }
    const id = await dbCall(async () => {
      try { return await this.repository.registrar(conexionId, usuarioId, data, key); }
      catch (error) {
        if (key && error && typeof error === 'object' && 'code' in error &&
          ((error.code === '23505' && (!('constraint' in error) || error.constraint == null || error.constraint === 'ux_pagos_junta_clave_idempotencia')) ||
            (error.code === 'P0001' && 'message' in error && typeof error.message === 'string' && error.message.includes('clave de idempotencia')))) {
          throw new AppError('CONFLICT', 'Hay un cobro en curso con esta clave; vuelva a intentar');
        }
        throw error;
      }
    });
    return { pago: await this.get(juntaId, id), replayed: false };
  }
  async anular(juntaId: number, pagoId: number, usuarioId: number, motivo: string) {
    if (!await this.repository.find(juntaId, pagoId, true)) throw new AppError('NOT_FOUND', 'El pago no existe en esta junta');
    await dbCall(() => this.repository.anular(pagoId, usuarioId, motivo));
    return this.get(juntaId, pagoId);
  }
  async verificar(juntaId: number, pagoId: number, usuarioId: number, aprobado: boolean) {
    if (!await this.repository.find(juntaId, pagoId, true)) throw new AppError('NOT_FOUND', 'El pago no existe en esta junta');
    await dbCall(() => this.repository.verificar(pagoId, usuarioId, aprobado));
    return this.get(juntaId, pagoId);
  }
}
