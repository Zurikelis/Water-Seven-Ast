import { z } from 'zod';
import { resourceId } from '../juntas/juntas.schema.js';

export const categoriaAccion = z.enum(['sesion', 'creacion', 'edicion', 'anulacion']);
const recordId = z.string().regex(/^[1-9]\d{0,18}$/).refine(v => /^[1-9]\d{0,18}$/.test(v) && BigInt(v) <= 9223372036854775807n, 'ID fuera de rango');
export const auditQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(1000000).default(0),
  usuarioId: resourceId.optional(), registroId: recordId.optional(),
  accion: z.string().trim().min(1).max(40).optional(),
  tabla: z.string().trim().min(1).max(60).optional(),
  modulo: z.string().trim().min(1).max(60).optional(),
  // Texto literal que se busca en el nombre o el correo de quien hizo el cambio.
  persona: z.string().trim().min(1).max(80).optional(),
  categoria: categoriaAccion.optional(),
  desde: z.iso.datetime({ offset: true }).optional(), hasta: z.iso.datetime({ offset: true }).optional(),
}).refine(q => !q.desde || !q.hasta || Date.parse(q.hasta) >= Date.parse(q.desde), 'Rango de fechas invalido');
export type AuditQuery = z.infer<typeof auditQuery>;
export const auditResponse = z.array(z.object({
  id: z.string(), juntaId: z.number().nullable(), usuarioId: z.number().nullable(),
  accion: z.string(), tabla: z.string().nullable(), registroId: z.string().nullable(),
  fecha: z.string(), ipOrigen: z.string().nullable(), modulo: z.string(), categoria: categoriaAccion, detalle: z.record(z.string(), z.unknown()),
  // Quién lo hizo (nombre, correo y roles activos en la junta del evento) y su junta; null si lo hizo el sistema.
  usuario: z.strictObject({ nombre: z.string(), correo: z.string(), roles: z.array(z.string()) }).nullable(),
  junta: z.strictObject({ nombre: z.string() }).nullable(),
}));
export const auditSummaryResponse = z.object({
  totalEventos: z.number().int().nonnegative(), totalActores: z.number().int().nonnegative(),
  porActor: z.array(z.object({ usuarioId: z.number().nullable(), eventos: z.number().int().positive(),
    primeraActividad: z.iso.datetime({ offset: true }), ultimaActividad: z.iso.datetime({ offset: true }) })),
});
