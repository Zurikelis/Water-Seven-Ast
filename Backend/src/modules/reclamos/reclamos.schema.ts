import { z } from 'zod';
import { idSchema, isoDate, pageFields } from '../operacion/operacion.schema.js';
import { resourceId } from '../juntas/juntas.schema.js';

export const categoria = z.enum(['reclamo', 'solicitud', 'consulta']);
export const tipo = z.enum(['fuga', 'sin_agua', 'calidad', 'cobro', 'derrame', 'valvula', 'distribucion', 'otro']);
export const estado = z.enum(['abierto', 'en_proceso', 'resuelto', 'rechazado']);
const texto = z.string().trim().min(1).max(500);
export const datosFormulario = z.record(z.string(), z.union([z.string().max(200), z.number(), z.boolean()]))
  .refine(value => Object.keys(value).length <= 20, 'Máximo 20 claves');
export const crearReclamoBody = z.strictObject({ categoria, tipo, descripcion: texto,
  conexionId: idSchema.nullable().optional(), datosFormulario: datosFormulario.optional() });
export const editarReclamoBody = crearReclamoBody.partial().refine(value => Object.keys(value).length > 0, 'Indique al menos un campo');
export const responderReclamoBody = z.strictObject({ estado: z.enum(['en_proceso', 'resuelto', 'rechazado']), respuesta: texto.optional() })
  .refine(value => value.estado === 'en_proceso' || value.respuesta !== undefined, 'Resolver o rechazar exige respuesta');
export const reclamosQuery = z.strictObject({ ...pageFields, categoria: categoria.optional(), tipo: tipo.optional(), estado: estado.optional(),
  conexionId: resourceId.optional(), q: z.string().trim().min(1).max(100).optional(), desde: isoDate.optional(), hasta: isoDate.optional() })
  .refine(value => !value.desde || !value.hasta || value.hasta >= value.desde, 'Rango de fechas inválido');
export const reclamoItem = z.object({ reclamoId: idSchema, conexionId: idSchema.nullable(), conexionCodigo: z.string().nullable(),
  abonadoNombre: z.string().nullable(), categoria, tipo, descripcion: z.string(), estado, fecha: z.iso.datetime({ offset: true }),
  respuesta: z.string().nullable(), fechaRespuesta: z.iso.datetime({ offset: true }).nullable(), respondidoPor: idSchema.nullable(),
  usuarioId: idSchema, tieneFoto: z.boolean(), datosFormulario });
export const reclamosResponse = z.object({ items: z.array(reclamoItem), total: z.number().int().nonnegative(), resumen: z.object({
  abiertos: z.number().int().nonnegative(), enProceso: z.number().int().nonnegative(), resueltos: z.number().int().nonnegative(), rechazados: z.number().int().nonnegative() }) });
export type CrearReclamo = z.infer<typeof crearReclamoBody>;
export type EditarReclamo = z.infer<typeof editarReclamoBody>;
export type ResponderReclamo = z.infer<typeof responderReclamoBody>;
export type ReclamosFiltro = z.infer<typeof reclamosQuery>;
export type ReclamoItem = z.infer<typeof reclamoItem>;
export type ReclamosResponse = z.infer<typeof reclamosResponse>;
