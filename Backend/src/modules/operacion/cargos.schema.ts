import { z } from 'zod';
import { idSchema, isoDate, nullableText, pageFields, positiveMoney } from './operacion.schema.js';

export const cargoQuerySchema = z.strictObject({
  estado: z.string().regex(/^(pendiente|parcial|pagado|anulado)(,(pendiente|parcial|pagado|anulado)){0,3}$/).optional(),
  tipo: z.enum(['mensualidad', 'reconexion', 'pegue', 'multa']).optional(),
  conexionId: z.coerce.number().pipe(idSchema).optional(), periodo: isoDate.optional(),
  desde: isoDate.optional(), hasta: isoDate.optional(),
  vencidos: z.enum(['true','false']).optional(),
  q: z.string().trim().min(1).max(100).optional(), ...pageFields,
}).refine(value => !value.desde || !value.hasta || value.desde <= value.hasta, 'Rango de fechas invalido');
export const generarMensualidadesSchema = z.strictObject({ periodo: isoDate });
export const pegueSchema = z.strictObject({ monto: positiveMoney.optional(), fechaVencimiento: isoDate.optional() });
export const anticipadosSchema = z.strictObject({ meses: z.number().int().min(1).max(24) });
export const anularCargoSchema = z.strictObject({ motivo: z.string().trim().min(1).max(200) });
export const cargoResponse = z.object({
  cargoId: z.number(), juntaId: z.number(), conexionId: z.number(),
  tipo: z.enum(['mensualidad', 'reconexion', 'pegue', 'multa']), periodo: nullableText, descripcion: nullableText,
  monto: z.string(), pagado: z.string(), saldo: z.string(), fechaEmision: z.string(), fechaVencimiento: z.string(),
  estado: z.enum(['pendiente', 'parcial', 'pagado', 'anulado']), tarifaId: z.number().nullable(),
});
const money = z.string().regex(/^-?\d+\.\d{2}$/);
export const cargoContractResponse = z.strictObject({
  cargoId: idSchema, conexionId: idSchema, conexionCodigo: z.string(), abonadoNombre: z.string(),
  tipo: z.enum(['mensualidad','reconexion','pegue','multa']), periodo: isoDate.nullable(), descripcion: nullableText,
  monto: money, saldo: money, estado: z.enum(['pendiente','parcial','pagado','anulado']),
  fechaEmision: isoDate, fechaVencimiento: isoDate, tarifaId: idSchema.nullable(),
  anulado: z.strictObject({ por: idSchema, en: z.iso.datetime({ offset: true }), motivo: z.string() }).nullable(),
});
const amountCount = z.strictObject({ cantidad: z.number().int().nonnegative(), monto: money });
export const cargosListResponse = z.strictObject({ items: z.array(cargoContractResponse), total: z.number().int().nonnegative(),
  resumen: z.strictObject({ pendiente: money, cobrado: money, vencidos: amountCount, anulados: amountCount }) });
export const cargoDetailResponse = cargoContractResponse.extend({ aplicaciones: z.array(z.strictObject({
  pagoId: idSchema, numeroRecibo: z.string(), fechaPago: isoDate, montoAplicado: money,
})) });
export type CargoContract = z.infer<typeof cargoContractResponse>;
export const mensualidadesResponse = z.object({ creadas: z.number() });
export const anticipadosResponse = z.object({ creados: z.number() });
export type CargoQuery = z.infer<typeof cargoQuerySchema>;
export type PegueInput = z.infer<typeof pegueSchema>;
export type Cargo = z.infer<typeof cargoResponse>;
