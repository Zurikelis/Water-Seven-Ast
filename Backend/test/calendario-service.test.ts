import { describe, expect, it, vi } from 'vitest';
import {
  CalendarioService,
  type CalendarioRepository,
  type CalendarioRecord,
} from '../src/modules/juntas/calendario.service.js';

function createMockCalendarioRepo(): CalendarioRepository {
  const records: CalendarioRecord[] = [
    {
      calendarioId: 1,
      juntaId: 1,
      sectorId: 1,
      diaSemana: 1,
      horaInicio: '08:00',
      horaFin: '12:00',
      activo: true,
      sectorNombre: 'Sector Centro',
    },
  ];

  return {
    findByJunta: vi.fn(async (juntaId: number, sectorId?: number) =>
      records.filter((r) => r.juntaId === juntaId && (sectorId === undefined || r.sectorId === sectorId))),
    findById: vi.fn(async (juntaId: number, id: number) =>
      records.find((r) => r.juntaId === juntaId && r.calendarioId === id) ?? null),
    create: vi.fn(async (juntaId: number, data) => {
      const nuevo: CalendarioRecord = {
        calendarioId: records.length + 1,
        juntaId,
        sectorId: data.sectorId,
        diaSemana: data.diaSemana,
        horaInicio: data.horaInicio,
        horaFin: data.horaFin,
        activo: data.activo ?? true,
      };
      records.push(nuevo);
      return nuevo;
    }),
    update: vi.fn(async (juntaId: number, id: number, data) => {
      const idx = records.findIndex((r) => r.juntaId === juntaId && r.calendarioId === id);
      records[idx] = { ...records[idx]!, ...data };
      return records[idx]!;
    }),
    setActive: vi.fn(async (juntaId: number, id: number, activo: boolean) => {
      const idx = records.findIndex((r) => r.juntaId === juntaId && r.calendarioId === id);
      if (idx !== -1) records[idx]!.activo = activo;
    }),
  };
}

describe('CalendarioService', () => {
  it('lista los horarios de distribución de una junta', async () => {
    const repo = createMockCalendarioRepo();
    const service = new CalendarioService(repo);

    const result = await service.list(1);
    expect(result).toHaveLength(1);
    expect(result[0]!.horaInicio).toBe('08:00');
  });

  it('obtiene un horario por id y lanza 404 si no existe', async () => {
    const repo = createMockCalendarioRepo();
    const service = new CalendarioService(repo);

    const item = await service.get(1, 1);
    expect(item.calendarioId).toBe(1);

    await expect(service.get(1, 999)).rejects.toThrow('El horario de distribución no existe');
  });

  it('crea un horario de distribución y valida los días 1 a 7', async () => {
    const repo = createMockCalendarioRepo();
    const service = new CalendarioService(repo);

    const nuevo = await service.create(1, {
      sectorId: 1,
      diaSemana: 7,
      horaInicio: '14:00',
      horaFin: '18:00',
    });
    expect(nuevo.diaSemana).toBe(7);

    await expect(
      service.create(1, {
        sectorId: 1,
        diaSemana: 0,
        horaInicio: '14:00',
        horaFin: '18:00',
      }),
    ).rejects.toThrow('El día de la semana debe ser del 1 al 7');
  });

  it('rechaza crear con hora fin anterior a hora inicio', async () => {
    const repo = createMockCalendarioRepo();
    const service = new CalendarioService(repo);

    await expect(
      service.create(1, {
        sectorId: 1,
        diaSemana: 2,
        horaInicio: '15:00',
        horaFin: '13:00',
      }),
    ).rejects.toThrow('La hora final debe ser posterior a la inicial');
  });

  it('actualiza y desactiva un horario', async () => {
    const repo = createMockCalendarioRepo();
    const service = new CalendarioService(repo);

    const updated = await service.update(1, 1, { horaFin: '13:00' });
    expect(updated.horaFin).toBe('13:00');

    await service.setActive(1, 1, false);
    expect(repo.setActive).toHaveBeenCalledWith(1, 1, false);
  });
});

