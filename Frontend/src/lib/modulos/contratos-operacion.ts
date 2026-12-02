import { z } from "zod"

// Respuestas tomadas de Backend/src/modules/operacion/{abonados,conexiones}.schema.ts.
const nullableText = z.string().nullable()
export const abonadoSchema = z.object({
  abonadoId: z.number(), juntaId: z.number(), tipoTarifaId: z.number(), dni: nullableText, telefono: nullableText, correo: nullableText,
  estado: z.enum(["activo", "inactivo"]), fechaRegistro: z.string(), primerNombre: z.string(), segundoNombre: nullableText,
  primerApellido: z.string(), segundoApellido: nullableText, fechaNacimiento: nullableText, nombreCompleto: z.string(),
  terceraEdad: z.boolean().nullable(),
})
export const abonadoDetalleSchema = abonadoSchema.extend({
  conexiones: z.array(z.object({ conexionId: z.number(), codigo: z.string(), direccion: z.string(), estado: z.string() })),
})
export const conexionSchema = z.object({
  conexionId: z.number(), juntaId: z.number(), sectorId: z.number(), calleId: z.number().nullable(), abonadoId: z.number(),
  codigo: z.string(), direccion: z.string(), estado: z.enum(["solicitada", "activa", "suspendida", "cancelada"]),
  fechaSolicitud: z.string(), fechaAlta: nullableText, requisitosCompletos: z.boolean(), observaciones: nullableText,
  tieneCisterna: z.boolean(), tipoTarifaId: z.number().nullable(), bloque: nullableText, numeroCasa: nullableText,
})
export const conexionDetalleSchema = conexionSchema.extend({
  mesesAdeudados: z.number(), saldoPendiente: z.string(),
  totalCargado: z.string().regex(/^\d+\.\d{2}$/), totalPagado: z.string().regex(/^\d+\.\d{2}$/),
  suspensionAbierta: z.object({ suspensionId: z.number(), fechaSuspension: z.string(), motivo: z.string() }).nullable(),
})
const id = z.number().int().positive().max(2147483647)
const dinero = z.string().regex(/^-?\d+\.\d{2}$/)
export const suspensionSchema = z.strictObject({ suspensionId: id })
export const reconexionSchema = z.strictObject({
  reconectada: z.boolean(), mensualidadesAdeudadas: z.number().int().nonnegative(), deudaMensualidades: dinero,
  cargoReconexionId: id.nullable(), saldoReconexion: dinero,
})
export const abonadosListaSchema = z.strictObject({ items: z.array(abonadoSchema.extend({ conexiones: z.number().int().nonnegative() })), total: z.number().int().nonnegative() })
export const conexionesListaSchema = z.strictObject({ items: z.array(conexionSchema), total: z.number().int().nonnegative() })
export const historialConexionSchema = z.array(z.object({
  id: z.string(), fecha: z.string(), accion: z.string(), usuarioId: z.number().nullable(),
}))

// Entradas equivalentes al contrato estricto del servidor, para validación de formulario.
const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable().optional()
export const abonadoInputSchema = z.strictObject({
  primerNombre: z.string().trim().min(1).max(150), segundoNombre: optionalText(150),
  primerApellido: z.string().trim().min(1).max(150), segundoApellido: optionalText(150),
  dni: z.string().trim().regex(/^[0-9]{13}$/, "El DNI debe tener 13 dígitos"),
  telefono: optionalText(20), correo: z.string().trim().pipe(z.email().max(120)).transform(value=>value.toLowerCase()),
  fechaNacimiento: z.iso.date().nullable().optional(), tipoTarifaId: id,
})
export const abonadoUpdateSchema=abonadoInputSchema.partial()
export const conexionInputSchema = z.strictObject({
  abonadoId: id, sectorId: id, calleId: id.nullable().optional(), codigo: z.string().trim().min(1).max(10),
  direccion: z.string().trim().min(1).max(200), tieneCisterna: z.boolean().optional(), requisitosCompletos: z.boolean().optional(),
  observaciones: optionalText(300), tipoTarifaId: id.nullable().optional(), bloque: optionalText(30), numeroCasa: optionalText(20),
})
export const conexionUpdateSchema = conexionInputSchema.omit({ abonadoId: true, codigo: true }).partial()
  .refine(value => Object.keys(value).length > 0, "Indique al menos un cambio")

export type AbonadoApi = z.infer<typeof abonadoSchema>
export type AbonadoDetalleApi = z.infer<typeof abonadoDetalleSchema>
export type ConexionApi = z.infer<typeof conexionSchema>
export type ConexionDetalleApi = z.infer<typeof conexionDetalleSchema>
export type AbonadoInput = z.infer<typeof abonadoInputSchema>
export type AbonadoUpdate = z.infer<typeof abonadoUpdateSchema>
export type ConexionInput = z.infer<typeof conexionInputSchema>
export type ReconexionApi = z.infer<typeof reconexionSchema>
export const ESTADO_CONEXION = { solicitada: "En trámite", activa: "Activa", suspendida: "Suspendida", cancelada: "Cancelada" } as const
