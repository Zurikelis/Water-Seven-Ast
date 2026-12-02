import { fechaCorta, moneda, SIN_SECTOR, type Calle, type Sector, type Tarifa, type TipoTarifa } from "@/lib/catalogos"
import { hoyLocal, vigenteEn } from "@/lib/operaciones-api"
import type { ReporteTabla } from "./tipos"

/**
 * Reportes de los catálogos de la junta: Sectores, Calles, Tipos de tarifa y Tarifas. Los datos ya están completos en el
 * navegador (`CatalogosProvider`), así que el reporte se arma sin consultar más páginas. No hay datos personales.
 * Una tarifa se muestra tal como la entrega la API: el monto solo se formatea, nunca se suma ni se calcula.
 */
export type TipoCatalogo = "sectores" | "calles" | "tipos" | "tarifas"

export const TEXTOS_CATALOGO: Record<TipoCatalogo, { titulo: string; plural: string; archivo: string; buscar: string }> = {
  sectores: { titulo: "Sectores", plural: "sectores", archivo: "sectores", buscar: "Nombre del sector…" },
  calles: { titulo: "Calles", plural: "calles", archivo: "calles", buscar: "Nombre de la calle…" },
  tipos: { titulo: "Tipos de tarifa", plural: "tipos de tarifa", archivo: "tipos-de-tarifa", buscar: "Nombre o descripción del tipo…" },
  tarifas: { titulo: "Tarifas", plural: "tarifas", archivo: "tarifas", buscar: "Tipo de tarifa…" },
}

type Definicion = { id: string; titulo: string; obligatoria?: boolean; defecto: boolean }

export const COLUMNAS_CATALOGO: Record<TipoCatalogo, readonly Definicion[]> = {
  sectores: [
    { id: "nombre", titulo: "Sector", obligatoria: true, defecto: true },
    { id: "calles", titulo: "Calles", defecto: true },
    { id: "estado", titulo: "Estado", obligatoria: true, defecto: true },
  ],
  calles: [
    { id: "nombre", titulo: "Calle", obligatoria: true, defecto: true },
    { id: "sector", titulo: "Sector", defecto: true },
    { id: "estado", titulo: "Estado", obligatoria: true, defecto: true },
  ],
  tipos: [
    { id: "nombre", titulo: "Tipo de tarifa", obligatoria: true, defecto: true },
    { id: "descripcion", titulo: "Descripción", defecto: true },
    { id: "terceraEdad", titulo: "Tercera edad", defecto: false },
    { id: "cisterna", titulo: "Cisterna", defecto: false },
    { id: "tarifa", titulo: "Tarifa vigente", defecto: true },
    { id: "estado", titulo: "Estado", obligatoria: true, defecto: true },
  ],
  tarifas: [
    { id: "tipo", titulo: "Tipo de tarifa", obligatoria: true, defecto: true },
    { id: "monto", titulo: "Monto mensual", obligatoria: true, defecto: true },
    { id: "desde", titulo: "Vigente desde", defecto: true },
    { id: "hasta", titulo: "Vigente hasta", defecto: true },
    { id: "estado", titulo: "Estado", obligatoria: true, defecto: true },
    { id: "motivo", titulo: "Motivo de cancelación", defecto: false },
  ],
}

export const CIFRAS_CATALOGO: Record<TipoCatalogo, readonly Definicion[]> = {
  sectores: [
    { id: "total", titulo: "Sectores", defecto: true },
    { id: "activos", titulo: "Activos", defecto: true },
    { id: "inactivos", titulo: "Inactivos", defecto: true },
    { id: "calles", titulo: "Calles en total", defecto: false },
  ],
  calles: [
    { id: "total", titulo: "Calles", defecto: true },
    { id: "activas", titulo: "Activas", defecto: true },
    { id: "inactivas", titulo: "Inactivas", defecto: true },
    { id: "sinSector", titulo: "Sin sector", defecto: false },
  ],
  tipos: [
    { id: "total", titulo: "Tipos", defecto: true },
    { id: "activos", titulo: "Activos", defecto: true },
    { id: "inactivos", titulo: "Inactivos", defecto: true },
    { id: "conTarifa", titulo: "Con tarifa vigente", defecto: false },
    { id: "sinTarifa", titulo: "Sin tarifa vigente", defecto: false },
  ],
  tarifas: [
    { id: "total", titulo: "Tarifas", defecto: true },
    { id: "vigentes", titulo: "Vigentes", defecto: true },
    { id: "historicas", titulo: "Históricas", defecto: true },
    { id: "futuras", titulo: "Futuras", defecto: false },
    { id: "canceladas", titulo: "Canceladas", defecto: false },
  ],
}

