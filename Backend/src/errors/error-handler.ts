import type { FastifyError, FastifyInstance, FastifyReply } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError, errorStatus, type ErrorCode } from './app-error.js';
import type { ErrorResponse } from './error-schema.js';

type ErrorHandlingOptions = {
  exposeInternalErrors: boolean;
};

export type ValidationDetail = { path: string; message: string };

const fastifyCodeMap = new Map<string, ErrorCode>([
  ['FST_ERR_CTP_INVALID_MEDIA_TYPE', 'UNSUPPORTED_MEDIA_TYPE'],
  ['FST_ERR_CTP_BODY_TOO_LARGE', 'PAYLOAD_TOO_LARGE'],
  ['FST_ERR_CTP_EMPTY_JSON_BODY', 'BAD_REQUEST'],
]);

const statusCodeMap = new Map<number, ErrorCode>([
  [400, 'BAD_REQUEST'],
  [401, 'UNAUTHORIZED'],
  [403, 'FORBIDDEN'],
  [404, 'NOT_FOUND'],
  [409, 'CONFLICT'],
  [429, 'TOO_MANY_REQUESTS'],
  [413, 'PAYLOAD_TOO_LARGE'],
  [415, 'UNSUPPORTED_MEDIA_TYPE'],
]);

const defaultMessages: Record<Exclude<ErrorCode, 'VALIDATION_ERROR'>, string> = {
  INVITACION_INVALIDA: 'El enlace de invitación no es válido o ha vencido',
  INVITACION_EMAIL_EXISTENTE: 'El correo ya pertenece a una cuenta',
  INVITACION_PENDIENTE_EXISTENTE: 'Ya hay una invitación pendiente',
  INVITACION_NO_PENDIENTE: 'La invitación ya no está pendiente',
  USUARIO_EN_USO: 'El nombre de usuario ya está en uso',
  ALMACENAMIENTO_NO_CONFIGURADO: 'El almacenamiento de fotos no está configurado',
  ALMACENAMIENTO_NO_DISPONIBLE: 'El almacenamiento no está disponible',
  ASISTENTE_IA_NO_CONFIGURADO: 'El asistente de IA no está configurado',
  ASISTENTE_IA_NO_DISPONIBLE: 'El asistente de IA no está disponible en este momento',
  BAD_REQUEST: 'Petición mal formada',
  UNAUTHORIZED: 'No autenticado',
  FORBIDDEN: 'No tiene permisos para esta acción',
  NOT_FOUND: 'Recurso no encontrado',
  CONFLICT: 'El recurso entra en conflicto con otro existente',
  TOO_MANY_REQUESTS: 'Demasiados intentos. Intente más tarde.',
  PAYLOAD_TOO_LARGE: 'El cuerpo de la petición es demasiado grande',
  UNSUPPORTED_MEDIA_TYPE: 'Tipo de contenido no soportado',
  INTERNAL_ERROR: 'Ocurrió un error interno',
  CONCILIACION_PERIODO_INVALIDO: 'El periodo de la conciliación no es válido',
  CONCILIACION_SIN_CONTINUIDAD: 'El periodo no continúa la última conciliación',
  CONCILIACION_ORIGEN_NO_ENCONTRADO: 'La cuenta o el banco indicado no existe',
  CONCILIACION_SALDOS_INVALIDOS: 'Los saldos reales no corresponden a las cuentas del origen',
  CONCILIACION_PAGOS_PENDIENTES: 'Hay pagos pendientes de verificar en el periodo',
  CONCILIACION_ORIGEN_INVALIDO: 'El origen de la conciliación no es válido',
  CONCILIACION_HISTORIAL_INMUTABLE: 'Una conciliación generada no se puede modificar',
  CONCILIACION_REQUIERE_REEMPLAZO: 'Ya existe una conciliación vigente para ese periodo; indique cuál reemplaza',
  CONCILIACION_REEMPLAZO_INVALIDO: 'La conciliación a reemplazar no es la vigente',
  CONCILIACION_CLAVE_REUTILIZADA: 'La clave de idempotencia ya se usó con otros datos',
  CUENTA_BANCO_CON_CONCILIACIONES: 'No se puede cambiar el banco de una cuenta con conciliaciones',
  OPERACION_EN_CURSO: 'Hay otra operación en curso; intente de nuevo',
  LECTURA_EN_CONFLICTO: 'Los datos cambiaron durante la consulta; intente de nuevo',
};

export function sendError(reply: FastifyReply, code: ErrorCode, message: string, details?: unknown) {
  const body: ErrorResponse = { error: { code, message } };
  if (details !== undefined) body.error.details = details;
  return reply.status(errorStatus[code]).send(body);
}

function toValidationDetails(error: {
  validation: Array<{ instancePath: string; message?: string }>;
  validationContext?: string;
}): ValidationDetail[] {
  const location = error.validationContext ?? 'body';
  return error.validation.map((issue) => ({
    path: [location, ...issue.instancePath.split('/').filter(Boolean)].join('.'),
    message: issue.message ?? 'Valor inválido',
  }));
}

function clientErrorCode(error: FastifyError): ErrorCode | undefined {
  const byCode = typeof error.code === 'string' ? fastifyCodeMap.get(error.code) : undefined;
  if (byCode) return byCode;

  const status = error.statusCode;
  if (typeof status !== 'number' || status < 400 || status >= 500) return undefined;
  return statusCodeMap.get(status) ?? 'BAD_REQUEST';
}

export function registerErrorHandling(app: FastifyInstance, opts: ErrorHandlingOptions): void {
  const internalDetails = (error: FastifyError) =>
    opts.exposeInternalErrors ? { message: error.message } : undefined;

  app.setNotFoundHandler((request, reply) =>
    sendError(reply, 'NOT_FOUND', `Ruta no encontrada: ${request.method} ${request.url.split('?')[0]!.replace(/(\/invitaciones\/)[^/]+/g,'$1[redactado]')}`),
  );

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (error instanceof AppError) {
      return sendError(reply, error.code, error.message, error.details);
    }

    if (hasZodFastifySchemaValidationErrors(error)) {
      return sendError(reply, 'VALIDATION_ERROR', 'Datos de entrada inválidos', toValidationDetails(error));
    }

    const code = clientErrorCode(error);
    if (code) {
      return sendError(reply, code, defaultMessages[code as keyof typeof defaultMessages], internalDetails(error));
    }

    request.log.error(error);
    return sendError(reply, 'INTERNAL_ERROR', defaultMessages.INTERNAL_ERROR, internalDetails(error));
  });
}
