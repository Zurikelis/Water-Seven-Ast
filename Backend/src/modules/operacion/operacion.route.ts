import { reclamosRoutes } from '../reclamos/reclamos.routes.js';
import { registerReclamosFotoRoutes } from '../reclamos/foto.routes.js';
import { pagosRoutes } from './pagos.routes.js';
import { talonarioRoutes } from './talonario.routes.js';
import { emisionPreviaRoutes } from './emision-previa.routes.js';
import { cajaConexionesRoutes } from './caja-conexiones.routes.js';
import { tarifaConexionRoutes } from './tarifa-conexion.routes.js';
import { cargosRoutes } from './cargos.routes.js';
import { conexionesRoutes } from './conexiones.routes.js';
import { abonadosRoutes } from './abonados.routes.js';
import { cobrosRoutes } from '../cobros/cobros.routes.js';
import { servicioRoutes } from '../servicio/servicio.routes.js';
import { registerFotoRoutes } from '../servicio/foto.routes.js';
import { dashboardRoutes } from '../dashboard/dashboard.routes.js';
import type { FastifyInstance, HTTPMethods } from 'fastify';
import { z } from 'zod';
import { AppError } from '../../errors/app-error.js';
import { errorResponseSchema } from '../../errors/error-schema.js';
import type { SecurityTx, User } from '../../security/repository.js';
import type { SecurityService } from '../../security/service.js';
import { resourceId } from '../juntas/juntas.schema.js';
import { calcularCambios, type CampoCambio, type Instantanea } from '../../audit/cambios.js';
import type { AuditDetail } from '../../audit/write-audit.js';

const errors = { 400: errorResponseSchema, 401: errorResponseSchema, 403: errorResponseSchema, 404: errorResponseSchema,
  409: errorResponseSchema, 429: errorResponseSchema, 500: errorResponseSchema };
const empty = z.strictObject({});
const juntaParams = z.strictObject({ juntaId: resourceId });
const recordParams = z.strictObject({ juntaId: resourceId, registroId: resourceId });

export type RouteContext = { juntaId: number; registroId: number | undefined; tx: SecurityTx; actor: User;
  idempotencyKey: string | undefined; markIdempotentReplay: () => void };
// `cambios`: lista blanca de campos y lectura del recurso; se lee antes y después del trabajo, en la misma transacción.
export type AuditSpec = { action: string; table: string; idKey?: string;
  cambios?: { campos: readonly CampoCambio[]; leer: (context: RouteContext) => Promise<Instantanea> } };
export type RouteOptions<B, Q> = {
  method: HTTPMethods; url: string; permission: string; tag: string; summary: string;
  body?: z.ZodType<B>; query?: z.ZodType<Q>; response: z.ZodType; status?: 200 | 201 | 204; audit?: AuditSpec;
  idempotency?: boolean;
  afterCommit?: (value: unknown) => Promise<unknown>;
  work: (context: RouteContext, body: B, query: Q) => Promise<unknown>;
};
export type GuardedRoute = <B = undefined, Q = undefined>(options: RouteOptions<B, Q>) => void;

function parsed<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new AppError('VALIDATION_ERROR', 'Datos invalidos', result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })));
  return result.data;
}

export function createGuardedRoute(api: FastifyInstance, service: SecurityService): GuardedRoute {
  return <B, Q>(options: RouteOptions<B, Q>) => {
    const status = options.status ?? 200;
    const params = options.url.includes(':registroId') ? recordParams : juntaParams;
    api.route({
      method: options.method, url: options.url,
      schema: { tags: [options.tag], summary: options.summary, security: [{ bearerAuth: [] }], params,
        querystring: options.query ?? empty, ...(options.body ? { body: options.body } : {}),
        ...(options.idempotency ? { headers: z.object({ 'idempotency-key': z.uuid().optional() }) } : {}),
        response: { [status]: options.response, ...(options.idempotency ? { 200: options.response } : {}), ...errors } },
      handler: async (request, reply) => {
        const header = request.headers.authorization;
        if (!header || !/^Bearer [^\s]+$/.test(header)) throw new AppError('UNAUTHORIZED', 'Se requiere un token de acceso');
        const identity = { ...(await service.identity(header.slice(7))), ip: request.ip };
        const path = parsed(params, request.params) as { juntaId: number; registroId?: number };
        const body = (options.body ? parsed(options.body, request.body) : request.body === undefined ? undefined : parsed(empty, request.body)) as B;
        const query = (options.query ? parsed(options.query, request.query) : parsed(empty, request.query)) as Q;
        const idempotencyKey = options.idempotency ? parsed(z.uuid().optional(), request.headers['idempotency-key']) : undefined;
        let replayed = false;
        const result = await service.withActor(identity, async (tx, actor) => {
          await tx.authorize(actor, path.juntaId, options.permission);
          const context: RouteContext = { juntaId: path.juntaId, registroId: path.registroId, tx, actor,
            idempotencyKey, markIdempotentReplay: () => { replayed = true; } };
          const cambiosSpec = options.audit?.cambios;
          // Si el recurso no existe, el propio trabajo responde el error de siempre.
          const antes = cambiosSpec ? await cambiosSpec.leer(context).catch((error: unknown) => { if (error instanceof AppError) return null; throw error; }) : null;
          const value = await options.work(context, body, query);
          if (options.audit) {
            const record = value as Record<string, unknown> | null | undefined;
            const raw = options.audit.idKey ? Number(record?.[options.audit.idKey]) : (path.registroId ?? Number.NaN);
            const detalle: AuditDetail = { fields: body && typeof body === 'object' ? Object.keys(body) : [] };
            if (cambiosSpec) {
              const cambios = calcularCambios(antes, await cambiosSpec.leer(context), cambiosSpec.campos);
              if (cambios.length > 0) detalle.cambios = cambios;
            }
            await tx.audit(actor.id, path.juntaId, options.audit.action, options.audit.table, Number.isFinite(raw) ? raw : null,
              detalle, 'operacion', identity.ip);
          }
          return value;
        });
        const response = options.afterCommit ? await options.afterCommit(result) : result;
        if (options.idempotency && replayed) return reply.header('Idempotent-Replayed', 'true').code(200).send(response);
        return status === 204 ? reply.code(204).send() : reply.code(status).send(response);
      },
    });
  };
}

export async function registerOperacion(app: FastifyInstance, service: SecurityService) {
  await app.register(async (api) => {
    api.addHook('onSend', async (_request, reply) => { reply.header('Cache-Control', 'no-store'); });
    const route = createGuardedRoute(api, service);
    abonadosRoutes(route);
    conexionesRoutes(route);
    cargosRoutes(route);
    pagosRoutes(route);
    talonarioRoutes(route);
    emisionPreviaRoutes(route);
    cajaConexionesRoutes(route);
    tarifaConexionRoutes(route);
    cobrosRoutes(route);
    servicioRoutes(route);
    await registerFotoRoutes(api, service);
    dashboardRoutes(route);
    reclamosRoutes(route);
    await registerReclamosFotoRoutes(api, service);
  });
}
