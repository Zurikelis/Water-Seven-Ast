import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AppError } from '../../errors/app-error.js';
import { errorResponseSchema } from '../../errors/error-schema.js';
import type { Identity, SecurityTx, User } from '../../security/repository.js';
import type { SecurityService } from '../../security/service.js';
import { resourceId } from '../juntas/juntas.schema.js';
import type { CabeceraConciliacion } from './conciliaciones.contrato.js';
import { bigIntTextoSchema, type BigIntTexto } from './conciliaciones.schema.js';

// Guardia de las rutas de conciliaciones (guía §4.6). No reemplaza ni modifica createGuardedRoute.

export const paramsJuntaConciliacionSchema = z.strictObject({ juntaId: resourceId });
export const paramsRegistroConciliacionSchema = z.strictObject({ juntaId: resourceId, registroId: bigIntTextoSchema });
/** Cabecera `idempotency-key`: obligatoria en la generación. */
export const claveIdempotenciaSchema = z.uuid();

export type ContextoConciliacion = {
  juntaId: number;
  registroId: BigIntTexto | undefined;
  tx: SecurityTx;
  actor: User;
};

export type ContextoGeneracion = ContextoConciliacion & { claveIdempotencia: string };

/**
 * GET · finanzas.ver · REPEATABLE READ · un reintento completo ante 40001; si persiste, LECTURA_EN_CONFLICTO.
 * `url` es relativa a `/juntas/:juntaId` (p. ej. `/conciliaciones/:registroId`).
 */
export type OpcionesRutaLectura<Q> = {
  url: string;
  summary: string;
  query?: z.ZodType<Q>;
  response: z.ZodType;
  work: (ctx: ContextoConciliacion, query: Q) => Promise<unknown>;
};

/**
 * POST · finanzas.editar · superadmin 403 (también en replay) · lock_timeout 5 s · sin reintento.
 * `url` es relativa a `/juntas/:juntaId`.
 */
export type OpcionesRutaGeneracion<B, C = CabeceraConciliacion> = {
  url: string;
  summary: string;
  body: z.ZodType<B>;
  response: z.ZodType;
  work: (ctx: ContextoGeneracion, body: B) => Promise<ResultadoRutaGeneracion<C>>;
};

/** `repetida = false` → 201; `repetida = true` → 200 con `Idempotent-Replayed: true`. */
export type ResultadoRutaGeneracion<C = CabeceraConciliacion> = { cabecera: C; repetida: boolean };

export type RutaConciliaciones = {
  lectura: <Q = undefined>(opciones: OpcionesRutaLectura<Q>) => void;
  generacion: <B, C = CabeceraConciliacion>(opciones: OpcionesRutaGeneracion<B, C>) => void;
};

export type CrearRutaConciliaciones = (api: FastifyInstance, service: SecurityService) => RutaConciliaciones;

const PREFIJO = '/juntas/:juntaId';
const LOCK_TIMEOUT_GENERACION_MS = 5000;
const TAG = 'Conciliaciones';
const errores = { 400: errorResponseSchema, 401: errorResponseSchema, 403: errorResponseSchema, 404: errorResponseSchema,
  409: errorResponseSchema, 429: errorResponseSchema, 500: errorResponseSchema };
const sinCampos = z.strictObject({});
const cabecerasGeneracion = z.object({ 'idempotency-key': claveIdempotenciaSchema });

function validar<T>(schema: z.ZodType<T>, valor: unknown): T {
  const resultado = schema.safeParse(valor);
  if (!resultado.success) {
    throw new AppError('VALIDATION_ERROR', 'Datos invalidos',
      resultado.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })));
  }
  return resultado.data;
}

const codigoSql = (error: unknown) => (error as { code?: unknown } | null)?.code;

async function identidad(service: SecurityService, request: FastifyRequest): Promise<Identity> {
  const header = request.headers.authorization;
  if (!header || !/^Bearer [^\s]+$/.test(header)) throw new AppError('UNAUTHORIZED', 'Se requiere un token de acceso');
  return { ...(await service.identity(header.slice(7))), ip: request.ip };
}

