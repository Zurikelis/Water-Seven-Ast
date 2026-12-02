import { z } from 'zod';
import { resourceId } from '../juntas/juntas.schema.js';
import { idSchema, isoDate, pageFields } from '../operacion/operacion.schema.js';

/** Dinero de salida: texto con dos decimales producido en SQL. */
export const dinero = z.string().regex(/^-?\d+\.\d{2}$/, 'Importe decimal con dos decimales');
/** Costo de entrada ≥ 0, cabe en numeric(12,2); se normaliza a dos decimales. */
export const montoNoNegativo = z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Importe decimal no negativo con hasta dos decimales')
  .transform(v => { const [e, f = ''] = v.split('.'); return `${e!.replace(/^0+(?=\d)/, '')}.${f.padEnd(2, '0')}`; });
const instante = z.iso.datetime({ offset: true });
const texto = (max: number) => z.string().trim().min(1).max(max);
const id = z.number().int().positive();
const entero = z.number().int().nonnegative();
// La query se valida dos veces (Fastify y el helper): acepta el texto original y el boolean ya transformado.
const booleanoTexto = z.union([z.boolean(), z.enum(['true', 'false']).transform(v => v === 'true')]);
const rango = <T extends { desde?: string; hasta?: string }>(q: T) => !q.desde || !q.hasta || q.hasta >= q.desde;
const rangoError = { message: 'hasta no puede ser anterior a desde', path: ['hasta'] };

// ---------- Interrupciones ----------
export const interrupcionesQuery = z.strictObject({
  ...pageFields, sectorId: resourceId.optional(), calleId: resourceId.optional(), programada: booleanoTexto.optional(),
  estado: z.enum(['abierta', 'cerrada']).optional(), desde: isoDate.optional(), hasta: isoDate.optional(), q: texto(100).optional(),
}).refine(rango, rangoError);
export type InterrupcionesFiltro = z.infer<typeof interrupcionesQuery>;

export const crearInterrupcionBody = z.strictObject({
  calleId: idSchema, motivo: texto(250), programada: z.boolean().default(true), fechaInicio: instante,
  fechaFin: instante.nullable().optional(), notificada: z.boolean().default(false), medioNotificacion: texto(80).nullable().optional(),
});
export type CrearInterrupcion = z.infer<typeof crearInterrupcionBody>;

export const editarInterrupcionBody = z.strictObject({
  calleId: idSchema.optional(), motivo: texto(250).optional(), programada: z.boolean().optional(), fechaInicio: instante.optional(),
  fechaFin: instante.nullable().optional(), notificada: z.boolean().optional(), medioNotificacion: texto(80).nullable().optional(),
});
export type EditarInterrupcion = z.infer<typeof editarInterrupcionBody>;

export const interrupcionItem = z.object({
  interrupcionId: id, calleId: id, calleNombre: z.string(), sectorId: id, sectorNombre: z.string(), motivo: z.string(),
  programada: z.boolean(), fechaInicio: z.string(), fechaFin: z.string().nullable(), notificada: z.boolean(),
  medioNotificacion: z.string().nullable(), usuarioId: id,
});
export type InterrupcionItem = z.infer<typeof interrupcionItem>;
export const interrupcionesResponse = z.object({
  items: z.array(interrupcionItem), total: entero, resumen: z.object({ enCurso: entero, programadas: entero, sinNotificar: entero }),
});
export type InterrupcionesResponse = z.infer<typeof interrupcionesResponse>;

// ---------- Mantenimientos ----------
export const tipoMantenimiento = z.enum(['preventivo', 'correctivo']);
export const estadoMantenimiento = z.enum(['pendiente', 'en_proceso', 'resuelto', 'cancelado']);
export type EstadoMantenimiento = z.infer<typeof estadoMantenimiento>;

export const mantenimientosQuery = z.strictObject({
  ...pageFields, sectorId: resourceId.optional(), tipo: tipoMantenimiento.optional(), estado: estadoMantenimiento.optional(),
  desde: isoDate.optional(), hasta: isoDate.optional(), q: texto(100).optional(),
}).refine(rango, rangoError);
export type MantenimientosFiltro = z.infer<typeof mantenimientosQuery>;

export const crearMantenimientoBody = z.strictObject({
  titulo: texto(150), descripcion: texto(500).nullable().optional(), tipo: tipoMantenimiento, sectorId: idSchema.nullable().optional(),
  fechaReporte: isoDate.optional(), costo: montoNoNegativo.optional(), responsable: texto(100).nullable().optional(),
  // El formulario de Frontend también envía estos dos campos al crear: solo se aceptan con su valor inicial y se descartan.
  estado: z.literal('pendiente').optional(), fechaResolucion: z.null().optional(),
}).transform(({ estado: _estado, fechaResolucion: _fecha, ...datos }) => datos);
export type CrearMantenimiento = z.infer<typeof crearMantenimientoBody>;

export const editarMantenimientoBody = z.strictObject({
  titulo: texto(150).optional(), descripcion: texto(500).nullable().optional(), tipo: tipoMantenimiento.optional(),
  sectorId: idSchema.nullable().optional(), fechaReporte: isoDate.optional(), costo: montoNoNegativo.optional(),
  responsable: texto(100).nullable().optional(), estado: estadoMantenimiento.optional(), fechaResolucion: isoDate.nullable().optional(),
});
export type EditarMantenimiento = z.infer<typeof editarMantenimientoBody>;

export const mantenimientoItem = z.object({
  mantenimientoId: id, sectorId: id.nullable(), sectorNombre: z.string().nullable(), movimientoId: id.nullable(), titulo: z.string(),
  descripcion: z.string().nullable(), tipo: tipoMantenimiento, fechaReporte: isoDate, fechaResolucion: isoDate.nullable(),
  estado: estadoMantenimiento, costo: dinero, responsable: z.string().nullable(), tieneFoto: z.boolean(), usuarioId: id,
});
export type MantenimientoItem = z.infer<typeof mantenimientoItem>;
export const mantenimientosResponse = z.object({
  items: z.array(mantenimientoItem), total: entero,
  resumen: z.object({ pendientes: entero, enProceso: entero, resueltos: entero, costoTotal: dinero }),
});
export type MantenimientosResponse = z.infer<typeof mantenimientosResponse>;
