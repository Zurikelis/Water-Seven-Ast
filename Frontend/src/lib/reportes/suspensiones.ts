import { hoyLocal } from "@/lib/operaciones-api"
import type { Suspension } from "@/lib/modulos/contratos"
import { fechaCorta } from "@/lib/modulos/formato"
import type { ReporteTabla } from "./tipos"

/**
 * Reporte del historial de suspensiones y reconexiones de la junta. La API entrega solo el código de la conexión (no el
 * abonado) y filtra por «abiertas»; la búsqueda, el rango de fechas y el orden se aplican aquí sobre lo ya cargado.
 */
export type VistaSuspensiones = "todas" | "abiertas"
export const VISTAS_SUSPENSIONES: Record<VistaSuspensiones, string> = { todas: "Todas", abiertas: "Suspendidas ahora" }

type Columna = { id: string; titulo: string; alinear?: "right"; obligatoria?: boolean; defecto: boolean; valor: (fila: Suspension, hoy: string) => string }
type Cifra = { id: string; titulo: string; defecto: boolean; valor: (filas: Suspension[]) => string }

/** Días corridos entre dos fechas civiles (AAAA-MM-DD), contando el día de la suspensión como primero. */
export function diasEntre(desde: string, hasta: string): number {
  const ms = (iso: string) => { const [a, m, d] = iso.split("-").map(Number); return Date.UTC(a!, m! - 1, d!) }
  return Math.max(0, Math.round((ms(hasta) - ms(desde)) / 86_400_000)) + 1
}

export const COLUMNAS_SUSPENSIONES: Columna[] = [
  { id: "conexion", titulo: "Conexión", obligatoria: true, defecto: true, valor: (s) => s.conexionCodigo },
  { id: "suspendida", titulo: "Suspendida el", defecto: true, valor: (s) => fechaCorta(s.fechaSuspension) },
  { id: "motivo", titulo: "Motivo", defecto: true, valor: (s) => s.motivo || "—" },
  { id: "meses", titulo: "Meses adeudados", alinear: "right", defecto: true, valor: (s) => (s.mesesAdeudados === null ? "—" : String(s.mesesAdeudados)) },
  { id: "estado", titulo: "Estado", obligatoria: true, defecto: true, valor: (s) => (s.fechaReconexion ? "Reconectada" : "Suspendida") },
  { id: "reconexion", titulo: "Reconectada el", defecto: true, valor: (s) => (s.fechaReconexion ? fechaCorta(s.fechaReconexion) : "—") },
  { id: "dias", titulo: "Días sin servicio", alinear: "right", defecto: false, valor: (s, hoy) => String(diasEntre(s.fechaSuspension, s.fechaReconexion ?? hoy)) },
  { id: "cargo", titulo: "Cargo de reconexión", defecto: false, valor: (s) => (s.cargoReconexionId === null ? "No" : "Sí") },
]

export const CIFRAS_SUSPENSIONES: Cifra[] = [
  { id: "total", titulo: "Suspensiones", defecto: true, valor: (f) => String(f.length) },
  { id: "ahora", titulo: "Suspendidas ahora", defecto: true, valor: (f) => String(f.filter((s) => !s.fechaReconexion).length) },
  { id: "reconectadas", titulo: "Reconectadas", defecto: true, valor: (f) => String(f.filter((s) => s.fechaReconexion).length) },
  { id: "cargo", titulo: "Con cargo de reconexión", defecto: false, valor: (f) => String(f.filter((s) => s.cargoReconexionId !== null).length) },
]

export const ORDENES_SUSPENSIONES = { reciente: "Más recientes primero", antigua: "Más antiguas primero", meses: "Más meses primero", codigo: "Código de la conexión" } as const

