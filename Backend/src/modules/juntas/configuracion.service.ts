import { AppError } from '../../errors/app-error.js';
import type {
  ConfiguracionJuntaInput,
  UpdateConfiguracionJuntaInput,
} from './configuracion.schema.js';

export interface ConfiguracionRepository {
  findByJuntaId(juntaId: number): Promise<ConfiguracionJuntaInput | null>;
  save(
    juntaId: number,
    data: ConfiguracionJuntaInput,
  ): Promise<ConfiguracionJuntaInput>;
}

export class ConfiguracionService {
  constructor(private readonly repository: ConfiguracionRepository) {}

  async get(juntaId: number): Promise<ConfiguracionJuntaInput> {
    const configuracion = await this.repository.findByJuntaId(juntaId);

    if (!configuracion) {
      throw new AppError(
        'NOT_FOUND',
        'La configuración de la junta no existe',
      );
    }

    return configuracion;
  }

  async update(
    juntaId: number,
    data: ConfiguracionJuntaInput,
  ): Promise<ConfiguracionJuntaInput> {
    return this.repository.save(juntaId, data);
  }

  async updatePartial(
    juntaId: number,
    data: UpdateConfiguracionJuntaInput,
  ): Promise<ConfiguracionJuntaInput> {
    const existing = await this.get(juntaId);
    const merged: ConfiguracionJuntaInput = {
      mesesSuspension: data.mesesSuspension ?? existing.mesesSuspension,
      diaVencimientoMes: data.diaVencimientoMes ?? existing.diaVencimientoMes,
      moneda: data.moneda ?? existing.moneda,
      costoReconexion: data.costoReconexion ?? existing.costoReconexion,
      costoPegue: data.costoPegue ?? existing.costoPegue,
    };
    return this.repository.save(juntaId, merged);
  }
}
