import { describe, expect, it, vi } from 'vitest';
import {
  ConfiguracionService,
  type ConfiguracionRepository,
} from '../src/modules/juntas/configuracion.service.js';
import type { ConfiguracionJuntaInput } from '../src/modules/juntas/configuracion.schema.js';

function createMockConfigRepository(initialConfig?: ConfiguracionJuntaInput): ConfiguracionRepository {
  let stored: ConfiguracionJuntaInput | null = initialConfig ?? {
    mesesSuspension: 3,
    diaVencimientoMes: 28,
    moneda: 'HNL',
    costoReconexion: '200.00',
    costoPegue: '6800.00',
  };

  return {
    findByJuntaId: vi.fn(async (juntaId: number) => (juntaId === 1 ? stored : null)),
    save: vi.fn(async (_juntaId: number, data: ConfiguracionJuntaInput) => {
      stored = { ...data };
      return stored;
    }),
  };
}

describe('ConfiguracionService', () => {
  it('obtiene la configuración de una junta existente', async () => {
    const repo = createMockConfigRepository();
    const service = new ConfiguracionService(repo);

    const config = await service.get(1);

    expect(config.mesesSuspension).toBe(3);
    expect(config.diaVencimientoMes).toBe(28);
    expect(config.moneda).toBe('HNL');
    expect(repo.findByJuntaId).toHaveBeenCalledWith(1);
  });

  it('lanza AppError 404 cuando la junta o configuración no existe', async () => {
    const repo = createMockConfigRepository();
    const service = new ConfiguracionService(repo);

    await expect(service.get(999)).rejects.toThrow('La configuración de la junta no existe');
  });

  it('actualiza la configuración completa', async () => {
    const repo = createMockConfigRepository();
    const service = new ConfiguracionService(repo);

    const newConfig: ConfiguracionJuntaInput = {
      mesesSuspension: 6,
      diaVencimientoMes: 15,
      moneda: 'HNL',
      costoReconexion: '250.00',
      costoPegue: '7000.00',
    };

    const updated = await service.update(1, newConfig);

    expect(updated.mesesSuspension).toBe(6);
    expect(updated.moneda).toBe('HNL');
    expect(repo.save).toHaveBeenCalledWith(1, newConfig);
  });

  it('actualiza parcialmente la configuración preservando los valores existentes', async () => {
    const repo = createMockConfigRepository();
    const service = new ConfiguracionService(repo);

    const partial = {
      costoReconexion: '300.00',
      mesesSuspension: 4,
    };

    const updated = await service.updatePartial(1, partial);

    expect(updated.costoReconexion).toBe('300.00');
    expect(updated.mesesSuspension).toBe(4);
    expect(updated.diaVencimientoMes).toBe(28); // preservado
    expect(updated.moneda).toBe('HNL'); // preservado
  });
});

