import { z } from 'zod';
import { idSchema, isoDate, nullableText, pageFields, positiveMoney } from './operacion.schema.js';

const metodo = z.enum(['efectivo', 'transferencia', 'deposito', 'cheque']);
export const registrarPagoSchema = z.strictObject({
  conexionId: idSchema, monto: positiveMoney, metodo, referenciaComprobante: z.string().trim().min(1).max(60).optional(),
  fecha: isoDate.optional(), cuentaId: idSchema.optional(), anticipar: z.boolean().default(false),
  serie: z.string().regex(/^[A-Z]{2,10}$/, 'La serie debe tener de 2 a 10 letras mayúsculas').default('SIS'),
  numeroRecibo: z.string().trim().min(1).max(30).optional(), descripcion: z.string().trim().min(1).max(200).optional(),
}).refine((value) => value.metodo === 'efectivo' || Boolean(value.referenciaComprobante), { path: ['referenciaComprobante'], message: 'Este método exige referencia o comprobante' });
export const anularPagoSchema = z.strictObject({ motivo: z.string().trim().min(1).max(200) });
export const verificarPagoSchema = z.strictObject({ aprobado: z.boolean() });
export const pagoQuerySchema = z.strictObject({
  desde: isoDate.optional(), hasta: isoDate.optional(), metodo: metodo.optional(),
  estado: z.enum(['registrado', 'anulado']).optional(),
  estadoVerificacion: z.enum(['no_requerida', 'pendiente', 'verificado', 'rechazado']).optional(),
  q: z.string().trim().min(1).max(80).optional(),
  conexionId: z.coerce.number().pipe(idSchema).optional(), ...pageFields,
}).refine((value) => !value.desde || !value.hasta || value.hasta >= value.desde, 'Rango de fechas invalido');
const dinero = z.string().regex(/^-?\d+\.\d{2}$/);
const instante = z.iso.datetime({ offset: true });
export const pagoResponse = z.strictObject({
  pagoId: idSchema, conexionId: idSchema, conexionCodigo: z.string(), abonadoNombre: z.string(),
  numeroRecibo: z.string(), serie: z.string(), fechaPago: isoDate, total: dinero,
  metodo, referenciaComprobante: nullableText,
  estado: z.enum(['registrado', 'anulado']), estadoVerificacion: z.enum(['no_requerida', 'pendiente', 'verificado', 'rechazado']),
  cuentaId: idSchema.nullable(), descripcion: nullableText, usuarioId: idSchema, fechaRegistro: instante,
  verificadoPor: idSchema.nullable(), verificadoEn: instante.nullable(),
  anulado: z.strictObject({ por: idSchema, en: instante, motivo: z.string() }).nullable(),
  // Quién registró el cobro, para el recibo: solo nombre y apellido y su rol vigente en la junta del pago (sin usuario, DNI ni correo).
  registradoPor: z.strictObject({ primerNombre: z.string(), primerApellido: z.string(), rol: z.string().nullable() }).nullable(),
  // Cuenta donde entró el cobro, para el recibo: nunca el número completo, solo los últimos 4 dígitos.
  cuenta: z.strictObject({ tipo: z.enum(['caja', 'corriente', 'ahorro']), alias: nullableText, banco: nullableText, numeroEnmascarado: nullableText }).nullable(),
});
export const pagoDetalleResponse = pagoResponse.extend({
  detalle: z.array(z.strictObject({ cargoId: idSchema, descripcion: z.string(), tipo: z.enum(['mensualidad', 'reconexion', 'pegue', 'multa']), periodo: isoDate.nullable(), montoAplicado: dinero })),
});
export const pagosListaResponse = z.strictObject({ items: z.array(pagoResponse), total: z.number().int().nonnegative() });
export const pagosPendientesQuery = z.strictObject({...pageFields,q:z.string().trim().min(1).max(80).optional(),desde:isoDate.optional(),hasta:isoDate.optional(),metodo:metodo.optional()})
  .refine(value=>!value.desde||!value.hasta||value.hasta>=value.desde,'Rango de fechas invalido');
export type PagosPendientesQuery=z.infer<typeof pagosPendientesQuery>;
const subtotal=z.strictObject({cantidad:z.number().int().nonnegative(),total:dinero});
export const pagosPendientesResponse = z.strictObject({ total: z.number().int().nonnegative(),resumen:subtotal.extend({depositos:subtotal,transferencias:subtotal}), items: z.array(z.strictObject({
  pagoId: idSchema, numeroRecibo: z.string(), fechaPago: isoDate, metodo, referenciaComprobante: nullableText,
  total: dinero, conexion: z.string(), diasPendiente: z.number().int().nonnegative(),
})) });
export type RegistrarPago = z.infer<typeof registrarPagoSchema>;
export type PagoQuery = z.infer<typeof pagoQuerySchema>;
export type Pago = z.infer<typeof pagoResponse>;
export type PagoLinea = z.infer<typeof pagoDetalleResponse>['detalle'][number];
