import { diaHonduras } from "@/lib/reportes/abonados"
import { enmascararDni } from "@/lib/abonados"
import { ETIQUETA_ESTADO_CONEXION } from "@/lib/modulos/etiquetas"
import type { ConexionTarifa, Moroso } from "@/lib/modulos/contratos"
import type { ConexionApi } from "@/lib/modulos/contratos-operacion"
import { aCentavos, centavosATexto, lempiras, sumarDinero } from "@/lib/modulos/dinero"
import { fechaCorta, periodoCorto } from "@/lib/modulos/formato"
import type { ReporteTabla } from "./tipos"

/**
 * Reporte del módulo Conexiones: el mismo modal cubre todas las conexiones y la mora, como las pestañas de la pantalla.
 * «Todas» une la lista de conexiones con la de tarifa por conexión (abonado, tarifa y monto); «En mora» y «A suspender»
 * salen del reporte de morosos, que ya trae la deuda. El dinero solo se muestra o se suma con enteros (centavos).
 */
export type ContenidoConexiones = "todas" | "mora" | "suspender"
export const CONTENIDOS_CONEXIONES: Record<ContenidoConexiones, string> = { todas: "Todas las conexiones", mora: "En mora", suspender: "A suspender" }
const TITULOS: Record<ContenidoConexiones, string> = { todas: "Conexiones", mora: "Conexiones en mora", suspender: "Conexiones a suspender" }

/** Lo que el reporte «Todas» necesita además de la lista: nombres de sector y calle, y la tarifa por conexión (si la cuenta puede verla). */
export type ContextoConexiones = {
  sector: (id: number) => string
  calle: (id: number | null) => string
  tarifas: Map<number, ConexionTarifa> | null
}

type Columna<F, C> = { id: string; titulo: string; alinear?: "right"; obligatoria?: boolean; defecto: boolean; valor: (fila: F, contexto: C) => string }
type Cifra<F> = { id: string; titulo: string; defecto: boolean; valor: (filas: F[]) => string }

const ubicacion = (c: ConexionApi) => [c.bloque ? `Bloque ${c.bloque}` : null, c.numeroCasa ? `Casa ${c.numeroCasa}` : null].filter(Boolean).join(", ") || "—"
const abonadoDe = (c: ConexionApi, x: ContextoConexiones) => x.tarifas?.get(c.conexionId)?.abonado ?? `Abonado #${c.abonadoId}`

export const COLUMNAS_TODAS: Column[] = [
  { id: "codigo", titulo: "Conexión", obligatoria: true, defecto: true, valor: (c) => c.codigo },
  { id: "abonado", titulo: "Abonado", defecto: true, valor: abonadoDe },
  { id: "direccion", titulo: "Dirección", defecto: true, valor: (c) => c.direccion || "—" },
  { id: "sector", titulo: "Sector", defecto: true, valor: (c, x) => x.sector(c.sectorId) },
  { id: "calle", titulo: "Calle", defecto: false, valor: (c, x) => x.calle(c.calleId) },
  { id: "casa", titulo: "Bloque y casa", defecto: false, valor: (c) => ubicacion(c) },
  { id: "tarifa", titulo: "Tarifa", defecto: true, valor: (c, x) => x.tarifas?.get(c.conexionId)?.tarifa ?? "—" },
  { id: "monto", titulo: "Monto mensual", alinear: "right", defecto: false, valor: (c, x) => { const m = x.tarifas?.get(c.conexionId)?.montoVigente; return m ? lempiras(m) : "—" } },
  { id: "estado", titulo: "Estado", obligatoria: true, defecto: true, valor: (c) => ETIQUETA_ESTADO_CONEXION[c.estado] },
  { id: "alta", titulo: "Fecha de alta", defecto: true, valor: (c) => (c.fechaAlta ? fechaCorta(diaHonduras(c.fechaAlta)) : "—") },
  { id: "solicitud", titulo: "Fecha de solicitud", defecto: false, valor: (c) => fechaCorta(diaHonduras(c.fechaSolicitud)) },
  { id: "cisterna", titulo: "Cisterna", defecto: false, valor: (c) => (c.tieneCisterna ? "Sí" : "No") },
]
type Column = Columna<ConexionApi, ContextoConexiones>

export const CIFRAS_TODAS: Cifra<ConexionApi>[] = [
  { id: "total", titulo: "Conexiones", defecto: true, valor: (f) => String(f.length) },
  { id: "activas", titulo: "Activas", defecto: true, valor: (f) => String(f.filter((c) => c.estado === "activa").length) },
  { id: "suspendidas", titulo: "Suspendidas", defecto: true, valor: (f) => String(f.filter((c) => c.estado === "suspendida").length) },
  { id: "solicitadas", titulo: "Solicitadas", defecto: false, valor: (f) => String(f.filter((c) => c.estado === "solicitada").length) },
  { id: "canceladas", titulo: "Canceladas", defecto: false, valor: (f) => String(f.filter((c) => c.estado === "cancelada").length) },
  { id: "cisterna", titulo: "Con cisterna", defecto: false, valor: (f) => String(f.filter((c) => c.tieneCisterna).length) },
]

