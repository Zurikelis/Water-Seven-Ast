import { z } from 'zod';
const name = z.string().trim().min(1).max(150);
const optionalName = z.string().trim().min(1).max(150).optional();
const email = z.string().trim().pipe(z.email().max(120)).transform(value => value.toLowerCase());
export const registroInput = z.strictObject({
  junta: z.strictObject({ nombre: name, direccion: z.string().trim().min(1).max(250).optional(), telefono: z.string().trim().min(1).max(20).optional(), correo: email.optional() }),
  solicitante: z.strictObject({ primerNombre: name, segundoNombre: optionalName, primerApellido: name, segundoApellido: optionalName, correo: email }),
});
export const registroMessage = z.strictObject({ message: z.string() });
export type RegistroInput = z.infer<typeof registroInput>;
const id = z.number().int().positive().max(2147483647);
export const registroParams = z.strictObject({ solicitudId: z.coerce.number().pipe(id) });
const estado = z.enum(['pendiente','aprobada','rechazada']);
export const registroQuery = z.strictObject({ estado: estado.optional(),q: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),offset: z.coerce.number().int().min(0).max(1_000_000).default(0) });
export const solicitudResponse = z.strictObject({ solicitudId: id,
  junta: z.strictObject({ nombre: z.string(),direccion: z.string().nullable(),telefono: z.string().nullable(),correo: z.string().nullable() }),
  solicitante: z.strictObject({ primerNombre: z.string(),segundoNombre: z.string().nullable(),primerApellido: z.string(),segundoApellido: z.string().nullable(),correo: z.string() }),
  estado,fechaSolicitud: z.iso.datetime({ offset: true }),ipSolicitud: z.string().nullable(),resueltoPor: id.nullable(),resueltoEn: z.iso.datetime({ offset: true }).nullable(),motivoRechazo: z.string().nullable(),juntaId: id.nullable() });
export const solicitudesResponse = z.strictObject({ items: z.array(solicitudResponse),total: z.number().int().nonnegative() });
export type Solicitud = z.infer<typeof solicitudResponse>;
export type RegistroQuery = z.infer<typeof registroQuery>;
export const approvalResponse = z.strictObject({ solicitud: solicitudResponse,juntaId: id,correoEnviado: z.boolean(),aviso: z.string().optional() });
export const rechazoInput = z.strictObject({ motivo: z.string().trim().min(1).max(200) });

export const aprobacionInput = z.strictObject({ dni: z.string().trim().regex(/^\d{13}$/, "El DNI debe contener 13 dígitos") });
