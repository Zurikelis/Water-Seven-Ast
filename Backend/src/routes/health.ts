import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponseSchema } from '../errors/error-schema.js';
import { appCommit, appVersion } from '../version.js';

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/health',
    {
      schema: {
        tags: ['Sistema'],
        summary: 'Estado del servidor',
        description: 'Responde `status`, la `version` del sistema (la de package.json) y el `commit` corto cuando la plataforma lo publica. No consulta la base de datos.',
        response: {
          200: z.object({ status: z.literal('ok'), version: z.string(), commit: z.string().nullable() }),
          500: errorResponseSchema,
        },
      },
    },
    async () => ({ status: 'ok' as const, version: appVersion, commit: appCommit }),
  );
};