function rutaCompleta(url: string) {
  const completa = `${PREFIJO}${url}`;
  return { completa, params: completa.includes(':registroId') ? paramsRegistroConciliacionSchema : paramsJuntaConciliacionSchema };
}

function sinCache(reply: FastifyReply) {
  reply.header('Cache-Control', 'no-store');
}

export const crearRutaConciliaciones: CrearRutaConciliaciones = (api, service) => ({
  lectura: <Q>(opciones: OpcionesRutaLectura<Q>) => {
    const { completa, params } = rutaCompleta(opciones.url);
    api.route({
      method: 'GET', url: completa,
      schema: { tags: [TAG], summary: opciones.summary, security: [{ bearerAuth: [] }], params,
        querystring: opciones.query ?? sinCampos, response: { 200: opciones.response, ...errores } },
      handler: async (request, reply) => {
        const actorIdentidad = await identidad(service, request);
        const ruta = validar(params, request.params) as { juntaId: number; registroId?: string };
        const query = validar((opciones.query ?? sinCampos) as z.ZodType<Q>, request.query);
        const leer = () => service.withActor(actorIdentidad, async (tx, actor) => {
          await tx.authorize(actor, ruta.juntaId, 'finanzas.ver');
          return opciones.work({ juntaId: ruta.juntaId, registroId: ruta.registroId, tx, actor }, query);
        }, false, { isolation: 'repeatable_read' });
        let resultado: unknown;
        try {
          resultado = await leer();
        } catch (error) {
          if (codigoSql(error) !== '40001') throw error;
          // Un solo reintento completo: sesión, autorización y lecturas en una transacción nueva.
          try {
            resultado = await leer();
          } catch (reintento) {
            if (codigoSql(reintento) === '40001') throw new AppError('LECTURA_EN_CONFLICTO', 'Los datos cambiaron durante la consulta; intente de nuevo');
            throw reintento;
          }
        }
        sinCache(reply);
        return reply.code(200).send(resultado);
      },
    });
  },

  generacion: <B, C>(opciones: OpcionesRutaGeneracion<B, C>) => {
    const { completa, params } = rutaCompleta(opciones.url);
    api.route({
      method: 'POST', url: completa,
      schema: { tags: [TAG], summary: opciones.summary, security: [{ bearerAuth: [] }], params, body: opciones.body,
        headers: cabecerasGeneracion, response: { 201: opciones.response, 200: opciones.response, ...errores } },
      handler: async (request, reply) => {
        const actorIdentidad = await identidad(service, request);
        const ruta = validar(params, request.params) as { juntaId: number; registroId?: string };
        const body = validar(opciones.body, request.body);
        const claveIdempotencia = validar(claveIdempotenciaSchema, request.headers['idempotency-key']);
        let resultado: ResultadoRutaGeneracion<C>;
        try {
          resultado = await service.withActor(actorIdentidad, async (tx, actor) => {
            await tx.authorize(actor, ruta.juntaId, 'finanzas.editar');
            // tx.authorize deja pasar al superadmin; la generación lo veta antes de cualquier trabajo o replay.
            if (actor.superadmin) throw new AppError('FORBIDDEN', 'El superadministrador no genera conciliaciones');
            return opciones.work({ juntaId: ruta.juntaId, registroId: ruta.registroId, tx, actor, claveIdempotencia }, body);
          }, false, { lockTimeoutMs: LOCK_TIMEOUT_GENERACION_MS });
        } catch (error) {
          const codigo = codigoSql(error);
          if (codigo === '55P03' || codigo === '40P01') throw new AppError('OPERACION_EN_CURSO', 'Hay otra operación en curso; intente de nuevo');
          throw error;
        }
        sinCache(reply);
        if (resultado.repetida) return reply.header('Idempotent-Replayed', 'true').code(200).send(resultado.cabecera);
        return reply.code(201).send(resultado.cabecera);
      },
    });
  },
});
