import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { AppError } from '../../errors/app-error.js';
import { CatalogosService } from './catalogos.service.js';
import {
  sectorSchema,
  updateSectorSchema,
  calleSchema,
  updateCalleSchema,
  tipoTarifaSchema,
  updateTipoTarifaSchema,
  tarifaSchema,
  updateTarifaSchema,
  estadoCatalogoSchema,
} from './catalogos.schema.js';
import {
  createCalendarioSchema,
  updateCalendarioSchema,
  estadoCalendarioSchema,
} from './calendario.schema.js';

const juntaParamSchema = z.object({
  juntaId: z.coerce.number().int().positive(),
});

const sectorParamSchema = z.object({
  juntaId: z.coerce.number().int().positive(),
  sectorId: z.coerce.number().int().positive(),
});

const calleParamSchema = z.object({
  juntaId: z.coerce.number().int().positive(),
  calleId: z.coerce.number().int().positive(),
});

const tipoTarifaParamSchema = z.object({
  juntaId: z.coerce.number().int().positive(),
  tipoTarifaId: z.coerce.number().int().positive(),
});

const tarifaParamSchema = z.object({
  juntaId: z.coerce.number().int().positive(),
  tarifaId: z.coerce.number().int().positive(),
});

const calendarioParamSchema = z.object({
  juntaId: z.coerce.number().int().positive(),
  calendarioId: z.coerce.number().int().positive(),
});

const querySectorSchema = z.object({
  sectorId: z.coerce.number().int().positive().optional(),
});

const queryTarifaSchema = z.object({
  tipoTarifaId: z.coerce.number().int().positive().optional(),
});

export type CatalogosRoutesOptions = {
  service: CatalogosService;
  authorize?: (
    request: any,
    juntaId: number,
    permission: string,
  ) => Promise<void>;
};

function parseSafe<T>(schema: z.ZodType<T>, data: unknown, message: string): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError('VALIDATION_ERROR', message, result.error.issues);
  }
  return result.data;
}