export const ORDENES_CATALOGO: Record<TipoCatalogo, Record<string, string>> = {
  sectores: { "nombre-asc": "Nombre A–Z", "nombre-desc": "Nombre Z–A", "calles-desc": "Más calles primero" },
  calles: { "nombre-asc": "Nombre A–Z", "nombre-desc": "Nombre Z–A", "sector-asc": "Sector y nombre" },
  tipos: { "nombre-asc": "Nombre A–Z", "nombre-desc": "Nombre Z–A", "activos-primero": "Activos primero" },
  tarifas: { "reciente": "Más reciente primero", "antigua": "Más antigua primero", "monto-desc": "Monto de mayor a menor", "tipo-asc": "Tipo A–Z" },
}

export type EstadoTarifaReporte = "vigente" | "futura" | "historica" | "cancelada"
export const ETIQUETA_ESTADO_TARIFA: Record<EstadoTarifaReporte, string> = { vigente: "Vigente", futura: "Futura", historica: "Histórica", cancelada: "Cancelada" }

/** Estado de una tarifa a una fecha civil (la cancelada manda sobre todo lo demás). */
export function estadoDeTarifa(tarifa: Tarifa, hoy: string): EstadoTarifaReporte {
  if (tarifa.estado === "cancelada") return "cancelada"
  if (vigenteEn(tarifa.desde, tarifa.hasta, hoy)) return "vigente"
  return tarifa.desde > hoy ? "futura" : "historica"
}

export type ConfigCatalogo = {
  busqueda: string
  /** Sectores, calles y tipos: todos | activos | inactivos. */
  estado: "todos" | "activos" | "inactivos"
  /** Calles: «todos», «sin-sector» o el id del sector. */
  sectorId: string
  /** Tarifas: «todos» o el id del tipo. */
  tipoId: string
  /** Tarifas: todas | vigente | futura | historica | cancelada. */
  vigencia: "todas" | EstadoTarifaReporte
  columnas: Record<TipoCatalogo, string[]>
  cifras: Record<TipoCatalogo, string[]>
  orden: Record<TipoCatalogo, string>
  /** Calles: agrupar por sector. Tarifas: agrupar por tipo de tarifa. */
  agrupar: Record<"calles" | "tarifas", boolean>
  mostrarFiltros: boolean
  encabezadoJunta: boolean
  orientacion: "vertical" | "horizontal"
}

const idsPorDefecto = (lista: readonly Definicion[]) => lista.filter((d) => d.defecto).map((d) => d.id)
const porTipo = <T,>(f: (t: TipoCatalogo) => T): Record<TipoCatalogo, T> => ({ sectores: f("sectores"), calles: f("calles"), tipos: f("tipos"), tarifas: f("tarifas") })

export const configInicialCatalogo = (parcial: Partial<ConfigCatalogo> = {}): ConfigCatalogo => ({
  busqueda: "",
  estado: "todos",
  sectorId: "todos",
  tipoId: "todos",
  vigencia: "todas",
  columnas: porTipo((t) => idsPorDefecto(COLUMNAS_CATALOGO[t])),
  cifras: porTipo((t) => idsPorDefecto(CIFRAS_CATALOGO[t])),
  orden: { sectores: "nombre-asc", calles: "nombre-asc", tipos: "nombre-asc", tarifas: "reciente" },
  agrupar: { calles: false, tarifas: true },
  mostrarFiltros: true,
  encabezadoJunta: true,
  orientacion: "vertical",
  ...parcial,
})

export type DatosCatalogos = { sectores: Sector[]; calles: Calle[]; tipos: TipoTarifa[]; tarifas: Tarifa[] }

const comparar = (a: string, b: string) => a.localeCompare(b, "es")
const coincide = (texto: string, busqueda: string) => texto.toLowerCase().includes(busqueda.toLowerCase())
const pasaEstado = (activo: boolean, estado: ConfigCatalogo["estado"]) => estado === "todos" || (estado === "activos") === activo
const columnasElegidas = (tipo: TipoCatalogo, cfg: ConfigCatalogo) => COLUMNAS_CATALOGO[tipo].filter((c) => c.obligatoria || cfg.columnas[tipo].includes(c.id))
const cifrasElegidas = <V extends Record<string, string>>(tipo: TipoCatalogo, cfg: ConfigCatalogo, valores: V) =>
  CIFRAS_CATALOGO[tipo].filter((c) => cfg.cifras[tipo].includes(c.id)).map((c) => ({ titulo: c.titulo, valor: valores[c.id] ?? "—" }))

