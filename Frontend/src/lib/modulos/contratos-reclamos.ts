import { z } from "zod"
export const categoriasReclamo = { reclamo: "Reclamo", solicitud: "Solicitud", consulta: "Consulta" } as const
export const tiposReclamo = { fuga: "Fuga", sin_agua: "Sin agua", calidad: "Calidad del agua", cobro: "Cobro", derrame: "Derrame", valvula: "Válvula", distribucion: "Distribución", otro: "Otro" } as const
export const estadosReclamo = { abierto: "Abierto", en_proceso: "En proceso", resuelto: "Resuelto", rechazado: "Rechazado" } as const
const id = z.number().int().positive()
const instante = z.iso.datetime({ offset: true })
export const reclamoSchema = z.object({
  reclamoId: id, conexionId: id.nullable(), conexionCodigo: z.string().nullable(), abonadoNombre: z.string().nullable(),
  categoria: z.enum(["reclamo", "solicitud", "consulta"]), tipo: z.enum(["fuga", "sin_agua", "calidad", "cobro", "derrame", "valvula", "distribucion", "otro"]),
  descripcion: z.string().min(1).max(500), estado: z.enum(["abierto", "en_proceso", "resuelto", "rechazado"]), fecha: instante,
  respuesta: z.string().nullable(), fechaRespuesta: instante.nullable(), respondidoPor: id.nullable(), usuarioId: id,
  tieneFoto: z.boolean(), datosFormulario: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
})
const cantidad = z.number().int().nonnegative()
export const reclamosRespuestaSchema = z.object({ items: z.array(reclamoSchema), total: cantidad, resumen: z.object({ abiertos: cantidad, enProceso: cantidad, resueltos: cantidad, rechazados: cantidad }) })
export type ReclamoApi = z.infer<typeof reclamoSchema>
