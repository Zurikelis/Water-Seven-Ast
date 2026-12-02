import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '../../config/env.js';
import type { SecurityRuntime } from '../../security/routes.js';
import { errorResponseSchema } from '../../errors/error-schema.js';
import { AppError } from '../../errors/app-error.js';
import { resourceId } from '../juntas/juntas.schema.js';
import type { AlmacenamientoSellos } from './almacenamiento.js';
import { MAX_SELLO } from './png.js';
import { SelloReciboService } from './sello-recibo.service.js';

const instante = z.iso.datetime({ offset: true });
const estadoSchema = z.union([
  z.strictObject({ existe: z.literal(true), actualizadaEn: instante, ancho: z.number().int(), alto: z.number().int(), tamanoBytes: z.number().int() }),
  z.strictObject({ existe: z.literal(false) }),
]);

/** Rutas del sello de recibos de la junta: `GET|PUT|DELETE /juntas/:juntaId/sello-recibo` y `GET .../imagen`. */
export async function registerSelloRecibo(app: FastifyInstance, runtime: SecurityRuntime | undefined, config: AppConfig, storage: AlmacenamientoSellos | undefined) {
  if (!runtime) return;
  const service = new SelloReciboService(runtime.service, storage, (mensaje) => app.log.warn(mensaje));
  await app.register(async (api) => {
    // Cualquier tipo de contenido llega como binario acotado y el manejador exige image/png (415 en otro caso, incluso JSON).
    api.removeContentTypeParser(['application/json', 'text/plain']);
    api.addContentTypeParser('*', { parseAs: 'buffer', bodyLimit: MAX_SELLO }, (_req, body, done) => done(null, body));
    // Todo se responde sin caché, salvo la imagen, que fija su propia política.
    api.addHook('onSend', async (_request, reply) => { if (!reply.hasHeader('cache-control')) reply.header('Cache-Control', 'no-store'); });
    const identity = async (request: FastifyRequest) => {
      const header = request.headers.authorization;
      if (!header || !/^Bearer [^\s]+$/.test(header)) throw new AppError('UNAUTHORIZED', 'Se requiere un token de acceso');
      return { ...await runtime.service.identity(header.slice(7)), ip: request.ip };
    };
    const errors = Object.fromEntries([400, 401, 403, 404, 413, 415, 500, 502, 503].map((code) => [code, errorResponseSchema]));
    const params = z.strictObject({ juntaId: resourceId });
    const schema = (resultado?: z.ZodType) => ({ tags: ['Sello de recibos'], security: [{ bearerAuth: [] }], params, querystring: z.strictObject({}),
      response: { ...errors, ...(resultado ? { 200: resultado } : {}) } });

    api.get('/juntas/:juntaId/sello-recibo', { schema: { ...schema(estadoSchema), summary: 'Datos del sello de la junta para los recibos (cobros.ver)' } },
      async (request) => service.estado(await identity(request), params.parse(request.params).juntaId));

    api.get('/juntas/:juntaId/sello-recibo/imagen', { schema: { ...schema(), summary: 'Imagen PNG del sello de la junta (cobros.ver)' } }, async (request, reply) => {
      const { bytes, sha256 } = await service.imagen(await identity(request), params.parse(request.params).juntaId);
      const etag = `"${sha256}"`;
      reply.header('Cache-Control', 'private, max-age=300').header('ETag', etag);
      if (request.headers['if-none-match'] === etag) return reply.code(304).send();
      return reply.type('image/png').send(bytes);
    });

    api.put('/juntas/:juntaId/sello-recibo', { bodyLimit: MAX_SELLO, schema: { ...schema(estadoSchema), summary: 'Cargar o reemplazar el sello de la junta, PNG sin fondo de hasta 1 MiB (juntas.editar)' } }, async (request) => {
      const declarado = (request.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase();
      if (declarado !== 'image/png' || !Buffer.isBuffer(request.body)) throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'El sello debe ser una imagen PNG');
      return service.guardar(await identity(request), params.parse(request.params).juntaId, request.body);
    });

    api.delete('/juntas/:juntaId/sello-recibo', { schema: { ...schema(), summary: 'Quitar el sello de la junta; sin sello también responde 204 (juntas.editar)' } }, async (request, reply) => {
      await service.quitar(await identity(request), params.parse(request.params).juntaId);
      return reply.code(204).send();
    });
  }, { prefix: config.apiPrefix ?? '' });
}
