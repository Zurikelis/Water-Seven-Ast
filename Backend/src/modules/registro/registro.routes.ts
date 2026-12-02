import type { FastifyInstance,FastifyRequest } from 'fastify';
import type { AppConfig } from '../../config/env.js';
import type { SecurityRuntime } from '../../security/routes.js';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import rateLimit from '@fastify/rate-limit';
import { errorResponseSchema } from '../../errors/error-schema.js';
import { registroInput,registroMessage,registroParams,registroQuery,solicitudResponse,solicitudesResponse,approvalResponse,rechazoInput,aprobacionInput } from './registro.schema.js';
import { RegistroService,type RegistroMailer } from './registro.service.js';
import { AppError } from '../../errors/app-error.js';
import { z } from 'zod';
export async function registerRegistro(app: FastifyInstance, runtime: SecurityRuntime | undefined, config: AppConfig,mailer?: RegistroMailer) {
  if (!runtime) return;
  const service = new RegistroService(runtime.service,mailer);
  const identity = async (request: FastifyRequest) => {
    const header=request.headers.authorization;
    if (!header || !/^Bearer [^\s]+$/.test(header)) throw new AppError('UNAUTHORIZED','Se requiere un token de acceso');
    return { ...await runtime.service.identity(header.slice(7)),ip: request.ip };
  };
  const errors={ 400: errorResponseSchema,401: errorResponseSchema,403: errorResponseSchema,404: errorResponseSchema,409: errorResponseSchema,500: errorResponseSchema };
  const routes: FastifyPluginAsyncZod = async api => {
    if (!api.hasDecorator('rateLimit')) await api.register(rateLimit,{ global: false });
    api.addHook('onSend',async (_request,reply) => { reply.header('Cache-Control','no-store'); });
    api.get('/registro-juntas/disponibilidad',{schema:{tags:['Registro de juntas'],querystring:z.strictObject({}),response:{200:z.strictObject({disponible:z.literal(true)})}}},async()=>({disponible:true as const}));
    api.post('/registro-juntas',{ bodyLimit: 4096, config: { rateLimit: { max: 3,timeWindow: 3_600_000 } },
      schema: { tags: ['Registro de juntas'], summary: 'Solicitar alta de junta; respuesta genérica',body: registroInput,querystring: z.strictObject({}),
        response: { 202: registroMessage,400: errorResponseSchema,413: errorResponseSchema,429: errorResponseSchema,500: errorResponseSchema } },
    },async (request,reply) => reply.code(202).send(await service.request(request.body,request.ip)));
    api.get('/solicitudes-registro',{ schema: { tags: ['Registro de juntas'],security: [{ bearerAuth: [] }],querystring: registroQuery,response: { 200: solicitudesResponse,...errors } } },
      async request => service.list(await identity(request),request.query));
    api.get('/solicitudes-registro/:solicitudId',{ schema: { tags: ['Registro de juntas'],security: [{ bearerAuth: [] }],params: registroParams,querystring: z.strictObject({}),response: { 200: solicitudResponse,...errors } } },
      async request => service.detail(await identity(request),request.params.solicitudId));
    api.post('/solicitudes-registro/:solicitudId/aprobacion',{ schema: { tags: ['Registro de juntas'],security: [{ bearerAuth: [] }],params: registroParams,querystring: z.strictObject({}),body: aprobacionInput,response: { 200: approvalResponse,...errors } } },
      async request => service.approve(await identity(request),request.params.solicitudId,request.body.dni));
    api.post('/solicitudes-registro/:solicitudId/rechazo',{ schema: { tags: ['Registro de juntas'],security: [{ bearerAuth: [] }],params: registroParams,querystring: z.strictObject({}),body: rechazoInput,response: { 200: solicitudResponse,...errors } } },
      async request => service.reject(await identity(request),request.params.solicitudId,request.body.motivo));
  };
  await app.register(routes,{ prefix: config.apiPrefix ?? '' });
}
