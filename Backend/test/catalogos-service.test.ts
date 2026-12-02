import { calleSchema } from '../src/modules/juntas/catalogos.schema.js';
import { describe, expect, it, vi } from 'vitest';
import {
  CatalogosService,
  type CatalogosRepository,
  type SectorRecord,
  type CalleRecord,
  type TipoTarifaRecord,
  type TarifaRecord,
} from '../src/modules/juntas/catalogos.service.js';
import type { CalendarioRecord } from '../src/modules/juntas/calendario.service.js';

function createMockCatalogosRepository(): CatalogosRepository {
  const sectores: SectorRecord[] = [
    { sectorId: 1, juntaId: 1, nombre: 'Sector Centro', activo: true },
    { sectorId: 2, juntaId: 1, nombre: 'Sector Norte', activo: false },
  ];

  const calles: CalleRecord[] = [
    { calleId: 1, juntaId: 1, sectorId: 1, nombre: 'Calle El Comercio', activa: true, sectorNombre: 'Sector Centro' },
    { calleId: 2, juntaId: 1, sectorId: null, nombre: 'Avenida Principal', activa: true, sectorNombre: null },
  ];

  const tiposTarifa: TipoTarifaRecord[] = [
    { tipoTarifaId: 1, juntaId: 1, nombre: 'General', descripcion: 'Tarifa básica residencial', activo: true },
    { tipoTarifaId: 2, juntaId: 1, nombre: 'Comercial', descripcion: 'Negocios', activo: true },
  ];

  const tarifas: TarifaRecord[] = [
    { tarifaId: 1, juntaId: 1, tipoTarifaId: 1, montoMensual: 110, vigenteDesde: '2026-01-01', vigenteHasta: null, tipoTarifaNombre: 'General' },
    { tarifaId: 2, juntaId: 1, tipoTarifaId: 1, montoMensual: 95, vigenteDesde: '2025-01-01', vigenteHasta: '2025-12-31', tipoTarifaNombre: 'General' },
  ];

  const calendario: CalendarioRecord[] = [
    { calendarioId: 1, juntaId: 1, sectorId: 1, diaSemana: 1, horaInicio: '08:00', horaFin: '12:00', activo: true, sectorNombre: 'Sector Centro' },
  ];

  return {
    // Sectores
    listarSectores: vi.fn(async (juntaId: number) => sectores.filter((s) => s.juntaId === juntaId)),
    findSectorById: vi.fn(async (juntaId: number, sectorId: number) =>
      sectores.find((s) => s.juntaId === juntaId && s.sectorId === sectorId) ?? null),
    crearSector: vi.fn(async (juntaId: number, data) => {
      const nuevo: SectorRecord = { sectorId: sectores.length + 1, juntaId, nombre: data.nombre, activo: data.activo ?? true };
      sectores.push(nuevo);
      return nuevo;
    }),
    actualizarSector: vi.fn(async (juntaId: number, sectorId: number, data) => {
      const idx = sectores.findIndex((s) => s.juntaId === juntaId && s.sectorId === sectorId);
      sectores[idx] = { ...sectores[idx]!, ...data };
      return sectores[idx]!;
    }),
    cambiarEstadoSector: vi.fn(async (juntaId: number, sectorId: number, activo: boolean) => {
      const idx = sectores.findIndex((s) => s.juntaId === juntaId && s.sectorId === sectorId);
      if (idx !== -1) sectores[idx]!.activo = activo;
    }),

    // Calles
    listarCalles: vi.fn(async (juntaId: number, sectorId?: number) =>
      calles.filter((c) => c.juntaId === juntaId && (sectorId === undefined || c.sectorId === sectorId))),
    findCalleById: vi.fn(async (juntaId: number, calleId: number) =>
      calles.find((c) => c.juntaId === juntaId && c.calleId === calleId) ?? null),
    crearCalle: vi.fn(async (juntaId: number, data) => {
      const nueva: CalleRecord = { calleId: calles.length + 1, juntaId, sectorId: data.sectorId ?? null, nombre: data.nombre, activa: data.activa ?? true };
      calles.push(nueva);
      return nueva;
    }),
    actualizarCalle: vi.fn(async (juntaId: number, calleId: number, data) => {
      const idx = calles.findIndex((c) => c.juntaId === juntaId && c.calleId === calleId);
      calles[idx] = { ...calles[idx]!, ...data };
      return calles[idx]!;
    }),
    cambiarEstadoCalle: vi.fn(async (juntaId: number, calleId: number, activa: boolean) => {
      const idx = calles.findIndex((c) => c.juntaId === juntaId && c.calleId === calleId);
      if (idx !== -1) calles[idx]!.activa = activa;
    }),

    // Tipos de tarifa
    listarTiposTarifa: vi.fn(async (juntaId: number) => tiposTarifa.filter((t) => t.juntaId === juntaId)),
    findTipoTarifaById: vi.fn(async (juntaId: number, tipoId: number) =>
      tiposTarifa.find((t) => t.juntaId === juntaId && t.tipoTarifaId === tipoId) ?? null),
    crearTipoTarifa: vi.fn(async (juntaId: number, data) => {
      const nuevo: TipoTarifaRecord = { tipoTarifaId: tiposTarifa.length + 1, juntaId, nombre: data.nombre, descripcion: data.descripcion ?? null, activo: data.activo ?? true };
      tiposTarifa.push(nuevo);
      return nuevo;
    }),
    actualizarTipoTarifa: vi.fn(async (juntaId: number, tipoId: number, data) => {
      const idx = tiposTarifa.findIndex((t) => t.juntaId === juntaId && t.tipoTarifaId === tipoId);
      tiposTarifa[idx] = { ...tiposTarifa[idx]!, ...data };
      return tiposTarifa[idx]!;
    }),
    cambiarEstadoTipoTarifa: vi.fn(async (juntaId: number, tipoId: number, activo: boolean) => {
      const idx = tiposTarifa.findIndex((t) => t.juntaId === juntaId && t.tipoTarifaId === tipoId);
      if (idx !== -1) tiposTarifa[idx]!.activo = activo;
    }),

    // Tarifas
    listarTarifas: vi.fn(async (juntaId: number, tipoId?: number) =>
      tarifas.filter((t) => t.juntaId === juntaId && (tipoId === undefined || t.tipoTarifaId === tipoId))),
    findTarifaById: vi.fn(async (juntaId: number, tarifaId: number) =>
      tarifas.find((t) => t.juntaId === juntaId && t.tarifaId === tarifaId) ?? null),
    crearTarifa: vi.fn(async (juntaId: number, data) => {
      const nueva: TarifaRecord = {
        tarifaId: tarifas.length + 1,
        juntaId,
        tipoTarifaId: data.tipoTarifaId,
        montoMensual: data.montoMensual,
        vigenteDesde: data.vigenteDesde,
        vigenteHasta: data.vigenteHasta ?? null,
      };
      tarifas.push(nueva);
      return nueva;
    }),
    actualizarTarifa: vi.fn(async (juntaId: number, tarifaId: number, data) => {
      const idx = tarifas.findIndex((t) => t.juntaId === juntaId && t.tarifaId === tarifaId);
      tarifas[idx] = { ...tarifas[idx]!, ...data };
      return tarifas[idx]!;
    }),

    // Calendario
    listarCalendario: vi.fn(async (juntaId: number, sectorId?: number) =>
      calendario.filter((c) => c.juntaId === juntaId && (sectorId === undefined || c.sectorId === sectorId))),
    findCalendarioById: vi.fn(async (juntaId: number, calId: number) =>
      calendario.find((c) => c.juntaId === juntaId && c.calendarioId === calId) ?? null),
    crearCalendario: vi.fn(async (juntaId: number, data) => {
      const nuevo: CalendarioRecord = {
        calendarioId: calendario.length + 1,
        juntaId,
        sectorId: data.sectorId,
        diaSemana: data.diaSemana,
        horaInicio: data.horaInicio,
        horaFin: data.horaFin,
        activo: data.activo ?? true,
      };
      calendario.push(nuevo);
      return nuevo;
    }),
    actualizarCalendario: vi.fn(async (juntaId: number, calId: number, data) => {
      const idx = calendario.findIndex((c) => c.juntaId === juntaId && c.calendarioId === calId);
      calendario[idx] = { ...calendario[idx]!, ...data };
      return calendario[idx]!;
    }),
    cambiarEstadoCalendario: vi.fn(async (juntaId: number, calId: number, activo: boolean) => {
      const idx = calendario.findIndex((c) => c.juntaId === juntaId && c.calendarioId === calId);
      if (idx !== -1) calendario[idx]!.activo = activo;
    }),
  };
}