export function armarReporteCatalogo(tipo: TipoCatalogo, cfg: ConfigCatalogo, datos: DatosCatalogos, juntaNombre: string, hoy: string = hoyLocal()): ReporteTabla {
  const busqueda = cfg.busqueda.trim()
  const nombreSector = (id: string | null) => datos.sectores.find((s) => s.id === id)?.nombre ?? "Sin sector"
  const nombreTipo = (id: string) => datos.tipos.find((t) => t.id === id)?.nombre ?? "—"
  const tarifaVigenteDe = (tipoId: string) => datos.tarifas.find((t) => t.tipoId === tipoId && estadoDeTarifa(t, hoy) === "vigente")
  const filtros: string[] = []
  if (cfg.mostrarFiltros) {
    filtros.push(`Junta: ${juntaNombre}`)
    if (busqueda) filtros.push(`Búsqueda: «${busqueda}»`)
  }
  const sufijoEstado = (activo: boolean) => (activo ? "Activo" : "Inactivo")

  let grupos: ReporteTabla["grupos"]
  let cifras: { titulo: string; valor: string }[]
  let etiquetaGrupo: string | undefined
  const columnas = columnasElegidas(tipo, cfg)

  if (tipo === "sectores") {
    const filas = datos.sectores.filter((s) => (!busqueda || coincide(s.nombre, busqueda)) && pasaEstado(s.activo, cfg.estado))
    const orden = cfg.orden.sectores
    filas.sort((a, b) => (orden === "nombre-desc" ? comparar(b.nombre, a.nombre) : orden === "calles-desc" ? b.calles - a.calles || comparar(a.nombre, b.nombre) : comparar(a.nombre, b.nombre)))
    const valores: Record<string, (s: Sector) => string> = { nombre: (s) => s.nombre, calles: (s) => String(s.calles), estado: (s) => sufijoEstado(s.activo) }
    grupos = [{ titulo: null, filas: filas.map((s) => columnas.map((c) => valores[c.id]!(s))) }]
    cifras = cifrasElegidas(tipo, cfg, {
      total: String(filas.length), activos: String(filas.filter((s) => s.activo).length), inactivos: String(filas.filter((s) => !s.activo).length),
      calles: String(filas.reduce((suma, s) => suma + s.calles, 0)),
    })
    if (cfg.mostrarFiltros && cfg.estado !== "todos") filtros.push(`Estado: ${cfg.estado}`)
  } else if (tipo === "calles") {
    const filas = datos.calles.filter((c) =>
      (!busqueda || coincide(c.nombre, busqueda)) && pasaEstado(c.activa, cfg.estado) &&
      (cfg.sectorId === "todos" || (cfg.sectorId === SIN_SECTOR ? c.sectorId === null : c.sectorId === cfg.sectorId)))
    const orden = cfg.orden.calles
    filas.sort((a, b) => orden === "nombre-desc" ? comparar(b.nombre, a.nombre) : orden === "sector-asc" ? comparar(nombreSector(a.sectorId), nombreSector(b.sectorId)) || comparar(a.nombre, b.nombre) : comparar(a.nombre, b.nombre))
    const valores: Record<string, (c: Calle) => string> = { nombre: (c) => c.nombre, sector: (c) => nombreSector(c.sectorId), estado: (c) => sufijoEstado(c.activa) }
    if (cfg.agrupar.calles) {
      const nombres = [...new Set(filas.map((c) => nombreSector(c.sectorId)))].sort(comparar)
      grupos = nombres.map((n) => ({ titulo: n, filas: filas.filter((c) => nombreSector(c.sectorId) === n).map((c) => columnas.filter((col) => col.id !== "sector").map((col) => valores[col.id]!(c))) }))
      etiquetaGrupo = "Sector"
    } else grupos = [{ titulo: null, filas: filas.map((c) => columnas.map((col) => valores[col.id]!(c))) }]
    cifras = cifrasElegidas(tipo, cfg, {
      total: String(filas.length), activas: String(filas.filter((c) => c.activa).length), inactivas: String(filas.filter((c) => !c.activa).length),
      sinSector: String(filas.filter((c) => c.sectorId === null).length),
    })
    if (cfg.mostrarFiltros) {
      if (cfg.estado !== "todos") filtros.push(`Estado: ${cfg.estado}`)
      if (cfg.sectorId !== "todos") filtros.push(`Sector: ${cfg.sectorId === SIN_SECTOR ? "Sin sector" : nombreSector(cfg.sectorId)}`)
    }
  } else if (tipo === "tipos") {
    const filas = datos.tipos.filter((t) => (!busqueda || coincide(t.nombre, busqueda) || coincide(t.descripcion, busqueda)) && pasaEstado(t.activo, cfg.estado))
    const orden = cfg.orden.tipos
    filas.sort((a, b) => orden === "nombre-desc" ? comparar(b.nombre, a.nombre) : orden === "activos-primero" ? Number(b.activo) - Number(a.activo) || comparar(a.nombre, b.nombre) : comparar(a.nombre, b.nombre))
    const valores: Record<string, (t: TipoTarifa) => string> = {
      nombre: (t) => t.nombre, descripcion: (t) => t.descripcion || "—", terceraEdad: (t) => (t.requiereTerceraEdad ? "Sí" : "No"), cisterna: (t) => (t.requiereCisterna ? "Sí" : "No"),
      tarifa: (t) => { const f = tarifaVigenteDe(t.id); return f ? `${moneda(f.monto)} / mes` : "Sin tarifa vigente" }, estado: (t) => sufijoEstado(t.activo),
    }
    grupos = [{ titulo: null, filas: filas.map((t) => columnas.map((c) => valores[c.id]!(t))) }]
    cifras = cifrasElegidas(tipo, cfg, {
      total: String(filas.length), activos: String(filas.filter((t) => t.activo).length), inactivos: String(filas.filter((t) => !t.activo).length),
      conTarifa: String(filas.filter((t) => tarifaVigenteDe(t.id)).length), sinTarifa: String(filas.filter((t) => !tarifaVigenteDe(t.id)).length),
    })
    if (cfg.mostrarFiltros && cfg.estado !== "todos") filtros.push(`Estado: ${cfg.estado}`)
  } else {
    const filas = datos.tarifas.filter((t) =>
      (!busqueda || coincide(nombreTipo(t.tipoId), busqueda)) && (cfg.tipoId === "todos" || t.tipoId === cfg.tipoId) &&
      (cfg.vigencia === "todas" || estadoDeTarifa(t, hoy) === cfg.vigencia))
    const orden = cfg.orden.tarifas
    filas.sort((a, b) => orden === "antigua" ? a.desde.localeCompare(b.desde) : orden === "monto-desc" ? b.monto - a.monto : orden === "tipo-asc" ? comparar(nombreTipo(a.tipoId), nombreTipo(b.tipoId)) || b.desde.localeCompare(a.desde) : b.desde.localeCompare(a.desde))
    const valores: Record<string, (t: Tarifa) => string> = {
      tipo: (t) => nombreTipo(t.tipoId), monto: (t) => moneda(t.monto), desde: (t) => fechaCorta(t.desde), hasta: (t) => (t.hasta ? fechaCorta(t.hasta) : "Sin fecha final"),
      estado: (t) => ETIQUETA_ESTADO_TARIFA[estadoDeTarifa(t, hoy)], motivo: (t) => t.motivoCancelacion || "—",
    }
    if (cfg.agrupar.tarifas) {
      const nombres = [...new Set(filas.map((t) => nombreTipo(t.tipoId)))].sort(comparar)
      grupos = nombres.map((n) => ({ titulo: n, filas: filas.filter((t) => nombreTipo(t.tipoId) === n).map((t) => columnas.filter((c) => c.id !== "tipo").map((c) => valores[c.id]!(t))) }))
      etiquetaGrupo = "Tipo de tarifa"
    } else grupos = [{ titulo: null, filas: filas.map((t) => columnas.map((c) => valores[c.id]!(t))) }]
    const cuenta = (e: EstadoTarifaReporte) => String(filas.filter((t) => estadoDeTarifa(t, hoy) === e).length)
    cifras = cifrasElegidas(tipo, cfg, { total: String(filas.length), vigentes: cuenta("vigente"), historicas: cuenta("historica"), futuras: cuenta("futura"), canceladas: cuenta("cancelada") })
    if (cfg.mostrarFiltros) {
      if (cfg.tipoId !== "todos") filtros.push(`Tipo de tarifa: ${nombreTipo(cfg.tipoId)}`)
      if (cfg.vigencia !== "todas") filtros.push(`Estado: ${ETIQUETA_ESTADO_TARIFA[cfg.vigencia]}`)
    }
  }
  if (cfg.mostrarFiltros) filtros.push(`Orden: ${ORDENES_CATALOGO[tipo][cfg.orden[tipo]]}`)

  const columnasVisibles = (tipo === "calles" && cfg.agrupar.calles) ? columnas.filter((c) => c.id !== "sector") : (tipo === "tarifas" && cfg.agrupar.tarifas) ? columnas.filter((c) => c.id !== "tipo") : columnas
  return {
    titulo: TEXTOS_CATALOGO[tipo].titulo,
    filtros,
    columnas: columnasVisibles.map((c) => ({ titulo: c.titulo, alinear: (tipo === "sectores" && c.id === "calles") || (tipo === "tarifas" && c.id === "monto") ? "right" as const : "left" as const })),
    grupos,
    etiquetaGrupo,
    cifras,
  }
}
