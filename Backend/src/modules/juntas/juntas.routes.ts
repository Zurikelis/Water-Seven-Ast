import type { FastifyPluginAsync } from 'fastify';
import { AppError } from '../../errors/app-error.js';
import { JuntasService } from './juntas.service.js';
import { ConfiguracionService } from './configuracion.service.js';
import {
  createJuntaSchema,
  updateJuntaSchema,
  estadoJuntaSchema,
  juntaParamsSchema,
} from './juntas.schema.js';
import {
  configuracionJuntaSchema,
  updateConfiguracionJuntaSchema,
} from './configuracion.schema.js';

export type JuntasRoutesOptions = {
  service: JuntasService;
  configuracionService?: ConfiguracionService;
  authorize?: (
    request: any,
    juntaId: number,
    permission: string,
  ) => Promise<void>;
  authorizeCreate?: (request: any) => Promise<void>;
  authorizeList?: (request: any) => Promise<void>;
};

export function juntasRoutes(options: JuntasRoutesOptions): FastifyPluginAsync {
  return async (app) => {
    // Listar juntas
    app.get('/', {
      schema: {
        tags: ['Juntas'],
        summary: 'Listar juntas de agua',
      },
    }, async (request) => {
      if (options.authorizeList) {
        await options.authorizeList(request);
      }
      return options.service.list();
    });

    // Crear junta
    app.post('/', {
      schema: {
        tags: ['Juntas'],
        summary: 'Crear una junta de agua',
        body: createJuntaSchema,
      },
    }, async (request, reply) => {
      if (options.authorizeCreate) {
        await options.authorizeCreate(request);
      }
      const parsed = createJuntaSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('VALIDATION_ERROR', 'Datos de junta inválidos', parsed.error.issues);
      }
      const junta = await options.service.create(parsed.data);
      return reply.code(201).send(junta);
    });

    // Consultar junta por id
    app.get('/:juntaId', {
      schema: {
        tags: ['Juntas'],
        summary: 'Consultar detalles de una junta',
        params: juntaParamsSchema,
      },
    }, async (request) => {
      const parsedParams = juntaParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('BAD_REQUEST', 'Identificador de junta inválido');
      }
      const { juntaId } = parsedParams.data;
      if (options.authorize) {
        await options.authorize(request, juntaId, 'juntas.ver');
      }
      return options.service.get(juntaId);
    });

    // Actualizar datos de junta
    app.patch('/:juntaId', {
      schema: {
        tags: ['Juntas'],
        summary: 'Actualizar datos de una junta',
        params: juntaParamsSchema,
        body: updateJuntaSchema,
      },
    }, async (request) => {
      const parsedParams = juntaParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('BAD_REQUEST', 'Identificador de junta inválido');
      }
      const { juntaId } = parsedParams.data;
      if (options.authorize) {
        await options.authorize(request, juntaId, 'juntas.editar');
      }
      const parsed = updateJuntaSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('VALIDATION_ERROR', 'Datos de actualización inválidos', parsed.error.issues);
      }
      return options.service.update(juntaId, parsed.data);
    });

    // Activar / desactivar junta
    app.patch('/:juntaId/estado', {
      schema: {
        tags: ['Juntas'],
        summary: 'Activar o desactivar una junta',
        params: juntaParamsSchema,
        body: estadoJuntaSchema,
      },
    }, async (request, reply) => {
      const parsedParams = juntaParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('BAD_REQUEST', 'Identificador de junta inválido');
      }
      const { juntaId } = parsedParams.data;
      if (options.authorize) {
        await options.authorize(request, juntaId, 'juntas.editar');
      }
      const parsed = estadoJuntaSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('VALIDATION_ERROR', 'Estado inválido', parsed.error.issues);
      }
      await options.service.setActive(juntaId, parsed.data.activa);
      return reply.code(204).send();
    });

    // Consultar configuración de la junta
    app.get('/:juntaId/configuracion', {
      schema: {
        tags: ['Configuración'],
        summary: 'Consultar configuración de una junta',
        params: juntaParamsSchema,
      },
    }, async (request) => {
      const parsedParams = juntaParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('BAD_REQUEST', 'Identificador de junta inválido');
      }
      const { juntaId } = parsedParams.data;
      if (options.authorize) {
        await options.authorize(request, juntaId, 'juntas.ver');
      }
      if (!options.configuracionService) {
        throw new AppError('INTERNAL_ERROR', 'Servicio de configuración no configurado');
      }
      return options.configuracionService.get(juntaId);
    });

    // Actualizar configuración completa (PUT)
    app.put('/:juntaId/configuracion', {
      schema: {
        tags: ['Configuración'],
        summary: 'Actualizar configuración completa de una junta',
        params: juntaParamsSchema,
        body: configuracionJuntaSchema,
      },
    }, async (request) => {
      const parsedParams = juntaParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('BAD_REQUEST', 'Identificador de junta inválido');
      }
      const { juntaId } = parsedParams.data;
      if (options.authorize) {
        await options.authorize(request, juntaId, 'juntas.editar');
      }
      if (!options.configuracionService) {
        throw new AppError('INTERNAL_ERROR', 'Servicio de configuración no configurado');
      }
      const parsed = configuracionJuntaSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('VALIDATION_ERROR', 'Configuración inválida', parsed.error.issues);
      }
      return options.configuracionService.update(juntaId, parsed.data);
    });

    // Actualizar configuración parcial (PATCH)
    app.patch('/:juntaId/configuracion', {
      schema: {
        tags: ['Configuración'],
        summary: 'Actualizar configuración parcial de una junta',
        params: juntaParamsSchema,
        body: updateConfiguracionJuntaSchema,
      },
    }, async (request) => {
      const parsedParams = juntaParamsSchema.safeParse(request.params);
      if (!parsedParams.success) {
        throw new AppError('BAD_REQUEST', 'Identificador de junta inválido');
      }
      const { juntaId } = parsedParams.data;
      if (options.authorize) {
        await options.authorize(request, juntaId, 'juntas.editar');
      }
      if (!options.configuracionService) {
        throw new AppError('INTERNAL_ERROR', 'Servicio de configuración no configurado');
      }
      const parsed = updateConfiguracionJuntaSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('VALIDATION_ERROR', 'Configuración inválida', parsed.error.issues);
      }
      return options.configuracionService.updatePartial(juntaId, parsed.data);
    });
  };
}
