import { z } from 'zod';
import { idSchema, isoDate, nullableText, optionalText, pageFields } from './operacion.schema.js';

const required = (max: number) => z.string().trim().min(1).max(max);
export const createAbonadoSchema = z.strictObject({
  primerNombre: required(150), segundoNombre: optionalText(150),
  primerApellido: required(150), segundoApellido: optionalText(150),
  dni: z.string().trim().regex(/^[0-9]{13}$/, 'El DNI debe tener 13 dígitos'),
  telefono: optionalText(20), correo: z.string().trim().pipe(z.email().max(120)).transform(value=>value.toLowerCase()),
  fechaNacimiento: isoDate.nullable().optional(), tipoTarifaId: idSchema,
});
export const updateAbonadoSchema = createAbonadoSchema.partial().refine((value) => Object.keys(value).length > 0, 'Indique al menos un cambio');
export const abonadoEstadoSchema = z.strictObject({ activo: z.boolean() });
export const abonadoQuerySchema = z.strictObject({
  search: z.string().trim().min(1).max(80).optional(), estado: z.enum(['activo', 'inactivo']).optional(), ...pageFields,
});
export const abonadoResponse = z.object({
  abonadoId: z.number(), juntaId: z.number(), tipoTarifaId: z.number(), dni: nullableText, telefono: nullableText, correo: nullableText,
  estado: z.enum(['activo', 'inactivo']), fechaRegistro: z.string(), primerNombre: z.string(), segundoNombre: nullableText,
  primerApellido: z.string(), segundoApellido: nullableText, fechaNacimiento: nullableText, nombreCompleto: z.string(),
  terceraEdad: z.boolean().nullable(),
});
export const abonadoDetalleResponse = abonadoResponse.extend({
  conexiones: z.array(z.object({ conexionId: z.number(), codigo: z.string(), direccion: z.string(), estado: z.string() })),
});
export type CreateAbonado = z.infer<typeof createAbonadoSchema>;
export type UpdateAbonado = z.infer<typeof updateAbonadoSchema>;
export type AbonadoQuery = z.infer<typeof abonadoQuerySchema>;
export type Abonado = z.infer<typeof abonadoResponse>;
export type AbonadoConexion = z.infer<typeof abonadoDetalleResponse>['conexiones'][number];

export const abonadosListaResponse = z.strictObject({ items: z.array(abonadoResponse.extend({ conexiones: z.number().int().nonnegative() })), total: z.number().int().nonnegative() });
