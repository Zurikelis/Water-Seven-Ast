import type { InvitacionApi } from "@/lib/modulos/contratos-invitaciones"
import { fechaHoraLarga12 } from "@/lib/hora-honduras"
import { MAX_FILAS_REPORTE } from "@/hooks/use-carga-completa"
import type { ReporteTabla } from "./tipos"

export type EstadoInvitacion = InvitacionApi["estado"]
export type OrdenInvitaciones = "defecto" | "fecha-asc" | "correo" | "estado" | "vence-asc"

export const ESTADOS_INVITACION: Record<EstadoInvitacion, string> = {
  pendiente: "Pendiente",
  aceptada: "Aceptada",
  vencida: "Vencida",
  revocada: "Revocada",
}

export const COLUMNAS_INVITACIONES = [
  { id: "correo", titulo: "Correo", obligatoria: true, defecto: true },
  { id: "roles", titulo: "Roles", defecto: true },
  { id: "estado", titulo: "Estado", obligatoria: true, defecto: true },
  { id: "creada", titulo: "Enviada", defecto: true },
  { id: "vence", titulo: "Vence", defecto: true },
  { id: "invitadaPor", titulo: "Invitada por", defecto: false },
  { id: "aceptada", titulo: "Aceptada el", defecto: false },
  { id: "revocada", titulo: "Revocada el", defecto: false },
  { id: "envios", titulo: "Envíos", defecto: false },
  { id: "ultimoEnvio", titulo: "Último envío", defecto: false },
] as const

export const CIFRAS_INVITACIONES = [
  { id: "total", titulo: "Invitaciones", defecto: true },
  { id: "pendientes", titulo: "Pendientes", defecto: true },
  { id: "aceptadas", titulo: "Aceptadas", defecto: true },
  { id: "vencidas", titulo: "Vencidas", defecto: false },
  { id: "revocadas", titulo: "Revocadas", defecto: false },
  { id: "reenviadas", titulo: "Con reenvíos", defecto: false },
] as const

export const ORDENES_INVITACIONES: Record<OrdenInvitaciones, string> = {
  defecto: "Orden del servidor",
  "fecha-asc": "Más antiguas primero",
  correo: "Correo A–Z",
  estado: "Estado",
  "vence-asc": "Vencimiento más próximo",
}

export type ConfigInvitaciones = {
  busqueda: string
  estado: "todas" | EstadoInvitacion
  columnas: string[]
  cifras: string[]
  orden: OrdenInvitaciones
  mostrarFiltros: boolean
  encabezadoJunta: boolean
  orientacion: "vertical" | "horizontal"
}

export const configInicialInvitaciones = (parcial: Partial<ConfigInvitaciones> = {}): ConfigInvitaciones => ({
  busqueda: "",
  estado: "todas",
  columnas: COLUMNAS_INVITACIONES.filter((columna) => columna.defecto).map((columna) => columna.id),
  cifras: CIFRAS_INVITACIONES.filter((cifra) => cifra.defecto).map((cifra) => cifra.id),
  orden: "defecto",
  mostrarFiltros: true,
  encabezadoJunta: true,
  orientacion: "vertical",
  ...parcial,
})

const comparar = (a: string, b: string) => a.localeCompare(b, "es")
const fechaComparada = (a: string, b: string) => Date.parse(a) - Date.parse(b)
const fecha = (valor: string | null) => valor ? fechaHoraLarga12(valor) : "—"

export function armarReporteInvitaciones(
  cfg: ConfigInvitaciones,
  invitaciones: InvitacionApi[],
  nombreRol: (id: number) => string,
  truncado = false,
): ReporteTabla {
  const ordenadas = [...invitaciones]
  if (cfg.orden === "fecha-asc") {
    ordenadas.sort((a, b) => fechaComparada(a.creadaEn, b.creadaEn) || a.invitacionId - b.invitacionId)
  } else if (cfg.orden === "correo") {
    ordenadas.sort((a, b) => comparar(a.email, b.email) || fechaComparada(b.creadaEn, a.creadaEn))
  } else if (cfg.orden === "estado") {
    ordenadas.sort((a, b) => comparar(ESTADOS_INVITACION[a.estado], ESTADOS_INVITACION[b.estado]) || fechaComparada(b.creadaEn, a.creadaEn))
  } else if (cfg.orden === "vence-asc") {
    ordenadas.sort((a, b) => fechaComparada(a.expiraEn, b.expiraEn) || a.invitacionId - b.invitacionId)
  }

  const columnas = COLUMNAS_INVITACIONES.filter((columna) =>
    ("obligatoria" in columna && columna.obligatoria) || cfg.columnas.includes(columna.id),
  )
  const valores: Record<(typeof COLUMNAS_INVITACIONES)[number]["id"], (invitacion: InvitacionApi) => string> = {
    correo: (invitacion) => invitacion.email,
    roles: (invitacion) => invitacion.roleIds.map(nombreRol).join(", ") || "Sin roles",
    estado: (invitacion) => ESTADOS_INVITACION[invitacion.estado],
    creada: (invitacion) => fecha(invitacion.creadaEn),
    vence: (invitacion) => fecha(invitacion.expiraEn),
    invitadaPor: (invitacion) => invitacion.invitadaPor.nombre,
    aceptada: (invitacion) => fecha(invitacion.aceptadaEn),
    revocada: (invitacion) => fecha(invitacion.revocadaEn),
    envios: (invitacion) => String(invitacion.envios),
    ultimoEnvio: (invitacion) => fecha(invitacion.ultimoEnvioEn),
  }

  const filtros: string[] = []
  if (cfg.mostrarFiltros) {
    if (cfg.busqueda.trim()) filtros.push(`Búsqueda por correo: «${cfg.busqueda.trim()}»`)
    if (cfg.estado !== "todas") filtros.push(`Estado: ${ESTADOS_INVITACION[cfg.estado]}`)
    if (cfg.orden !== "defecto") filtros.push(`Orden: ${ORDENES_INVITACIONES[cfg.orden]}`)
  }
  if (truncado) filtros.push(`Aviso: el reporte se limitó a las primeras ${MAX_FILAS_REPORTE.toLocaleString("es-HN")} invitaciones; hay más resultados.`)

  const cifras: Record<(typeof CIFRAS_INVITACIONES)[number]["id"], string> = {
    total: String(ordenadas.length),
    pendientes: String(ordenadas.filter((invitacion) => invitacion.estado === "pendiente").length),
    aceptadas: String(ordenadas.filter((invitacion) => invitacion.estado === "aceptada").length),
    vencidas: String(ordenadas.filter((invitacion) => invitacion.estado === "vencida").length),
    revocadas: String(ordenadas.filter((invitacion) => invitacion.estado === "revocada").length),
    reenviadas: String(ordenadas.filter((invitacion) => invitacion.envios > 1).length),
  }

  return {
    titulo: "Invitaciones de la junta",
    filtros,
    columnas: columnas.map((columna) => ({
      titulo: columna.titulo,
      alinear: columna.id === "envios" ? "right" as const : "left" as const,
    })),
    grupos: [{
      titulo: null,
      filas: ordenadas.map((invitacion) => columnas.map((columna) => valores[columna.id](invitacion))),
    }],
    cifras: CIFRAS_INVITACIONES.filter((cifra) => cfg.cifras.includes(cifra.id)).map((cifra) => ({
      titulo: cifra.titulo,
      valor: cifras[cifra.id],
    })),
  }
}
