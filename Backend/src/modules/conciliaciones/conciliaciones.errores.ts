import { AppError, type ErrorCode } from '../../errors/app-error.js';

/** Códigos que lanzan las funciones de conciliación del DBA (028). CO005 no figura en el listado. */
export const CODIGOS_DBA = ['CO001', 'CO002', 'CO003', 'CO004', 'CO006', 'CO007',
  'CO008', 'CO009', 'CO010', 'CO011', 'CO012', 'CO013'] as const;
export type CodigoDba = typeof CODIGOS_DBA[number];

/** CO → código HTTP seguro. CO003 queda en 404 provisionalmente; CO012 se usa en la edición de cuentas de Finanzas. */
export const ERRORES_CONCILIACION = {
  CO001: 'CONCILIACION_PERIODO_INVALIDO',
  CO002: 'CONCILIACION_SIN_CONTINUIDAD',
  CO003: 'CONCILIACION_ORIGEN_NO_ENCONTRADO',
  CO004: 'CONCILIACION_SALDOS_INVALIDOS',
  CO006: 'CONCILIACION_PAGOS_PENDIENTES',
  CO007: 'CONCILIACION_ORIGEN_INVALIDO',
  CO008: 'FORBIDDEN',
  CO009: 'CONCILIACION_HISTORIAL_INMUTABLE',
  CO010: 'CONCILIACION_REQUIERE_REEMPLAZO',
  CO011: 'CONCILIACION_REEMPLAZO_INVALIDO',
  CO012: 'CUENTA_BANCO_CON_CONCILIACIONES',
  CO013: 'CONCILIACION_CLAVE_REUTILIZADA',
} as const satisfies Record<CodigoDba, ErrorCode>;

/** Únicas claves que pueden pasar del DETAIL del SQL a `details` de la respuesta. */
export const CLAVES_DETALLE_PERMITIDAS = ['vigenteId', 'pagoIds', 'motivo'] as const;
export type ClaveDetallePermitida = typeof CLAVES_DETALLE_PERMITIDAS[number];

/** Convierte un error del SQL en AppError seguro; si no es un CO conocido, lo relanza. */
export type MapearErrorConciliacion = (error: unknown) => never;

/** Mensajes propios: el MESSAGE del SQL nunca llega al cliente (puede traer datos internos). */
const MENSAJES: Record<CodigoDba, string> = {
  CO001: 'El periodo de la conciliación no es válido',
  CO002: 'El periodo no continúa la última conciliación',
  CO003: 'La cuenta o el banco indicado no existe',
  CO004: 'Los saldos reales no corresponden a las cuentas del origen',
  CO006: 'Hay pagos pendientes de verificar en el periodo',
  CO007: 'El origen de la conciliación no es válido',
  CO008: 'El superadministrador no genera conciliaciones',
  CO009: 'Una conciliación generada no se puede modificar',
  CO010: 'Ya existe una conciliación vigente para ese periodo; indique cuál reemplaza',
  CO011: 'La conciliación a reemplazar no es la vigente',
  CO012: 'No se puede cambiar el banco de una cuenta con conciliaciones',
  CO013: 'La clave de idempotencia ya se usó con otros datos',
};

const ID_TEXTO = /^[1-9]\d{0,18}$/;
const MOTIVO = /^[a-z_]{1,60}$/;

/** Lee DETAIL (texto JSON) conservando el texto exacto de los números: los ids bigint no pierden precisión. */
function leerDetalle(detail: unknown): Record<string, unknown> | undefined {
  if (typeof detail !== 'string' || detail.length === 0) return undefined;
  try {
    const reviver = (_clave: string, valor: unknown, contexto?: { source?: string }) =>
      typeof valor === 'number' && contexto?.source !== undefined ? contexto.source : valor;
    const leido: unknown = JSON.parse(detail, reviver as Parameters<typeof JSON.parse>[1]);
    return leido !== null && typeof leido === 'object' && !Array.isArray(leido) ? leido as Record<string, unknown> : undefined;
  } catch {
    return undefined;
  }
}

const esId = (valor: unknown): valor is string => typeof valor === 'string' && ID_TEXTO.test(valor);

/** Solo claves de la lista blanca y con forma válida; si no queda nada, no hay details. */
function detallesSeguros(detail: unknown): Partial<Record<ClaveDetallePermitida, string | string[]>> | undefined {
  const leido = leerDetalle(detail);
  if (!leido) return undefined;
  const seguro: Partial<Record<ClaveDetallePermitida, string | string[]>> = {};
  if (esId(leido.vigenteId)) seguro.vigenteId = leido.vigenteId;
  if (Array.isArray(leido.pagoIds) && leido.pagoIds.length > 0 && leido.pagoIds.every(esId)) seguro.pagoIds = leido.pagoIds;
  if (typeof leido.motivo === 'string' && MOTIVO.test(leido.motivo)) seguro.motivo = leido.motivo;
  return Object.keys(seguro).length > 0 ? seguro : undefined;
}

export const mapearErrorConciliacion: MapearErrorConciliacion = (error) => {
  const codigo = (error as { code?: unknown } | null)?.code;
  if (typeof codigo !== 'string' || !(CODIGOS_DBA as readonly string[]).includes(codigo)) throw error;
  const co = codigo as CodigoDba;
  throw new AppError(ERRORES_CONCILIACION[co], MENSAJES[co], detallesSeguros((error as { detail?: unknown }).detail));
};
