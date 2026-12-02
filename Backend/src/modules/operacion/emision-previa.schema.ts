import { z } from 'zod';
import { idSchema, isoDate, pageFields } from './operacion.schema.js';
const validation = z.enum(['lista','ya_emitida','sin_tarifa']);
const integer = z.number().int().nonnegative();
const money = z.string().regex(/^-?\d+\.\d{2}$/);
export const previaQuery = z.strictObject({ periodo: isoDate, validacion: validation.optional(), q: z.string().trim().min(1).max(100).optional(), ...pageFields });
export const previaRow = z.strictObject({ conexionId: idSchema, codigo: z.string(), abonado: z.string(), ubicacion: z.string(), tarifa: z.string().nullable(), monto: money.nullable(), validacion: validation });
export const previaResponse = z.strictObject({ items: z.array(previaRow), total: integer, resumen: z.strictObject({ periodo: isoDate, conexionesActivas: integer, porCrear: integer, yaExistentes: integer, sinTarifa: integer, montoEstimado: money }) });
export type PreviaQuery = z.infer<typeof previaQuery>;