describe('CatalogosService', () => {
  // ==================== SECTORES ====================
  describe('Sectores', () => {
    it('lista los sectores de una junta', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const result = await service.listarSectores(1);
      expect(result).toHaveLength(2);
      expect(result[0]!.nombre).toBe('Sector Centro');
    });

    it('obtiene un sector existente', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const sector = await service.getSector(1, 1);
      expect(sector.sectorId).toBe(1);
      expect(sector.nombre).toBe('Sector Centro');
    });

    it('falla al buscar un sector que no pertenece a la junta', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await expect(service.getSector(1, 999)).rejects.toThrow('El sector no existe en esta junta');
    });

    it('crea un sector exitosamente', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const nuevo = await service.crearSector(1, { nombre: 'Sector Este' });
      expect(nuevo.nombre).toBe('Sector Este');
      expect(nuevo.activo).toBe(true);
      expect(repo.crearSector).toHaveBeenCalledWith(1, { nombre: 'Sector Este' });
    });

    it('actualiza el nombre de un sector', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const updated = await service.actualizarSector(1, 1, { nombre: 'Sector Centro Histórico' });
      expect(updated.nombre).toBe('Sector Centro Histórico');
    });

    it('rechaza actualizar un sector sin campos', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await expect(service.actualizarSector(1, 1, {})).rejects.toThrow(
        'Debe indicar al menos un campo para actualizar',
      );
    });

    it('activa y desactiva un sector', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await service.cambiarEstadoSector(1, 1, false);
      expect(repo.cambiarEstadoSector).toHaveBeenCalledWith(1, 1, false);
    });
  });

  // ==================== CALLES ====================
  describe('Calles', () => {
    it('lista las calles de una junta y permite filtrar por sector', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const todas = await service.listarCalles(1);
      expect(todas).toHaveLength(2);

      const porSector = await service.listarCalles(1, 1);
      expect(porSector).toHaveLength(1);
      expect(porSector[0]!.nombre).toBe('Calle El Comercio');
    });

    it('crea una calle asociada a un sector válido', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const calle = await service.crearCalle(1, { nombre: 'Callejón Los Pinos', sectorId: 1 });
      expect(calle.nombre).toBe('Callejón Los Pinos');
      expect(calle.sectorId).toBe(1);
    });

    it('V27: rechaza una calle sin sector en el contrato DBA', () => {
      expect(calleSchema.safeParse({nombre:'Sin sector',sectorId:null}).success).toBe(false);
    });

    it('rechaza asociar una calle a un sector inexistente', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await expect(service.crearCalle(1, { nombre: 'Calle Fantasma', sectorId: 999 })).rejects.toThrow(
        'El sector no existe en esta junta',
      );
    });

    it('actualiza y cambia de estado una calle', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await service.actualizarCalle(1, 1, { nombre: 'Calle Mayor' });
      expect(repo.actualizarCalle).toHaveBeenCalledWith(1, 1, { nombre: 'Calle Mayor' });

      await service.cambiarEstadoCalle(1, 1, false);
      expect(repo.cambiarEstadoCalle).toHaveBeenCalledWith(1, 1, false);
    });
  });

  // ==================== TIPOS DE TARIFA ====================
  describe('Tipos de tarifa', () => {
    it('lista y crea tipos de tarifa', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const tipos = await service.listarTiposTarifa(1);
      expect(tipos).toHaveLength(2);

      const nuevo = await service.crearTipoTarifa(1, {
        nombre: 'Tercera Edad',
        descripcion: 'Descuento para adultos mayores',
      });
      expect(nuevo.nombre).toBe('Tercera Edad');
    });

    it('actualiza y desactiva un tipo de tarifa', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await service.actualizarTipoTarifa(1, 1, { descripcion: 'Tarifa básica actualizada' });
      expect(repo.actualizarTipoTarifa).toHaveBeenCalledWith(1, 1, { descripcion: 'Tarifa básica actualizada' });

      await service.cambiarEstadoTipoTarifa(1, 1, false);
      expect(repo.cambiarEstadoTipoTarifa).toHaveBeenCalledWith(1, 1, false);
    });
  });

  // ==================== TARIFAS CON VIGENCIA ====================
  describe('Tarifas con vigencia', () => {
    it('lista tarifas por junta y por tipo de tarifa', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const todas = await service.listarTarifas(1);
      expect(todas).toHaveLength(2);

      const porTipo = await service.consultarTarifasPorTipo(1, 1);
      expect(porTipo).toHaveLength(2);
    });

    it('crea una tarifa válida con vigencia', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const nueva = await service.crearTarifa(1, {
        tipoTarifaId: 1,
        montoMensual: 120,
        vigenteDesde: '2027-01-01',
        vigenteHasta: null,
      });

      expect(nueva.montoMensual).toBe(120);
      expect(nueva.vigenteDesde).toBe('2027-01-01');
      expect(nueva.vigenteHasta).toBeNull();
    });

    it('rechaza una tarifa con tipo inexistente', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await expect(
        service.crearTarifa(1, {
          tipoTarifaId: 999,
          montoMensual: 100,
          vigenteDesde: '2026-01-01',
        }),
      ).rejects.toThrow('El tipo de tarifa no existe en esta junta');
    });

    it('rechaza una tarifa con monto negativo', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await expect(
        service.crearTarifa(1, {
          tipoTarifaId: 1,
          montoMensual: -50,
          vigenteDesde: '2026-01-01',
        }),
      ).rejects.toThrow('El monto mensual no puede ser negativo');
    });

    it('rechaza una tarifa con rango de vigencia inválido (hasta < desde)', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await expect(
        service.crearTarifa(1, {
          tipoTarifaId: 1,
          montoMensual: 100,
          vigenteDesde: '2026-06-01',
          vigenteHasta: '2026-01-01',
        }),
      ).rejects.toThrow('La fecha final no puede ser anterior a la inicial');
    });
  });

  // ==================== CALENDARIO DE DISTRIBUCIÓN ====================
  describe('Calendario de distribución (integrado en Catálogos)', () => {
    it('lista los horarios de distribución por junta', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const list = await service.listarCalendario(1);
      expect(list).toHaveLength(1);
      expect(list[0]!.diaSemana).toBe(1);
    });

    it('crea un horario de distribución válido', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      const horario = await service.crearCalendario(1, {
        sectorId: 1,
        diaSemana: 3,
        horaInicio: '06:00',
        horaFin: '10:00',
      });

      expect(horario.diaSemana).toBe(3);
      expect(horario.horaInicio).toBe('06:00');
      expect(horario.horaFin).toBe('10:00');
    });

    it('rechaza un día de la semana fuera de 1 a 7', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await expect(
        service.crearCalendario(1, {
          sectorId: 1,
          diaSemana: 8,
          horaInicio: '08:00',
          horaFin: '10:00',
        }),
      ).rejects.toThrow('El día de la semana debe ser del 1 al 7');
    });

    it('rechaza horaFin menor o igual a horaInicio', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await expect(
        service.crearCalendario(1, {
          sectorId: 1,
          diaSemana: 2,
          horaInicio: '10:00',
          horaFin: '08:00',
        }),
      ).rejects.toThrow('La hora final debe ser posterior a la inicial');
    });

    it('actualiza y cambia el estado de un horario de distribución', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);

      await service.actualizarCalendario(1, 1, { horaInicio: '07:00' });
      expect(repo.actualizarCalendario).toHaveBeenCalled();

      await service.cambiarEstadoCalendario(1, 1, false);
      expect(repo.cambiarEstadoCalendario).toHaveBeenCalledWith(1, 1, false);
    });
  });

  // ==================== NOMBRES REPETIDOS (QA DEF-013) ====================
  describe('Nombres repetidos', () => {
    const repetido = (mensaje: string) => ({ code: 'CONFLICT', message: mensaje, details: { campo: 'nombre' } });

    it('un sector no se repite aunque cambien mayúsculas, acentos o espacios, y cuentan los inactivos', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);
      await expect(service.crearSector(1, { nombre: '  SECTOR   centro ' })).rejects.toMatchObject(repetido('Ya existe un sector con ese nombre en la junta'));
      await expect(service.crearSector(1, { nombre: 'sector norte' })).rejects.toMatchObject(repetido('Ya existe un sector con ese nombre en la junta'));
      expect(repo.crearSector).not.toHaveBeenCalled();
    });

    it('al editar un sector se compara con los demás, no consigo mismo', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);
      await service.actualizarSector(1, 1, { nombre: 'SECTOR CENTRO' });
      await expect(service.actualizarSector(1, 1, { nombre: 'sector norte' })).rejects.toMatchObject(repetido('Ya existe un sector con ese nombre en la junta'));
    });

    it('una calle solo choca dentro de su sector: el mismo nombre en otro sector se permite', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);
      await expect(service.crearCalle(1, { nombre: ' calle EL comercio ', sectorId: 1 })).rejects.toMatchObject(repetido('Ya existe una calle con ese nombre en el sector'));
      const otra = await service.crearCalle(1, { nombre: 'Calle El Comercio', sectorId: 2 });
      expect(otra.nombre).toBe('Calle El Comercio');
    });

    it('un tipo de tarifa no se repite en la junta', async () => {
      const repo = createMockCatalogosRepository();
      const service = new CatalogosService(repo);
      await expect(service.crearTipoTarifa(1, { nombre: ' GENERAL ' })).rejects.toMatchObject(repetido('Ya existe un tipo de tarifa con ese nombre en la junta'));
      expect(repo.crearTipoTarifa).not.toHaveBeenCalled();
    });
  });
});
