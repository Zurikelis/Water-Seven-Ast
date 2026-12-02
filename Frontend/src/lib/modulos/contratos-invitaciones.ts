import { z } from "zod"
const id = z.number().int().positive()
const instante = z.iso.datetime({ offset: true })
export const invitacionSchema = z.object({ invitacionId: id, email: z.string(), roleIds: z.array(id), estado: z.enum(["pendiente", "aceptada", "vencida", "revocada"]), creadaEn: instante, expiraEn: instante, aceptadaEn: instante.nullable(), revocadaEn: instante.nullable(), invitadaPor: z.object({ usuarioId: id, nombre: z.string() }), envios: z.number().int(), ultimoEnvioEn: instante.nullable(), usuarioId: id.nullable(), mensaje: z.string().nullable() })
export const invitacionEnvioSchema = invitacionSchema.extend({ correoEnviado: z.boolean() })
export const invitacionesRespuestaSchema = z.object({ items: z.array(invitacionSchema), total: z.number().int().nonnegative(), resumen: z.object({ pendientes: z.number().int(), aceptadas: z.number().int(), vencidas: z.number().int(), revocadas: z.number().int(), total: z.number().int() }) })
export const invitacionPublicaSchema = z.object({ juntaNombre: z.string(), correoEnmascarado: z.string(), roles: z.array(z.string()), expiraEn: instante })
export type InvitacionApi = z.infer<typeof invitacionSchema>