export const COLUMNAS_MORA_CONEXIONES: Columna<Moroso, null>[] = [
  { id: "conexion", titulo: "Conexión", obligatoria: true, defecto: true, valor: (f) => f.codigo },
  { id: "nombre", titulo: "Abonado", defecto: true, valor: (f) => f.nombreCompleto },
  { id: "dni", titulo: "DNI", defecto: false, valor: (f) => enmascararDni(f.dni) },
  { id: "sector", titulo: "Sector", defecto: true, valor: (f) => f.sector },
  { id: "calle", titulo: "Calle", defecto: false, valor: (f) => f.calle ?? "—" },
  { id: "casa", titulo: "Bloque y casa", defecto: false, valor: (f) => [f.bloque ? `Bloque ${f.bloque}` : null, f.numeroCasa ? `Casa ${f.numeroCasa}` : null].filter(Boolean).join(", ") || "—" },
  { id: "estado", titulo: "Estado", defecto: true, valor: (f) => ETIQUETA_ESTADO_CONEXION[f.estadoConexion] },
  { id: "meses", titulo: "Meses", alinear: "right", defecto: true, valor: (f) => String(f.mesesAdeudados) },
  { id: "desde", titulo: "Debe desde", defecto: false, valor: (f) => (f.desdePeriodo ? periodoCorto(f.desdePeriodo) : "—") },
  { id: "mensualidades", titulo: "Mensualidades", alinear: "right", defecto: false, valor: (f) => lempiras(f.deudaMensualidades) },
  { id: "otros", titulo: "Otros cargos", alinear: "right", defecto: false, valor: (f) => lempiras(f.deudaOtros) },
  { id: "total", titulo: "Deuda total", alinear: "right", obligatoria: true, defecto: true, valor: (f) => lempiras(f.deudaTotal) },
  { id: "suspender", titulo: "A suspender", defecto: true, valor: (f) => (f.candidataSuspension ? "Sí" : "No") },
]

export const CIFRAS_MORA_CONEXIONES: Cifra<Moroso>[] = [
  { id: "conexiones", titulo: "Conexiones en mora", defecto: true, valor: (f) => String(f.length) },
  { id: "deuda", titulo: "Deuda total", defecto: true, valor: (f) => lempiras(centavosATexto(sumarDinero(f.map((x) => x.deudaTotal)))) },
  { id: "suspender", titulo: "A suspender", defecto: true, valor: (f) => String(f.filter((x) => x.candidataSuspension).length) },
  { id: "meses", titulo: "Meses adeudados (suma)", defecto: false, valor: (f) => String(f.reduce((suma, x) => suma + x.mesesAdeudados, 0)) },
]

export const ORDENES_TODAS = { codigo: "Código de la conexión", abonado: "Nombre del abonado", alta: "Altas más recientes primero", estado: "Estado" } as const
export const ORDENES_MORA_CONEXIONES = { deuda: "Mayor deuda primero", meses: "Más meses primero", codigo: "Código de la conexión", sector: "Sector" } as const

export type ConfigConexiones = {
  contenido: ContenidoConexiones
  busqueda: string
  estado: "todos" | ConexionApi["estado"]
  sectorId: string
  columnas: { todas: string[]; mora: string[] }
  cifras: { todas: string[]; mora: string[] }
  ordenTodas: keyof typeof ORDENES_TODAS
  ordenMora: keyof typeof ORDENES_MORA_CONEXIONES
  agruparPorSector: boolean
  encabezadoJunta: boolean
  mostrarFiltros: boolean
  orientacion: "vertical" | "horizontal"
}

const idsPorDefecto = (defs: { id: string; defecto: boolean }[]) => defs.filter((d) => d.defecto).map((d) => d.id)

export const configInicialConexiones = (parcial: Partial<ConfigConexiones> = {}): ConfigConexiones => ({
  contenido: "todas", busqueda: "", estado: "todos", sectorId: "todos",
  columnas: { todas: idsPorDefecto(COLUMNAS_TODAS), mora: idsPorDefecto(COLUMNAS_MORA_CONEXIONES) },
  cifras: { todas: idsPorDefecto(CIFRAS_TODAS), mora: idsPorDefecto(CIFRAS_MORA_CONEXIONES) },
  ordenTodas: "codigo", ordenMora: "deuda", agruparPorSector: false,
  encabezadoJunta: true, mostrarFiltros: true, orientacion: "vertical",
  ...parcial,
})

const comparar = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true })

function ordenarTodas(filas: ConexionApi[], cfg: ConfigConexiones, contexto: ContextoConexiones) {
  const orden = {
    codigo: (a: ConexionApi, b: ConexionApi) => comparar(a.codigo, b.codigo),
    abonado: (a: ConexionApi, b: ConexionApi) => comparar(abonadoDe(a, contexto), abonadoDe(b, contexto)) || comparar(a.codigo, b.codigo),
    alta: (a: ConexionApi, b: ConexionApi) => (b.fechaAlta ?? "").localeCompare(a.fechaAlta ?? "") || comparar(a.codigo, b.codigo),
    estado: (a: ConexionApi, b: ConexionApi) => comparar(a.estado, b.estado) || comparar(a.codigo, b.codigo),
  }[cfg.ordenTodas]
  return [...filas].sort(orden)
}