export function catalogosRoutes(options: CatalogosRoutesOptions): FastifyPluginAsync {
  return async (app) => {
    // ==========================================
    // SECTORES
    // ==========================================

    // Listar sectores de una junta
    app.get('/:juntaId/sectores', {
      schema: {
        tags: ['Catálogos - Sectores'],
        summary: 'Listar sectores de una junta',
        params: juntaParamSchema,
      },
    }, async (request) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.ver');
      }
      return options.service.listarSectores(juntaId);
    });

    // Crear sector
    app.post('/:juntaId/sectores', {
      schema: {
        tags: ['Catálogos - Sectores'],
        summary: 'Crear un nuevo sector',
        params: juntaParamSchema,
        body: sectorSchema,
      },
    }, async (request, reply) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(sectorSchema, request.body, 'Datos del sector inválidos');
      const sector = await options.service.crearSector(juntaId, data);
      return reply.code(201).send(sector);
    });

    // Actualizar sector
    app.patch('/:juntaId/sectores/:sectorId', {
      schema: {
        tags: ['Catálogos - Sectores'],
        summary: 'Actualizar datos de un sector',
        params: sectorParamSchema,
        body: updateSectorSchema,
      },
    }, async (request) => {
      const { juntaId, sectorId } = parseSafe(sectorParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(updateSectorSchema, request.body, 'Datos de actualización inválidos');
      return options.service.actualizarSector(juntaId, sectorId, data);
    });

    // Activar / desactivar sector
    app.patch('/:juntaId/sectores/:sectorId/estado', {
      schema: {
        tags: ['Catálogos - Sectores'],
        summary: 'Activar o desactivar un sector',
        params: sectorParamSchema,
        body: estadoCatalogoSchema,
      },
    }, async (request, reply) => {
      const { juntaId, sectorId } = parseSafe(sectorParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const { activo } = parseSafe(estadoCatalogoSchema, request.body, 'Estado inválido');
      await options.service.cambiarEstadoSector(juntaId, sectorId, activo);
      return reply.code(204).send();
    });

    // ==========================================
    // CALLES
    // ==========================================

    // Listar calles de una junta (con filtro opcional por sector)
    app.get('/:juntaId/calles', {
      schema: {
        tags: ['Catálogos - Calles'],
        summary: 'Listar calles de una junta',
        params: juntaParamSchema,
        querystring: querySectorSchema,
      },
    }, async (request) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      const { sectorId } = parseSafe(querySectorSchema, request.query, 'Parámetros de búsqueda inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.ver');
      }
      return options.service.listarCalles(juntaId, sectorId);
    });

    // Crear calle
    app.post('/:juntaId/calles', {
      schema: {
        tags: ['Catálogos - Calles'],
        summary: 'Crear una nueva calle',
        params: juntaParamSchema,
        body: calleSchema,
      },
    }, async (request, reply) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(calleSchema, request.body, 'Datos de la calle inválidos');
      const calle = await options.service.crearCalle(juntaId, data);
      return reply.code(201).send(calle);
    });

    // Actualizar calle
    app.patch('/:juntaId/calles/:calleId', {
      schema: {
        tags: ['Catálogos - Calles'],
        summary: 'Actualizar datos de una calle',
        params: calleParamSchema,
        body: updateCalleSchema,
      },
    }, async (request) => {
      const { juntaId, calleId } = parseSafe(calleParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(updateCalleSchema, request.body, 'Datos de actualización inválidos');
      return options.service.actualizarCalle(juntaId, calleId, data);
    });

    // Activar / desactivar calle
    app.patch('/:juntaId/calles/:calleId/estado', {
      schema: {
        tags: ['Catálogos - Calles'],
        summary: 'Activar o desactivar una calle',
        params: calleParamSchema,
        body: estadoCatalogoSchema,
      },
    }, async (request, reply) => {
      const { juntaId, calleId } = parseSafe(calleParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const { activo } = parseSafe(estadoCatalogoSchema, request.body, 'Estado inválido');
      await options.service.cambiarEstadoCalle(juntaId, calleId, activo);
      return reply.code(204).send();
    });

    // ==========================================
    // TIPOS DE TARIFA
    // ==========================================

    // Listar tipos de tarifa
    app.get('/:juntaId/tipos-tarifa', {
      schema: {
        tags: ['Catálogos - Tipos de Tarifa'],
        summary: 'Listar tipos de tarifa',
        params: juntaParamSchema,
      },
    }, async (request) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.ver');
      }
      return options.service.listarTiposTarifa(juntaId);
    });

    // Crear tipo de tarifa
    app.post('/:juntaId/tipos-tarifa', {
      schema: {
        tags: ['Catálogos - Tipos de Tarifa'],
        summary: 'Crear un nuevo tipo de tarifa',
        params: juntaParamSchema,
        body: tipoTarifaSchema,
      },
    }, async (request, reply) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(tipoTarifaSchema, request.body, 'Datos del tipo de tarifa inválidos');
      const tipo = await options.service.crearTipoTarifa(juntaId, data);
      return reply.code(201).send(tipo);
    });

    // Actualizar tipo de tarifa
    app.patch('/:juntaId/tipos-tarifa/:tipoTarifaId', {
      schema: {
        tags: ['Catálogos - Tipos de Tarifa'],
        summary: 'Actualizar datos de un tipo de tarifa',
        params: tipoTarifaParamSchema,
        body: updateTipoTarifaSchema,
      },
    }, async (request) => {
      const { juntaId, tipoTarifaId } = parseSafe(tipoTarifaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(updateTipoTarifaSchema, request.body, 'Datos de actualización inválidos');
      return options.service.actualizarTipoTarifa(juntaId, tipoTarifaId, data);
    });

    // Activar / desactivar tipo de tarifa
    app.patch('/:juntaId/tipos-tarifa/:tipoTarifaId/estado', {
      schema: {
        tags: ['Catálogos - Tipos de Tarifa'],
        summary: 'Activar o desactivar un tipo de tarifa',
        params: tipoTarifaParamSchema,
        body: estadoCatalogoSchema,
      },
    }, async (request, reply) => {
      const { juntaId, tipoTarifaId } = parseSafe(tipoTarifaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const { activo } = parseSafe(estadoCatalogoSchema, request.body, 'Estado inválido');
      await options.service.cambiarEstadoTipoTarifa(juntaId, tipoTarifaId, activo);
      return reply.code(204).send();
    });

    // ==========================================
    // TARIFAS CON VIGENCIA
    // ==========================================

    // Listar tarifas de una junta
    app.get('/:juntaId/tarifas', {
      schema: {
        tags: ['Catálogos - Tarifas'],
        summary: 'Listar tarifas de una junta',
        params: juntaParamSchema,
        querystring: queryTarifaSchema,
      },
    }, async (request) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      const { tipoTarifaId } = parseSafe(queryTarifaSchema, request.query, 'Parámetros de búsqueda inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.ver');
      }
      return options.service.listarTarifas(juntaId, tipoTarifaId);
    });

    // Consultar tarifas por tipo
    app.get('/:juntaId/tipos-tarifa/:tipoTarifaId/tarifas', {
      schema: {
        tags: ['Catálogos - Tarifas'],
        summary: 'Consultar tarifas de un tipo específico',
        params: tipoTarifaParamSchema,
      },
    }, async (request) => {
      const { juntaId, tipoTarifaId } = parseSafe(tipoTarifaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.ver');
      }
      return options.service.consultarTarifasPorTipo(juntaId, tipoTarifaId);
    });

    // Crear tarifa
    app.post('/:juntaId/tarifas', {
      schema: {
        tags: ['Catálogos - Tarifas'],
        summary: 'Crear una nueva tarifa con vigencia',
        params: juntaParamSchema,
        body: tarifaSchema,
      },
    }, async (request, reply) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(tarifaSchema, request.body, 'Datos de la tarifa inválidos');
      const tarifa = await options.service.crearTarifa(juntaId, data);
      return reply.code(201).send(tarifa);
    });

    // Actualizar tarifa
    app.patch('/:juntaId/tarifas/:tarifaId', {
      schema: {
        tags: ['Catálogos - Tarifas'],
        summary: 'Actualizar datos de una tarifa',
        params: tarifaParamSchema,
        body: updateTarifaSchema,
      },
    }, async (request) => {
      const { juntaId, tarifaId } = parseSafe(tarifaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(updateTarifaSchema, request.body, 'Datos de actualización inválidos');
      return options.service.actualizarTarifa(juntaId, tarifaId, data);
    });

    // ==========================================
    // CALENDARIO DE DISTRIBUCIÓN (dentro de Catálogos)
    // ==========================================

    // Listar horarios de distribución por junta
    app.get('/:juntaId/calendario', {
      schema: {
        tags: ['Catálogos - Calendario'],
        summary: 'Listar horarios de distribución por junta',
        params: juntaParamSchema,
        querystring: querySectorSchema,
      },
    }, async (request) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      const { sectorId } = parseSafe(querySectorSchema, request.query, 'Parámetros de búsqueda inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.ver');
      }
      return options.service.listarCalendario(juntaId, sectorId);
    });

    // Crear horario de distribución
    app.post('/:juntaId/calendario', {
      schema: {
        tags: ['Catálogos - Calendario'],
        summary: 'Crear horario de distribución',
        params: juntaParamSchema,
        body: createCalendarioSchema,
      },
    }, async (request, reply) => {
      const { juntaId } = parseSafe(juntaParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(createCalendarioSchema, request.body, 'Datos de horario inválidos');
      const calendario = await options.service.crearCalendario(juntaId, data);
      return reply.code(201).send(calendario);
    });

    // Actualizar horario de distribución
    app.patch('/:juntaId/calendario/:calendarioId', {
      schema: {
        tags: ['Catálogos - Calendario'],
        summary: 'Actualizar horario de distribución',
        params: calendarioParamSchema,
        body: updateCalendarioSchema,
      },
    }, async (request) => {
      const { juntaId, calendarioId } = parseSafe(calendarioParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const data = parseSafe(updateCalendarioSchema, request.body, 'Datos de actualización inválidos');
      return options.service.actualizarCalendario(juntaId, calendarioId, data);
    });

    // Activar / desactivar horario de distribución
    app.patch('/:juntaId/calendario/:calendarioId/estado', {
      schema: {
        tags: ['Catálogos - Calendario'],
        summary: 'Activar o desactivar horario de distribución',
        params: calendarioParamSchema,
        body: estadoCalendarioSchema,
      },
    }, async (request, reply) => {
      const { juntaId, calendarioId } = parseSafe(calendarioParamSchema, request.params, 'Parámetros inválidos');
      if (options.authorize) {
        await options.authorize(request, juntaId, 'catalogos.editar');
      }
      const { activo } = parseSafe(estadoCalendarioSchema, request.body, 'Estado inválido');
      await options.service.cambiarEstadoCalendario(juntaId, calendarioId, activo);
      return reply.code(204).send();
    });
  };
}
