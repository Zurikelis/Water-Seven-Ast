import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance } from 'fastify';
import { jsonSchemaTransform, jsonSchemaTransformObject } from 'fastify-type-provider-zod';

// Debe registrarse antes que las rutas para que aparezcan en la especificación.
export async function registerOpenApi(app: FastifyInstance, apiPrefix = ''): Promise<void> {
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'API Junta de Agua',
        description: 'Backend del sistema de gestión de la Junta de Agua.',
        version: '0.1.0',
      },
      components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  });

  await app.register(swaggerUi, { routePrefix: `${apiPrefix}/docs` });
}
