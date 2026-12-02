import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AppError } from '../../errors/app-error.js';
import { errorResponseSchema } from '../../errors/error-schema.js';
import type { SecurityTx, User } from '../../security/repository.js';
import type { SecurityService } from '../../security/service.js';
import { resourceId } from '../juntas/juntas.schema.js';
import { MAX_FOTO, TIPOS_FOTO, type TipoFoto } from './foto.js';
import { mantenimientos } from './servicio.routes.js';

const params = z.strictObject({ juntaId: resourceId, registroId: resourceId });
const errores = Object.fromEntries([400, 401, 403, 404, 409, 413, 415, 429, 500].map(s => [s, errorResponseSchema]));
const tipoBase = (header: string | undefined) => (header ?? '').split(';')[0]!.trim().toLowerCase();

/**
 * Foto del mantenimiento como binario (sin dependencias nuevas). El helper de operacion solo maneja JSON,
 * así que estas dos rutas repiten sus pasos: token → withActor → authorize → trabajo y auditoría en la misma transacción.
 */
export async function registerFotoRoutes(api: FastifyInstance, service: SecurityService): Promise<void> {
  await api.register(async scope => {
    scope.addContentTypeParser([...TIPOS_FOTO], { parseAs: 'buffer', bodyLimit: MAX_FOTO }, (_req, body, done) => done(null, body));

    async function protegido<T>(request: FastifyRequest, permiso: string, work: (tx: SecurityTx, actor: User, p: z.infer<typeof params>, ip: string) => Promise<T>): Promise<T> {
      const header = request.headers.authorization;
      if (!header || !/^Bearer [^\s]+$/.test(header)) throw new AppError('UNAUTHORIZED', 'Se requiere un token de acceso');
      const identity = { ...(await service.identity(header.slice(7))), ip: request.ip };
      const p = params.parse(request.params);
      return service.withActor(identity, async (tx, actor) => {
        await tx.authorize(actor, p.juntaId, permiso);
        return work(tx, actor, p, request.ip);
      });
    }
    const schema = (summary: string) => ({ tags: ['Servicio'], summary, security: [{ bearerAuth: [] }], params, response: errores });

    scope.get('/juntas/:juntaId/mantenimientos/:registroId/foto', { schema: schema('Descargar la foto del mantenimiento (binario image/*)') },
      async (request, reply) => {
        const { foto, tipo } = await protegido(request, 'servicio.ver', (tx, _a, p) => mantenimientos(tx).leerFoto(p.juntaId, p.registroId));
        return reply.type(tipo).header('Cache-Control', 'no-store').header('X-Content-Type-Options', 'nosniff').send(foto);
      });

    scope.put('/juntas/:juntaId/mantenimientos/:registroId/foto', { bodyLimit: MAX_FOTO, schema: schema('Subir o reemplazar la foto del mantenimiento (jpeg, png o webp, máx. 2 MB)') },
      async (request, reply) => {
        const tipo = tipoBase(request.headers['content-type']);
        if (!(TIPOS_FOTO as readonly string[]).includes(tipo) || !Buffer.isBuffer(request.body)) {
          throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'La foto debe ser image/jpeg, image/png o image/webp');
        }
        const foto = request.body;
        await protegido(request, 'servicio.editar', async (tx, actor, p, ip) => {
          const info = await mantenimientos(tx).subirFoto(p.juntaId, p.registroId, foto, tipo as TipoFoto);
          // Solo tipo y tamaño: la imagen nunca llega a la bitácora.
          await tx.audit(actor.id, p.juntaId, 'SUBIR_FOTO_MANTENIMIENTO', 'mantenimientos', p.registroId, info, 'operacion', ip);
        });
        return reply.code(204).send();
      });
  });
}
