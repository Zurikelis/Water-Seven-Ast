import { z } from 'zod';
import { idSchema } from './operacion.schema.js';
const money = z.string().regex(/^-?\d+\.\d{2}$/);
export const cajaQuery = z.strictObject({ q: z.string().trim().min(1).max(100).optional(), limit: z.coerce.number().int().min(1).max(50).default(10) });
export const cajaResponse = z.array(z.strictObject({ conexionId: idSchema, codigo: z.string(), abonadoNombre: z.string(), dni: z.string(), direccion: z.string(),
  estado: z.enum(['solicitada','activa','suspendida','cancelada']), tarifa: z.string().nullable(), montoMensual: money.nullable(), mesesAdeudados: z.number().int().nonnegative(), deudaTotal: money }));
export type CajaQuery = z.infer<typeof cajaQuery>;
