import { z } from 'zod';
import { idSchema, pageFields } from '../operacion/operacion.schema.js';
const name = z.string().trim().min(1).max(150);
const optionalName = z.string().trim().min(1).max(150).optional();
const instant = z.iso.datetime({ offset: true });
export const invitationInput = z.strictObject({ email: z.string().trim().toLowerCase().max(120).regex(/^[^@\s]+@[^@\s]+\.[^@\s]+$/),
  roleIds: z.array(idSchema).min(1).max(10).refine(ids => new Set(ids).size === ids.length, 'Roles repetidos'),
  mensaje: z.string().trim().max(300).optional(), diasVigencia: z.number().int().min(1).max(30).default(7) });
export const invitationQuery = z.strictObject({ ...pageFields, estado: z.enum(['pendiente','aceptada','revocada','vencida']).optional(), q: z.string().trim().min(1).max(120).optional() });
export const acceptanceInput = z.strictObject({ dni: z.string().regex(/^\d{13}$/), firstName: name, middleName: optionalName,
  lastName: name, secondLastName: optionalName, username: z.string().trim().min(1).max(50), password: z.string().min(12).max(128) });
export const invitationItem = z.strictObject({ invitacionId: idSchema, email: z.string(), roleIds: z.array(idSchema),
  estado: z.enum(['pendiente','aceptada','revocada','vencida']), creadaEn: instant, expiraEn: instant,
  aceptadaEn: instant.nullable(), revocadaEn: instant.nullable(), invitadaPor: z.strictObject({ usuarioId: idSchema, nombre: z.string() }),
  envios: z.number().int(), ultimoEnvioEn: instant.nullable(), usuarioId: idSchema.nullable(), mensaje: z.string().nullable() });
export const invitationSent = invitationItem.extend({ correoEnviado: z.boolean() });
export const invitationList = z.strictObject({ items: z.array(invitationItem), total: z.number().int(), resumen: z.strictObject({
  pendientes: z.number().int(), aceptadas: z.number().int(), vencidas: z.number().int(), revocadas: z.number().int(), total: z.number().int() }) });
export const invitationPublic = z.strictObject({ juntaNombre: z.string(), correoEnmascarado: z.string(), roles: z.array(z.string()), expiraEn: instant });
export type InvitationInput = z.infer<typeof invitationInput>;
export type InvitationQuery = z.infer<typeof invitationQuery>;
export type AcceptanceInput = z.infer<typeof acceptanceInput>;
export type InvitationItem = z.infer<typeof invitationItem>;
