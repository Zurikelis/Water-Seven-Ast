import { describe, expect, it, vi } from 'vitest';
import { JuntasService, type JuntasRepository } from '../src/modules/juntas/juntas.service.js';

function createRepository(): JuntasRepository {
  const juntas = [
    {
      id: 1,
      nombre: 'Junta El Mirador',


      activa: true,
    },
  ];

  return {
    findAll: vi.fn(async () => juntas),
    findById: vi.fn(async (id: number) => juntas.find((j) => j.id === id) ?? null),
    create: vi.fn(async (data) => ({ id: 2, ...data, activa: true })),
    update: vi.fn(async (id, data) => ({
      ...juntas[0],
      id,
      ...data,
    })),
    setActive: vi.fn(async () => undefined),
  };
}

describe('JuntasService', () => {
  it('lista las juntas', async () => {
    const repository = createRepository();
    const service = new JuntasService(repository);

    const result = await service.list();

    expect(result).toHaveLength(1);
    expect(result[0].nombre).toBe('Junta El Mirador');
  });

  it('consulta una junta existente', async () => {
    const service = new JuntasService(createRepository());

    const result = await service.get(1);

    expect(result.id).toBe(1);
  });

  it('rechaza consultar una junta inexistente', async () => {
    const service = new JuntasService(createRepository());

    await expect(service.get(99)).rejects.toThrow('La junta no existe');
  });

  it('crea una junta', async () => {
    const repository = createRepository();
    const service = new JuntasService(repository);

    const result = await service.create({
      nombre: 'Junta Nueva',


    });

    expect(result.id).toBe(2);
    expect(repository.create).toHaveBeenCalledOnce();
  });

  it('rechaza actualizar sin indicar cambios', async () => {
    const service = new JuntasService(createRepository());

    await expect(service.update(1, {})).rejects.toThrow(
      'Debe indicar al menos un dato para actualizar',
    );
  });

  it('desactiva una junta existente', async () => {
    const repository = createRepository();
    const service = new JuntasService(repository);

    await service.setActive(1, false);

    expect(repository.setActive).toHaveBeenCalledWith(1, false);
  });
});
