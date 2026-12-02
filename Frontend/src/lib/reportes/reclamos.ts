import { categoriasReclamo, estadosReclamo, tiposReclamo, type ReclamoApi } from "@/lib/modulos/contratos-reclamos"
import { fechaCorta, fechaHora } from "@/lib/modulos/formato"
import type { ReporteTabla } from "./tipos"

export type OrdenReclamos = "defecto" | "fecha-asc" | "categoria" | "tipo" | "estado"

export const COLUMNAS_RECLAMOS = [
  { id: "numero", titulo: "N.º", obligatoria: true, defecto: true },
  { id: "fecha", titulo: "Fecha", obligatoria: true, defecto: true },
  { id: "categoria", titulo: "Categoría", defecto: true },
  { id: "tipo", titulo: "Tipo", defecto: true },
  { id: "conexion", titulo: "Conexión / abonado", defecto: true },
  { id: "descripcion", titulo: "Descripción", defecto: true },
  { id: "estado", titulo: "Estado", obligatoria: true, defecto: true },
  { id: "respuesta", titulo: "Respuesta", defecto: false },
  { id: "foto", titulo: "Foto", defecto: false },
] as const

export const CIFRAS_RECLAMOS = [
  { id: "total", titulo: "Reclamos", defecto: true },
  { id: "abiertos", titulo: "Abiertos", defecto: true },
  { id: "enProceso", titulo: "En proceso", defecto: true },
  { id: "resueltos", titulo: "Resueltos", defecto: true },
  { id: "rechazados", titulo: "Rechazados", defecto: false },
] as const

export const ORDENES_RECLAMOS: Record<OrdenReclamos, string> = {
  defecto: "Orden del servidor",
  "fecha-asc": "Más antiguos primero",
  categoria: "Categoría",
  tipo: "Tipo",
  estado: "Estado",
}

export type ConfigReclamos = {
  busqueda: string
  estado: "todos" | ReclamoApi["estado"]
  categoria: string
  tipo: string
  desde: string
  hasta: string
  columnas: string[]
  cifras: string[]
  orden: OrdenReclamos
  mostrarFiltros: boolean
  encabezadoJunta: boolean
  orientacion: "vertical" | "horizontal"
}

export const configInicialReclamos = (parcial: Partial<ConfigReclamos> = {}): ConfigReclamos => ({
  busqueda: "",
  estado: "todos",
  categoria: "todos",
  tipo: "todos",
  desde: "",
  hasta: "",
  columnas: COLUMNAS_RECLAMOS.filter((columna) => columna.defecto).map((columna) => columna.id),
  cifras: CIFRAS_RECLAMOS.filter((cifra) => cifra.defecto).map((cifra) => cifra.id),
  orden: "defecto",
  mostrarFiltros: true,
  encabezadoJunta: true,
  orientacion: "vertical",
  ...parcial,
})

const comparar = (a: string, b: string) => a.localeCompare(b, "es")
const fechaComparada = (a: ReclamoApi, b: ReclamoApi) => Date.parse(a.fecha) - Date.parse(b.fecha)

export function armarReporteReclamos(cfg: ConfigReclamos, reclamos: ReclamoApi[]): ReporteTabla {
  const ordenados = [...reclamos]
  if (cfg.orden === "fecha-asc") ordenados.sort((a, b) => fechaComparada(a, b) || a.reclamoId - b.reclamoId)
  else if (cfg.orden === "categoria") ordenados.sort((a, b) => comparar(categoriasReclamo[a.categoria], categoriasReclamo[b.categoria]) || fechaComparada(b, a))
  else if (cfg.orden === "tipo") ordenados.sort((a, b) => comparar(tiposReclamo[a.tipo], tiposReclamo[b.tipo]) || fechaComparada(b, a))
  else if (cfg.orden === "estado") ordenados.sort((a, b) => comparar(estadosReclamo[a.estado], estadosReclamo[b.estado]) || fechaComparada(b, a))

  const columnas = COLUMNAS_RECLAMOS.filter((columna) =>
    ("obligatoria" in columna && columna.obligatoria) || cfg.columnas.includes(columna.id),
  )
  const valores: Record<(typeof COLUMNAS_RECLAMOS)[number]["id"], (reclamo: ReclamoApi) => string> = {
    numero: (reclamo) => String(reclamo.reclamoId),
    fecha: (reclamo) => fechaHora(reclamo.fecha),
    categoria: (reclamo) => categoriasReclamo[reclamo.categoria],
    tipo: (reclamo) => tiposReclamo[reclamo.tipo],
    conexion: (reclamo) => reclamo.conexionCodigo
      ? `${reclamo.conexionCodigo}${reclamo.abonadoNombre ? ` · ${reclamo.abonadoNombre}` : ""}`
      : "Sin conexión",
    descripcion: (reclamo) => reclamo.descripcion,
    estado: (reclamo) => estadosReclamo[reclamo.estado],
    respuesta: (reclamo) => reclamo.respuesta ?? "—",
    foto: (reclamo) => reclamo.tieneFoto ? "Sí" : "No",
  }

  const filtros: string[] = []
  if (cfg.mostrarFiltros) {
    if (cfg.busqueda.trim()) filtros.push(`Búsqueda: «${cfg.busqueda.trim()}»`)
    if (cfg.estado !== "todos") filtros.push(`Estado: ${estadosReclamo[cfg.estado].toLocaleLowerCase("es")}`)
    if (cfg.categoria !== "todos") filtros.push(`Categoría: ${categoriasReclamo[cfg.categoria as keyof typeof categoriasReclamo]}`)
    if (cfg.tipo !== "todos") filtros.push(`Tipo: ${tiposReclamo[cfg.tipo as keyof typeof tiposReclamo]}`)
    if (cfg.desde || cfg.hasta) {
      filtros.push(`Fechas: ${cfg.desde ? `desde ${fechaCorta(cfg.desde)}` : "sin inicio"} · ${cfg.hasta ? `hasta ${fechaCorta(cfg.hasta)}` : "sin límite"}`)
    }
    if (cfg.orden !== "defecto") filtros.push(`Orden: ${ORDENES_RECLAMOS[cfg.orden]}`)
  }

  const cifras: Record<(typeof CIFRAS_RECLAMOS)[number]["id"], string> = {
    total: String(ordenados.length),
    abiertos: String(ordenados.filter((reclamo) => reclamo.estado === "abierto").length),
    enProceso: String(ordenados.filter((reclamo) => reclamo.estado === "en_proceso").length),
    resueltos: String(ordenados.filter((reclamo) => reclamo.estado === "resuelto").length),
    rechazados: String(ordenados.filter((reclamo) => reclamo.estado === "rechazado").length),
  }

  return {
    titulo: "Reclamos de la junta",
    filtros,
    columnas: columnas.map((columna) => ({ titulo: columna.titulo, alinear: "left" as const })),
    grupos: [{ titulo: null, filas: ordenados.map((reclamo) => columnas.map((columna) => valores[columna.id](reclamo))) }],
    cifras: CIFRAS_RECLAMOS.filter((cifra) => cfg.cifras.includes(cifra.id)).map((cifra) => ({ titulo: cifra.titulo, valor: cifras[cifra.id] })),
  }
}