export type ConfigSuspensiones = {
  vista: VistaSuspensiones
  busqueda: string
  /** Rango de la fecha de suspensión (AAAA-MM-DD); vacío = sin límite. */
  desde: string
  hasta: string
  columnas: string[]
  cifras: string[]
  orden: keyof typeof ORDENES_SUSPENSIONES
  encabezadoJunta: boolean
  mostrarFiltros: boolean
  orientacion: "vertical" | "horizontal"
}

const idsPorDefecto = (defs: { id: string; defecto: boolean }[]) => defs.filter((d) => d.defecto).map((d) => d.id)

export const configInicialSuspensiones = (parcial: Partial<ConfigSuspensiones> = {}): ConfigSuspensiones => ({
  vista: "todas", busqueda: "", desde: "", hasta: "",
  columnas: idsPorDefecto(COLUMNAS_SUSPENSIONES), cifras: idsPorDefecto(CIFRAS_SUSPENSIONES), orden: "reciente",
  encabezadoJunta: true, mostrarFiltros: true, orientacion: "vertical",
  ...parcial,
})

const comparar = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true })

/** Búsqueda, rango de fechas y orden, que el servidor no aplica. */
export function filtrarSuspensiones(filas: Suspension[], cfg: ConfigSuspensiones): Suspension[] {
  const q = cfg.busqueda.trim().toLowerCase()
  const filtradas = filas.filter((s) =>
    (!q || s.conexionCodigo.toLowerCase().includes(q) || s.motivo.toLowerCase().includes(q)) &&
    (!cfg.desde || s.fechaSuspension >= cfg.desde) && (!cfg.hasta || s.fechaSuspension <= cfg.hasta))
  const orden = {
    reciente: (a: Suspension, b: Suspension) => b.fechaSuspension.localeCompare(a.fechaSuspension) || b.suspensionId - a.suspensionId,
    antigua: (a: Suspension, b: Suspension) => a.fechaSuspension.localeCompare(b.fechaSuspension) || a.suspensionId - b.suspensionId,
    meses: (a: Suspension, b: Suspension) => (b.mesesAdeudados ?? -1) - (a.mesesAdeudados ?? -1) || comparar(a.conexionCodigo, b.conexionCodigo),
    codigo: (a: Suspension, b: Suspension) => comparar(a.conexionCodigo, b.conexionCodigo) || b.fechaSuspension.localeCompare(a.fechaSuspension),
  }[cfg.orden]
  return [...filtradas].sort(orden)
}

export function armarReporteSuspensiones(cfg: ConfigSuspensiones, cargadas: Suspension[], hoy: string = hoyLocal()): ReporteTabla {
  const filas = filtrarSuspensiones(cargadas, cfg)
  const columnas = COLUMNAS_SUSPENSIONES.filter((c) => c.obligatoria || cfg.columnas.includes(c.id))
  const filtros: string[] = []
  if (cfg.mostrarFiltros) {
    filtros.push(`Vista: ${VISTAS_SUSPENSIONES[cfg.vista]}`)
    if (cfg.busqueda.trim()) filtros.push(`Búsqueda: «${cfg.busqueda.trim()}»`)
    if (cfg.desde || cfg.hasta) filtros.push(`Suspendidas ${cfg.desde ? `desde el ${fechaCorta(cfg.desde)}` : ""}${cfg.desde && cfg.hasta ? " " : ""}${cfg.hasta ? `hasta el ${fechaCorta(cfg.hasta)}` : ""}`)
    filtros.push(`Orden: ${ORDENES_SUSPENSIONES[cfg.orden]}`)
  }
  return {
    titulo: "Suspensiones", filtros,
    columnas: columnas.map((c) => ({ titulo: c.titulo, alinear: c.alinear ?? "left" })),
    grupos: [{ titulo: null, filas: filas.map((s) => columnas.map((c) => c.valor(s, hoy))) }],
    cifras: CIFRAS_SUSPENSIONES.filter((c) => cfg.cifras.includes(c.id)).map((c) => ({ titulo: c.titulo, valor: c.valor(filas) })),
  }
}
