/**
 * Asistente IA — DATOS DE EJEMPLO (solo maquetado, sin lógica ni llamadas al backend).
 * Los tipos describen la forma de respuesta que Frontend espera de Backend; ver
 * docs/solicitudes/backend/2026-12-01T10-00-00-api-asistente-ia.md.
 */

export type CodigoCapacidad = "IA-01" | "IA-02" | "IA-03"

export type Capacidad = {
  codigo: CodigoCapacidad
  nombre: string
  resultado: string
  /** Formulaciones equivalentes que atiende la capacidad (mínimo dos por capacidad). */
  preguntas: string[]
}

export const CAPACIDADES: Capacidad[] = [
  {
    codigo: "IA-01",
    nombre: "Resumen de abonados",
    resultado: "Total registrado y distribución entre activos e inactivos.",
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
    preguntas: [
      "¿Cuántos abonados están en mora?",
      "¿Cuántas cuentas están al día?",
      "Dame el estado de cuentas de la junta",
      "¿Qué porcentaje de abonados está al día?",
    ],
  },
  {
    codigo: "IA-03",
    nombre: "Recaudación por período",
    resultado: "Monto de pagos válidos entre fecha inicial y final.",
    preguntas: [
      "¿Cuánto se recaudó en octubre de 2026?",
      "Recaudación del 1 al 15 de noviembre de 2026",
      "¿Cuánto dinero ingresó entre el 01/09/2026 y el 30/09/2026?",
      "Total de pagos válidos del mes pasado",
    ],
  },
]

export type MotivoRechazo = "fuera_de_alcance" | "sin_permiso" | "argumentos_invalidos"

export type RespuestaIA =
  | { tipo: "abonados"; codigo: "IA-01"; total: number; activos: number; inactivos: number; fechaConsulta: string }
  | { tipo: "cuentas"; codigo: "IA-02"; alDia: number; enMora: number; poblacion: number; fechaCorte: string }
  | { tipo: "recaudacion"; codigo: "IA-03"; desde: string; hasta: string; monto: string; moneda: "HNL"; pagosValidos: number }
  | { tipo: "rechazo"; motivo: MotivoRechazo; mensaje: string }

export type MensajeIA =
  | { id: string; rol: "usuario"; texto: string; hora: string }
  | { id: string; rol: "asistente"; texto: string; hora: string; respuesta: RespuestaIA }

export const CONVERSACION_EJEMPLO: MensajeIA[] = [
  { id: "m1", rol: "usuario", texto: "¿Cuántos abonados tiene la junta?", hora: "09:12" },
  {
    id: "m2", rol: "asistente", hora: "09:12",
    texto: "Tu junta tiene 248 abonados registrados.",
    respuesta: { tipo: "abonados", codigo: "IA-01", total: 248, activos: 231, inactivos: 17, fechaConsulta: "2026-12-01" },
  },
  { id: "m3", rol: "usuario", texto: "¿Cuántos están en mora?", hora: "09:13" },
  {
    id: "m4", rol: "asistente", hora: "09:13",
    texto: "Al corte del 30/11/2026, 42 de 231 abonados activos están en mora.",
    respuesta: { tipo: "cuentas", codigo: "IA-02", alDia: 189, enMora: 42, poblacion: 231, fechaCorte: "2026-11-30" },
  },
  { id: "m5", rol: "usuario", texto: "¿Cuánto se recaudó en noviembre de 2026?", hora: "09:14" },
  {
    id: "m6", rol: "asistente", hora: "09:14",
    texto: "Entre el 01/11/2026 y el 30/11/2026 se recaudaron L 58,420.00 en pagos válidos.",
    respuesta: { tipo: "recaudacion", codigo: "IA-03", desde: "2026-11-01", hasta: "2026-11-30", monto: "58420.00", moneda: "HNL", pagosValidos: 187 },
  },
  { id: "m7", rol: "usuario", texto: "Registra un pago de L 300 para el abonado 15", hora: "09:15" },
  {
    id: "m8", rol: "asistente", hora: "09:15",
    texto: "No puedo hacer eso.",
    respuesta: {
      tipo: "rechazo", motivo: "fuera_de_alcance",
      mensaje: "El asistente es de solo lectura: no registra pagos ni modifica información. Solo responde consultas sobre abonados, estado de cuentas y recaudación de tu junta.",
    },
  },
]
