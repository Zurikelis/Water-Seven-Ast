import { z } from 'zod';
import { idSchema, isoDate, nullableText } from './operacion.schema.js';

const money = z.string().regex(/^-?\d+\.\d{2}$/);
const estadoCargo = z.enum(['pagado', 'parcial', 'pendiente', 'anulado']);
export const talonarioQuery = z.strictObject({ anio: z.coerce.number().int().min(2000).max(2100).optional() });
export const talonarioResponse = z.strictObject({
  conexion: z.strictObject({ conexionId: idSchema, codigo: z.string(), abonadoNombre: z.string(), direccion: nullableText,
    sector: z.string(), calle: nullableText, estado: z.enum(['solicitada', 'activa', 'suspendida', 'cancelada']) }),
  anio: z.number().int(),
  tarifa: z.strictObject({ nombre: nullableText, montoMensual: money.nullable() }),
  meses: z.array(z.strictObject({ periodo: z.string().regex(/^\d{4}-\d{2}$/), cargoId: idSchema.nullable(), monto: money.nullable(),
    fechaVencimiento: isoDate.nullable(), estado: z.enum([...estadoCargo.options, 'sin_emitir', 'estimado']),
    montoPagado: money, saldo: money.nullable(), montoEstimado: money.nullable(),
    pagos: z.array(z.strictObject({ pagoId: idSchema, serie: z.string(), numeroRecibo: z.string(), fechaPago: isoDate, montoAplicado: money })) })).length(12),
  otrosCargos: z.array(z.strictObject({ cargoId: idSchema, tipo: z.enum(['pegue', 'reconexion', 'multa']), descripcion: nullableText,
    monto: money, estado: estadoCargo, fechaVencimiento: isoDate.nullable(), montoPagado: money })),
  totales: z.strictObject({ cargado: money, pagado: money, saldo: money }),
});
export type Talonario = z.infer<typeof talonarioResponse>;
