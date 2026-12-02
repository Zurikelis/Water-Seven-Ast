import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { registerErrorHandling } from '../src/errors/error-handler.js';
import { juntasRoutes } from '../src/modules/juntas/juntas.routes.js';
import { catalogosRoutes } from '../src/modules/juntas/catalogos.routes.js';
import { JuntasService, type JuntasRepository } from '../src/modules/juntas/juntas.service.js';
import { ConfiguracionService, type ConfiguracionRepository } from '../src/modules/juntas/configuracion.service.js';
import { CatalogosService, type CatalogosRepository } from '../src/modules/juntas/catalogos.service.js';

function buildTestApp() {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app, { exposeInternalErrors: true });

  // Mocks
  const juntasRepo: JuntasRepository = {
    findAll: vi.fn(async () => [
      { id: 1, nombre: 'Junta Central', departamento: 'Choluteca', municipio: 'Choluteca', activa: true },
    ]),
    findById: vi.fn(async (id: number) =>
      id === 1 ? { id: 1, nombre: 'Junta Central', departamento: 'Choluteca', municipio: 'Choluteca', activa: true } : null),
    create: vi.fn(async (data) => ({ id: 2, ...data, activa: true })),
    update: vi.fn(async (id, data) => ({ id, nombre: 'Junta Central', departamento: 'Choluteca', municipio: 'Choluteca', activa: true, ...data })),
    setActive: vi.fn(async () => undefined),
  };

  const configRepo: ConfiguracionRepository = {
    findByJuntaId: vi.fn(async (id: number) =>
      id === 1 ? {
        mesesSuspension: 3,
        diaVencimientoMes: 28,
        moneda: 'HNL' as const,
        costoReconexion: '200.00',
        costoPegue: '6800.00',
      } : null),
    save: vi.fn(async (_id, data) => data),
  };

  const catalogosRepo: CatalogosRepository = {
    listarSectores: vi.fn(async () => [{ sectorId: 1, juntaId: 1, nombre: 'Sector 1', activo: true }]),
    findSectorById: vi.fn(async (_j, id) => id === 1 ? { sectorId: 1, juntaId: 1, nombre: 'Sector 1', activo: true } : null),
    crearSector: vi.fn(async (j, d) => ({ sectorId: 2, juntaId: j, nombre: d.nombre, activo: d.activo ?? true })),
    actualizarSector: vi.fn(async (j, id, d) => ({ sectorId: id, juntaId: j, nombre: d.nombre ?? 'Sector', activo: true })),
    cambiarEstadoSector: vi.fn(async () => undefined),

    listarCalles: vi.fn(async () => [{ calleId: 1, juntaId: 1, sectorId: 1, nombre: 'Calle 1', activa: true }]),
    findCalleById: vi.fn(async (_j, id) => id === 1 ? { calleId: 1, juntaId: 1, sectorId: 1, nombre: 'Calle 1', activa: true } : null),
    crearCalle: vi.fn(async (j, d) => ({ calleId: 2, juntaId: j, sectorId: d.sectorId ?? null, nombre: d.nombre, activa: d.activa ?? true })),
    actualizarCalle: vi.fn(async (j, id, d) => ({ calleId: id, juntaId: j, sectorId: 1, nombre: d.nombre ?? 'Calle', activa: true })),
    cambiarEstadoCalle: vi.fn(async () => undefined),

    listarTiposTarifa: vi.fn(async () => [{ tipoTarifaId: 1, juntaId: 1, nombre: 'General', descripcion: null, activo: true }]),
    findTipoTarifaById: vi.fn(async (_j, id) => id === 1 ? { tipoTarifaId: 1, juntaId: 1, nombre: 'General', descripcion: null, activo: true } : null),
    crearTipoTarifa: vi.fn(async (j, d) => ({ tipoTarifaId: 2, juntaId: j, nombre: d.nombre, descripcion: d.descripcion ?? null, activo: d.activo ?? true })),
    actualizarTipoTarifa: vi.fn(async (j, id, d) => ({ tipoTarifaId: id, juntaId: j, nombre: d.nombre ?? 'Tipo', descripcion: null, activo: true })),
    cambiarEstadoTipoTarifa: vi.fn(async () => undefined),

    listarTarifas: vi.fn(async () => [{ tarifaId: 1, juntaId: 1, tipoTarifaId: 1, montoMensual: 100, vigenteDesde: '2026-01-01', vigenteHasta: null }]),
    findTarifaById: vi.fn(async (_j, id) => id === 1 ? { tarifaId: 1, juntaId: 1, tipoTarifaId: 1, montoMensual: 100, vigenteDesde: '2026-01-01', vigenteHasta: null } : null),
    crearTarifa: vi.fn(async (j, d) => ({ tarifaId: 2, juntaId: j, tipoTarifaId: d.tipoTarifaId, montoMensual: d.montoMensual, vigenteDesde: d.vigenteDesde, vigenteHasta: d.vigenteHasta ?? null })),
    actualizarTarifa: vi.fn(async (j, id, d) => ({ tarifaId: id, juntaId: j, tipoTarifaId: 1, montoMensual: d.montoMensual ?? 100, vigenteDesde: '2026-01-01', vigenteHasta: null })),

    listarCalendario: vi.fn(async () => [{ calendarioId: 1, juntaId: 1, sectorId: 1, diaSemana: 1, horaInicio: '08:00', horaFin: '12:00', activo: true }]),
    findCalendarioById: vi.fn(async (_j, id) => id === 1 ? { calendarioId: 1, juntaId: 1, sectorId: 1, diaSemana: 1, horaInicio: '08:00', horaFin: '12:00', activo: true } : null),
    crearCalendario: vi.fn(async (j, d) => ({ calendarioId: 2, juntaId: j, sectorId: d.sectorId, diaSemana: d.diaSemana, horaInicio: d.horaInicio, horaFin: d.horaFin, activo: d.activo ?? true })),
    actualizarCalendario: vi.fn(async (j, id, d) => ({ calendarioId: id, juntaId: j, sectorId: 1, diaSemana: d.diaSemana ?? 1, horaInicio: '08:00', horaFin: '12:00', activo: true })),
    cambiarEstadoCalendario: vi.fn(async () => undefined),
  };

  const juntasService = new JuntasService(juntasRepo);
  const configuracionService = new ConfiguracionService(configRepo);
  const catalogosService = new CatalogosService(catalogosRepo);

  app.register(juntasRoutes({ service: juntasService, configuracionService }), { prefix: '/juntas' });
  app.register(catalogosRoutes({ service: catalogosService }), { prefix: '/juntas' });

  return app;
}

