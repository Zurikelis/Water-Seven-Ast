import { z } from 'zod';
import { resourceId } from '../juntas/juntas.schema.js';

/** Dinero como texto decimal con exactamente dos decimales (contrato Frontend, RULES §7.2). */
export const dinero = z.string().regex(/^-?\d+\.\d{2}$/, 'Importe decimal con dos decimales');
const entero = z.number().int().nonnegative();
const id = z.number().int().positive();
const fecha = z.iso.date();
// La query se valida dos veces (Fastify y el helper): acepta el texto original y el boolean ya transformado.
const booleanoTexto = z.union([z.boolean(), z.enum(['true', 'false']).transform(v => v === 'true')]);

export const paginacion = {
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
};

/** La máscara del DNI vive en security/dni.ts (única para toda la API); se reexporta por compatibilidad. */
export { maskDni } from '../../security/dni.js';

export const morososQuery = z.strictObject({
  ...paginacion,
  sectorId: resourceId.optional(),
  candidataSuspension: booleanoTexto.optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

export const morosoItem = z.object({
  conexionId: id, codigo: z.string(), abonadoId: id, dni: z.string(), nombreCompleto: z.string(),
  sector: z.string(), calle: z.string().nullable(), bloque: z.string().nullable(), numeroCasa: z.string().nullable(),
  estadoConexion: z.string(), mesesAdeudados: entero, deudaMensualidades: dinero, deudaOtros: dinero, deudaTotal: dinero,
  desdePeriodo: fecha.nullable(), hastaPeriodo: fecha.nullable(), umbralMeses: entero, candidataSuspension: z.boolean(),
});
export type MorosoItem = z.infer<typeof morosoItem>;

export const morososResponse = z.object({
  items: z.array(morosoItem), total: entero,
  resumen: z.object({ conexiones: entero, deudaTotal: dinero, candidatas: entero }),
});

export const suspensionesQuery = z.strictObject({
  ...paginacion,
  conexionId: resourceId.optional(),
  abiertas: booleanoTexto.optional(),
});

export const suspensionItem = z.object({
  suspensionId: id, conexionId: id, conexionCodigo: z.string(), fechaSuspension: fecha, motivo: z.string(),
  mesesAdeudados: entero.nullable(), fechaReconexion: fecha.nullable(), usuarioId: id,
  usuarioReconexionId: id.nullable(), cargoReconexionId: id.nullable(),
});
export type SuspensionItem = z.infer<typeof suspensionItem>;

export const suspensionesResponse = z.object({ items: z.array(suspensionItem), total: entero });
