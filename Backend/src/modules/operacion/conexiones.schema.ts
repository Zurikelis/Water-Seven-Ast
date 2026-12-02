import { z } from 'zod';
import { idSchema, nullableText, optionalText, pageFields } from './operacion.schema.js';

export const createConexionSchema = z.strictObject({
  abonadoId: idSchema, sectorId: idSchema, calleId: idSchema.nullable().optional(),
  codigo: z.string().trim().min(1).max(10), direccion: z.string().trim().min(1).max(200),
  tieneCisterna: z.boolean().optional(), requisitosCompletos: z.boolean().optional(),
  observaciones: optionalText(300), tipoTarifaId: idSchema.nullable().optional(),
  bloque: optionalText(30), numeroCasa: optionalText(20),
});
export const updateConexionSchema = createConexionSchema.omit({ abonadoId: true, codigo: true }).partial()
  .refine((value) => Object.keys(value).length > 0, 'Indique al menos un cambio');
export const conexionQuerySchema = z.strictObject({
  abonadoId: z.coerce.number().pipe(idSchema).optional(), sectorId: z.coerce.number().pipe(idSchema).optional(),
  estado: z.enum(['solicitada', 'activa', 'suspendida', 'cancelada']).optional(),
  search: z.string().trim().min(1).max(80).optional(), ...pageFields,
});
export const activarSchema = z.strictObject({});
export const suspenderSchema = z.strictObject({ motivo: z.string().trim().min(1).max(200).optional(), forzar: z.boolean().default(false) })
  // Una suspensión forzada salta el umbral de mora: la bitácora debe explicar siempre por qué.
  .refine((value) => !value.forzar || Boolean(value.motivo), { path: ['motivo'], message: 'La suspensión forzada requiere motivo' });
export const cancelarSchema = z.strictObject({ motivo: z.string().trim().min(1).max(200).optional() });
export const conexionResponse = z.object({
  conexionId: z.number(), juntaId: z.number(), sectorId: z.number(), calleId: z.number().nullable(), abonadoId: z.number(),
  codigo: z.string(), direccion: z.string(), estado: z.enum(['solicitada', 'activa', 'suspendida', 'cancelada']),
  fechaSolicitud: z.string(), fechaAlta: nullableText, requisitosCompletos: z.boolean(), observaciones: nullableText,
  tieneCisterna: z.boolean(), tipoTarifaId: z.number().nullable(), bloque: nullableText, numeroCasa: nullableText,
});
export const conexionDetalleResponse = conexionResponse.extend({
  mesesAdeudados: z.number(), saldoPendiente: z.string(),
  totalCargado: z.string().regex(/^\d+\.\d{2}$/), totalPagado: z.string().regex(/^\d+\.\d{2}$/),
  suspensionAbierta: z.object({ suspensionId: z.number(), fechaSuspension: z.string(), motivo: z.string() }).nullable(),
});
export const suspensionResponse = z.strictObject({ suspensionId: idSchema });
const dinero = z.string().regex(/^-?\d+\.\d{2}$/);
export const reconexionResponse = z.strictObject({
  reconectada: z.boolean(), mensualidadesAdeudadas: z.number().int().nonnegative(), deudaMensualidades: dinero,
  cargoReconexionId: idSchema.nullable(), saldoReconexion: dinero,
});
export type CreateConexion = z.infer<typeof createConexionSchema>;
export type UpdateConexion = z.infer<typeof updateConexionSchema>;
export type ConexionQuery = z.infer<typeof conexionQuerySchema>;
export type SuspenderInput = z.infer<typeof suspenderSchema>;
export type Conexion = z.infer<typeof conexionResponse>;
export type ConexionDetalle = z.infer<typeof conexionDetalleResponse>;
export type Reconexion = z.infer<typeof reconexionResponse>;

export const conexionesListaResponse = z.strictObject({ items: z.array(conexionResponse), total: z.number().int().nonnegative() });