function ordenarMora(filas: Moroso[], cfg: ConfigConexiones) {
  const orden = {
    deuda: (a: Moroso, b: Moroso) => (aCentavos(b.deudaTotal) > aCentavos(a.deudaTotal) ? 1 : aCentavos(b.deudaTotal) < aCentavos(a.deudaTotal) ? -1 : comparar(a.codigo, b.codigo)),
    meses: (a: Moroso, b: Moroso) => b.mesesAdeudados - a.mesesAdeudados || comparar(a.codigo, b.codigo),
    codigo: (a: Moroso, b: Moroso) => comparar(a.codigo, b.codigo),
    sector: (a: Moroso, b: Moroso) => comparar(a.sector, b.sector) || comparar(a.codigo, b.codigo),
  }[cfg.ordenMora]
  return [...filas].sort(orden)
}

function textoFiltros(cfg: ConfigConexiones, sector: string | null): string[] {
  const lineas = [`Contenido: ${CONTENIDOS_CONEXIONES[cfg.contenido]}`]
  if (cfg.busqueda.trim()) lineas.push(`Búsqueda: «${cfg.busqueda.trim()}»`)
  if (cfg.contenido === "todas" && cfg.estado !== "todos") lineas.push(`Estado: ${ETIQUETA_ESTADO_CONEXION[cfg.estado].toLowerCase()}`)
  if (sector) lineas.push(`Sector: ${sector}`)
  return lineas
}

/**
 * Arma el reporte a partir de los datos ya cargados. `todas` o `mora` es null cuando no corresponde al contenido elegido.
 * Las columnas y cifras salen siempre en el orden de su definición, sin importar el orden en que se marcaron.
 */
export function armarReporteConexiones(cfg: ConfigConexiones, todas: { filas: ConexionApi[]; contexto: ContextoConexiones } | null, mora: Moroso[] | null, nombreSector: string | null): ReporteTabla {
  const filtros = cfg.mostrarFiltros ? textoFiltros(cfg, nombreSector) : []
  if (cfg.contenido === "todas" && todas) {
    const filas = ordenarTodas(todas.filas, cfg, todas.contexto)
    // Agrupado por sector, la columna «Sector» sobra: el grupo ya la dice.
    const columnas = COLUMNAS_TODAS.filter((c) => (c.obligatoria || cfg.columnas.todas.includes(c.id)) && !(cfg.agruparPorSector && c.id === "sector"))
    const aTexto = (f: ConexionApi) => columnas.map((c) => c.valor(f, todas.contexto))
    const porSector = new Map<string, ConexionApi[]>()
    for (const f of filas) porSector.set(todas.contexto.sector(f.sectorId), [...(porSector.get(todas.contexto.sector(f.sectorId)) ?? []), f])
    const grupos = cfg.agruparPorSector
      ? [...porSector].sort(([a], [b]) => comparar(a, b)).map(([sector, items]) => ({ titulo: sector, filas: items.map(aTexto) }))
      : [{ titulo: null, filas: filas.map(aTexto) }]
    return {
      titulo: TITULOS.todas, filtros, grupos, etiquetaGrupo: cfg.agruparPorSector ? "Sector" : undefined,
      columnas: columnas.map((c) => ({ titulo: c.titulo, alinear: c.alinear ?? "left" })),
      cifras: CIFRAS_TODAS.filter((c) => cfg.cifras.todas.includes(c.id)).map((c) => ({ titulo: c.titulo, valor: c.valor(filas) })),
    }
  }
  const filas = ordenarMora(mora ?? [], cfg)
  const columnas = COLUMNAS_MORA_CONEXIONES.filter((c) => (c.obligatoria || cfg.columnas.mora.includes(c.id)) && !(cfg.agruparPorSector && c.id === "sector"))
  const aTexto = (f: Moroso) => columnas.map((c) => c.valor(f, null))
  const porSector = new Map<string, Moroso[]>()
  for (const f of filas) porSector.set(f.sector, [...(porSector.get(f.sector) ?? []), f])
  const grupos = cfg.agruparPorSector
    ? [...porSector].sort(([a], [b]) => comparar(a, b)).map(([sector, items]) => ({ titulo: sector, filas: items.map(aTexto) }))
    : [{ titulo: null, filas: filas.map(aTexto) }]
  return {
    titulo: TITULOS[cfg.contenido], filtros, grupos, etiquetaGrupo: cfg.agruparPorSector ? "Sector" : undefined,
    columnas: columnas.map((c) => ({ titulo: c.titulo, alinear: c.alinear ?? "left" })),
    cifras: CIFRAS_MORA_CONEXIONES.filter((c) => cfg.cifras.mora.includes(c.id)).map((c) => ({ titulo: c.titulo, valor: c.valor(filas) })),
  }
}
