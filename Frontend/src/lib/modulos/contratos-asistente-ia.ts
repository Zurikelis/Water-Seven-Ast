import { z } from "zod"

export type CodigoCapacidad = "IA-00" | "IA-01" | "IA-02" | "IA-03" | "IA-04" | "IA-05"
export const MAX_PREGUNTA_IA = 500

export type Capacidad = {
  codigo: CodigoCapacidad
  nombre: string
  resultado: string
  /** Permiso de módulo que exige la capacidad; sin él no se sugiere (el servidor decide igual). */
  permiso: string | null
  /** Formulaciones equivalentes que atiende la capacidad (mínimo dos por capacidad). */
  preguntas: string[]
}

export const CAPACIDADES: Capacidad[] = [
  {
    codigo: "IA-00",
    nombre: "¿Qué puedo consultar?",
    resultado: "Lo que tu rol puede consultar a Mizu según sus permisos.",
    permiso: null,
    preguntas: ["¿Qué puedo consultar?", "¿En qué me puedes ayudar según mi rol?"],
  },
  {
    codigo: "IA-01",
    nombre: "Resumen de abonados",
    resultado: "Total registrado y distribución entre activos e inactivos.",
    permiso: "abonados.ver",
    preguntas: [
      "¿Cuántos abonados tiene la junta?",
      "Dame un resumen de los abonados",
      "¿Cuántos abonados están activos y cuántos inactivos?",
      "¿Cuál es el total de abonados registrados?",
    ],
  },
  {
    codigo: "IA-02",
    nombre: "Estado de cuentas",
    resultado: "Cantidad al día y en mora, población y fecha de corte.",
    permiso: "cobros.ver",
    preguntas: [
      "¿Cuántos abonados activos de la junta están en mora?",
      "¿Cuántos abonados activos están al día?",
      "Dame el estado de cuentas de la junta",
      "¿Cuántos abonados activos están al día y cuántos en mora?",
    ],
  },
  {
    codigo: "IA-03",
    nombre: "Recaudación por período",
    resultado: "Monto de pagos válidos entre fecha inicial y final.",
    permiso: "cobros.ver",
    preguntas: [
      "¿Cuánto se recaudó en octubre de 2026?",
      "Recaudación del 1 al 15 de noviembre de 2026",
      "¿Cuánto dinero ingresó entre el 01/09/2026 y el 30/09/2026?",
      "Total de pagos válidos del mes pasado",
    ],
  },
  {
    codigo: "IA-04",
    nombre: "Reclamos",
    resultado: "Reclamos abiertos, en proceso, resueltos y rechazados.",
    permiso: "reclamos.ver",
    preguntas: ["¿Cuántos reclamos están abiertos?", "Dame el estado de los reclamos"],
  },
  {
    codigo: "IA-05",
    nombre: "Servicio de agua",
    resultado: "Mantenimientos pendientes y en proceso e interrupciones activas.",
    permiso: "servicio.ver",
    preguntas: ["¿Hay interrupciones del servicio ahora?", "¿Cuántos mantenimientos están pendientes?"],
  },
]

const conteo = z.number().int().nonnegative()
const motivoRechazo = z.enum(["fuera_de_alcance", "sin_permiso", "argumentos_invalidos"])
const respuestaIASchema = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("abonados"), codigo: z.literal("IA-01"),
    total: conteo, activos: conteo, inactivos: conteo, fechaConsulta: z.iso.date(),
  }),
  z.object({
    tipo: z.literal("cuentas"), codigo: z.literal("IA-02"),
    alDia: conteo, enMora: conteo, poblacion: conteo, fechaCorte: z.iso.date(),
  }),
  z.object({
    tipo: z.literal("recaudacion"), codigo: z.literal("IA-03"), desde: z.iso.date(), hasta: z.iso.date(),
    monto: z.string().regex(/^-?\d+\.\d{2}$/), moneda: z.literal("HNL"), pagosValidos: conteo,
  }),
  z.object({
    tipo: z.literal("reclamos"), codigo: z.literal("IA-04"),
    abiertos: conteo, enProceso: conteo, resueltos: conteo, rechazados: conteo, fechaConsulta: z.iso.date(),
  }),
  z.object({
    tipo: z.literal("servicio"), codigo: z.literal("IA-05"),
    mantenimientosPendientes: conteo, mantenimientosEnProceso: conteo, interrupcionesActivas: conteo, fechaConsulta: z.iso.date(),
  }),
  z.object({
    tipo: z.literal("ayuda"), codigo: z.literal("IA-00"),
    capacidades: z.array(z.enum(["IA-01", "IA-02", "IA-03", "IA-04", "IA-05"])),
  }),
  z.object({ tipo: z.literal("rechazo"), motivo: motivoRechazo, mensaje: z.string() }),
])

const conversacionId = z.string().regex(/^[1-9]\d{0,18}$/)
const instante = z.iso.datetime({ offset: true })
const conversacionIASchema = z.object({ conversacionId, titulo: z.string() })

export const consultaIARespuestaSchema = z.object({ conversacionId, texto: z.string(), respuesta: respuestaIASchema })
export const listaConversacionesIASchema = z.object({
  items: z.array(conversacionIASchema.extend({ actualizadaEn: instante })),
  total: conteo,
})
export const detalleConversacionIASchema = conversacionIASchema.extend({
  mensajes: z.array(z.object({
    mensajeId: conversacionId,
    rol: z.enum(["usuario", "asistente"]),
    texto: z.string(),
    respuesta: respuestaIASchema.nullable(),
    creadoEn: instante,
  })),
})
export type ListaConversacionesIA = z.infer<typeof listaConversacionesIASchema>
export type MotivoRechazo = z.infer<typeof motivoRechazo>
export type RespuestaIA = z.infer<typeof respuestaIASchema>

export type MensajeIA =
  | { id: string; rol: "usuario"; texto: string; hora: Date }
  | { id: string; rol: "asistente"; texto: string; hora: Date; respuesta: RespuestaIA | null }
