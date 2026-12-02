import { z } from 'zod';
import { isoDate } from '../operacion/operacion.schema.js';

/** Dinero de salida: texto con dos decimales producido en SQL. */
const dinero = z.string().regex(/^-?\d+\.\d{2}$/, 'Importe decimal con dos decimales');
const entero = z.number().int().nonnegative();

export const dashboardQuery = z.strictObject({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mes en formato AAAA-MM').optional() });

export const morosoDashboard = z.object({
  conexionId: z.number().int().positive(), conexion: z.string(), abonado: z.string(), calle: z.string().nullable(),
  estado: z.enum(['activa', 'suspendida']), meses: entero, deuda: dinero, marca: z.enum(['debe_suspenderse', 'ya_suspendida']).nullable(),
});

export const dashboardResponse = z.object({
  mes: z.string(),
  indicadores: z.object({ abonados: entero, conexionesMorosas: entero, debenSuspenderse: entero, deudaMensualidades: dinero }),
  pagosPorDia: z.array(z.object({ fecha: isoDate, total: dinero })),
  morosos: z.array(morosoDashboard),
});
export type DashboardResponse = z.infer<typeof dashboardResponse>;