describe('Rutas HTTP: Juntas y Catálogos', () => {
  const app = buildTestApp();

  // ==================== JUNTAS ====================
  it('GET /juntas responde 200 con la lista de juntas', async () => {
    const res = await app.inject({ method: 'GET', url: '/juntas' });
    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload);
    expect(data).toHaveLength(1);
    expect(data[0].nombre).toBe('Junta Central');
  });

  it('POST /juntas crea una nueva junta y responde 201', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/juntas',
      payload: { nombre: 'Junta Nueva', direccion: 'Namasigüe' },
    });
    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.payload);
    expect(data.id).toBe(2);
    expect(data.nombre).toBe('Junta Nueva');
  });

  it('POST /juntas con datos inválidos responde 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/juntas',
      payload: { nombre: '' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('GET /juntas/:juntaId consulta junta existente', async () => {
    const res = await app.inject({ method: 'GET', url: '/juntas/1' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.payload).nombre).toBe('Junta Central');
  });

  it('PATCH /juntas/:juntaId/estado activa/desactiva la junta y responde 204', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: '/juntas/1/estado',
      payload: { activa: false },
    });
    expect(res.statusCode).toBe(204);
  });

  // ==================== CONFIGURACIÓN ====================
  it('GET /juntas/:juntaId/configuracion responde 200', async () => {
    const res = await app.inject({ method: 'GET', url: '/juntas/1/configuracion' });
    expect(res.statusCode).toBe(200);
    const config = JSON.parse(res.payload);
    expect(config.mesesSuspension).toBe(3);
    expect(config.moneda).toBe('HNL');
  });

  it('PUT /juntas/:juntaId/configuracion actualiza la configuración', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/juntas/1/configuracion',
      payload: {
        mesesSuspension: 4,
        diaVencimientoMes: 28,
        moneda: 'HNL',
        costoReconexion: '210.00',
        costoPegue: '7000.00',
      },
    });
    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload);
    expect(data.mesesSuspension).toBe(4);
  });

  // ==================== SECTORES ====================
  it('GET /juntas/:juntaId/sectores lista sectores de la junta', async () => {
    const res = await app.inject({ method: 'GET', url: '/juntas/1/sectores' });
    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload);
    expect(data).toHaveLength(1);
    expect(data[0].nombre).toBe('Sector 1');
  });

  it('POST /juntas/:juntaId/sectores crea sector y responde 201', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/juntas/1/sectores',
      payload: { nombre: 'Sector Norte' },
    });
    expect(res.statusCode).toBe(201);
    expect(JSON.parse(res.payload).nombre).toBe('Sector Norte');
  });

  // ==================== CALLES ====================
  it('GET /juntas/:juntaId/calles lista calles', async () => {
    const res = await app.inject({ method: 'GET', url: '/juntas/1/calles' });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.payload)).toHaveLength(1);
  });

  it('POST /juntas/:juntaId/calles crea calle con sector asociado', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/juntas/1/calles',
      payload: { nombre: 'Calle Real', sectorId: 1 },
    });
    expect(res.statusCode).toBe(201);
  });

  // ==================== TIPOS DE TARIFA ====================
  it('GET /juntas/:juntaId/tipos-tarifa lista tipos de tarifa', async () => {
    const res = await app.inject({ method: 'GET', url: '/juntas/1/tipos-tarifa' });
    expect(res.statusCode).toBe(200);
  });

  it('POST /juntas/:juntaId/tipos-tarifa crea tipo de tarifa', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/juntas/1/tipos-tarifa',
      payload: { nombre: 'Comercial' },
    });
    expect(res.statusCode).toBe(201);
  });

  // ==================== TARIFAS ====================
  it('POST /juntas/:juntaId/tarifas crea tarifa con vigencia', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/juntas/1/tarifas',
      payload: {
        tipoTarifaId: 1,
        montoMensual: 150,
        vigenteDesde: '2026-06-01',
      },
    });
    expect(res.statusCode).toBe(201);
    expect(JSON.parse(res.payload).montoMensual).toBe(150);
  });

  it('POST /juntas/:juntaId/tarifas con rango inválido responde 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/juntas/1/tarifas',
      payload: {
        tipoTarifaId: 1,
        montoMensual: 150,
        vigenteDesde: '2026-06-01',
        vigenteHasta: '2026-01-01',
      },
    });
    expect(res.statusCode).toBe(400);
  });

  // ==================== CALENDARIO DE DISTRIBUCIÓN ====================
  it('GET /juntas/:juntaId/calendario lista horarios', async () => {
    const res = await app.inject({ method: 'GET', url: '/juntas/1/calendario' });
    expect(res.statusCode).toBe(200);
  });

  it('POST /juntas/:juntaId/calendario crea horario', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/juntas/1/calendario',
      payload: {
        sectorId: 1,
        diaSemana: 2,
        horaInicio: '09:00',
        horaFin: '12:00',
      },
    });
    expect(res.statusCode).toBe(201);
  });

  it('POST /juntas/:juntaId/calendario con horaFin <= horaInicio responde 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/juntas/1/calendario',
      payload: {
        sectorId: 1,
        diaSemana: 2,
        horaInicio: '12:00',
        horaFin: '09:00',
      },
    });
    expect(res.statusCode).toBe(400);
  });
});
