import { z } from 'zod';
import { idSchema, isoDate, pageFields } from './operacion.schema.js';
const integer = z.number().int().nonnegative();
const money = z.string().regex(/^-?\d+\.\d{2}$/);
const flag = z.enum(['true','false']).optional();
export const tarifaConexionQuery = z.strictObject({ sectorId: z.coerce.number().pipe(idSchema).optional(), tipoTarifaId: z.coerce.number().pipe(idSchema).optional(),
  excepcion: flag, terceraEdad: flag, cisterna: flag, q: z.string().trim().min(1).max(100).optional(), ...pageFields });
export const tarifaConexionRow = z.strictObject({ conexionId: idSchema, codigo: z.string(), abonadoId: idSchema, abonado: z.string(), fechaNacimiento: isoDate.nullable(), edad: integer.nullable(),
  esTerceraEdad: z.boolean(), tieneCisterna: z.boolean(), tieneExcepcion: z.boolean(), tipoTarifaId: idSchema.nullable(), tarifa: z.string().nullable(), montoVigente: money.nullable() });
export const tarifaConexionResponse = z.strictObject({ items: z.array(tarifaConexionRow), total: integer, resumen: z.strictObject({ conexiones: integer, conExcepcion: integer,
  terceraEdad: integer, conCisterna: integer, proyeccionMensual: money, porTarifa: z.array(z.strictObject({ tarifa: z.string(), conexiones: integer, montoMensual: money.nullable(), montoTotal: money })) }) });
export type TarifaConexionQuery = z.infer<typeof tarifaConexionQuery>;
export const tarifaConexionDetail = tarifaConexionRow.extend({ tipoTarifaNombre: z.string().nullable(), requiereTerceraEdad: z.boolean().nullable(), requiereCisterna: z.boolean().nullable(),
  vigenteDesde: isoDate.nullable(), vigenteHasta: isoDate.nullable(), origen: z.enum(['excepcion','abonado']), edadTerceraEdadJunta: integer,
  tarifaSinExcepcion: z.strictObject({ tipoTarifaId: idSchema, tarifa: z.string(), tipoTarifaNombre: z.string(), montoVigente: money.nullable() }).nullable()
    .describe('Tarifa que aplicaría al quitar la excepción (perfil tercera edad/cisterna); null si ningún tipo activo corresponde') });
export const excepcionTarifaInput = z.strictObject({ tipoTarifaId: idSchema.nullable() });
