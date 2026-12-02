import { format } from "date-fns"
import type { z } from "zod"

import { aRelojHonduras } from "@/lib/hora-honduras"
import { enmascararDni, enmascararTelefono } from "@/lib/abonados"
import { ETIQUETA_ESTADO_CONEXION } from "@/lib/modulos/etiquetas"
import type { Moroso } from "@/lib/modulos/contratos"
import type { abonadosListaSchema } from "@/lib/modulos/contratos-operacion"
import { aCentavos, centavosATexto, lempiras, sumarDinero } from "@/lib/modulos/dinero"
import { fechaCorta, periodoCorto } from "@/lib/modulos/formato"
import type { ReporteTabla } from "./tipos"

/** Reporte del módulo Abonados: el mismo modal cubre el padrón y la mora, como las pestañas de la pantalla. */
export type Contenido = "todos" | "mora" | "suspender"
export type ItemPadron = z.infer<typeof abonadosListaSchema>["items"][number]

export const CONTENIDOS: Record<Contenido, string> = { todos: "Todos los abonados", mora: "En mora", suspender: "A suspender" }
const TITULOS: Record<Contenido, string> = { todos: "Padrón de abonados", mora: "Abonados en mora", suspender: "Abonados a suspender" }

/**
 * Día civil de Honduras de un instante que PostgreSQL entrega como texto («2026-11-23 03:38:11.123456+00», en UTC).
 * Un abonado registrado a las 9:38 p. m. del 22 de noviembre en Honduras figura el 23 en UTC; el reporte debe decir 22.
 * Un valor que ya es una fecha («AAAA-MM-DD») se devuelve igual.
 */
export function diaHonduras(texto: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto
  const iso = texto.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1").replace(/([+-]\d{2})$/, "$1:00")
  const instante = new Date(iso)
  return Number.isNaN(instante.getTime()) ? texto.slice(0, 10) : format(aRelojHonduras(instante), "yyyy-MM-dd")
}

type Opciones = { telefonoCompleto: boolean }
type Columna<F> = { id: string; titulo: string; alinear?: "right"; obligatoria?: boolean; defecto: boolean; valor: (fila: F, opciones: Opciones) => string }
type Cifra<F> = { id: string; titulo: string; defecto: boolean; valor: (filas: F[]) => string }

// Completo y sin el «+» inicial: un valor que empieza con «+» se lee como fórmula en Excel y la protección le antepone una comilla visible.
const telefono = (valor: string | null, completo: boolean) => (valor ? (completo ? valor.replace(/^\+/, "") : enmascararTelefono(valor)) : "—")

export const COLUMNAS_PADRON: Columna<ItemPadron>[] = [
  { id: "nombre", titulo: "Abonado", obligatoria: true, defecto: true, valor: (f) => f.nombreCompleto },
  { id: "dni", titulo: "DNI", defecto: true, valor: (f) => enmascararDni(f.dni) },
  { id: "telefono", titulo: "Teléfono", defecto: true, valor: (f, o) => telefono(f.telefono, o.telefonoCompleto) },
  { id: "correo", titulo: "Correo", defecto: false, valor: (f) => f.correo ?? "—" },
  { id: "estado", titulo: "Estado", defecto: true, valor: (f) => (f.estado === "activo" ? "Activo" : "Inactivo") },
  { id: "terceraEdad", titulo: "Tercera edad", defecto: false, valor: (f) => (f.terceraEdad ? "Sí" : "No") },
  { id: "conexiones", titulo: "Conexiones", alinear: "right", defecto: true, valor: (f) => String(f.conexiones) },
  { id: "registro", titulo: "Registro", defecto: true, valor: (f) => fechaCorta(diaHonduras(f.fechaRegistro)) },
  { id: "nacimiento", titulo: "Nacimiento", defecto: false, valor: (f) => (f.fechaNacimiento ? fechaCorta(f.fechaNacimiento) : "—") },
]

export const COLUMNAS_MORA: Columna<Moroso>[] = [
  { id: "nombre", titulo: "Abonado", obligatoria: true, defecto: true, valor: (f) => f.nombreCompleto },
  { id: "dni", titulo: "DNI", defecto: true, valor: (f) => enmascararDni(f.dni) },
  { id: "conexion", titulo: "Conexión", obligatoria: true, defecto: true, valor: (f) => f.codigo },
  { id: "sector", titulo: "Sector", defecto: true, valor: (f) => f.sector },
  { id: "calle", titulo: "Calle", defecto: false, valor: (f) => f.calle ?? "—" },
  { id: "bloque", titulo: "Bloque", defecto: false, valor: (f) => f.bloque ?? "—" },
  { id: "casa", titulo: "Casa", defecto: false, valor: (f) => f.numeroCasa ?? "—" },
  { id: "estadoConexion", titulo: "Conexión (estado)", defecto: true, valor: (f) => ETIQUETA_ESTADO_CONEXION[f.estadoConexion] },
  { id: "meses", titulo: "Meses", alinear: "right", defecto: true, valor: (f) => String(f.mesesAdeudados) },
  { id: "desde", titulo: "Desde", defecto: false, valor: (f) => (f.desdePeriodo ? periodoCorto(f.desdePeriodo) : "—") },
  { id: "hasta", titulo: "Hasta", defecto: false, valor: (f) => (f.hastaPeriodo ? periodoCorto(f.hastaPeriodo) : "—") },
  { id: "mensualidades", titulo: "Mensualidades", alinear: "right", defecto: false, valor: (f) => lempiras(f.deudaMensualidades) },
  { id: "otros", titulo: "Otros cargos", alinear: "right", defecto: false, valor: (f) => lempiras(f.deudaOtros) },
  { id: "total", titulo: "Deuda total", alinear: "right", obligatoria: true, defecto: true, valor: (f) => lempiras(f.deudaTotal) },
  { id: "suspender", titulo: "A suspender", defecto: true, valor: (f) => (f.candidataSuspension ? "Sí" : "No") },
]

const total = (filas: Moroso[]) => lempiras(centavosATexto(sumarDinero(filas.map((f) => f.deudaTotal))))

export const CIFRAS_PADRON: Cifra<ItemPadron>[] = [
  { id: "total", titulo: "Abonados", defecto: true, valor: (f) => String(f.length) },
  { id: "activos", titulo: "Activos", defecto: true, valor: (f) => String(f.filter((x) => x.estado === "activo").length) },
  { id: "inactivos", titulo: "Inactivos", defecto: false, valor: (f) => String(f.filter((x) => x.estado !== "activo").length) },
  { id: "terceraEdad", titulo: "Tercera edad", defecto: true, valor: (f) => String(f.filter((x) => x.terceraEdad).length) },
]

export const CIFRAS_MORA: Cifra<Moroso>[] = [
  { id: "conexiones", titulo: "Conexiones en mora", defecto: true, valor: (f) => String(f.length) },
  { id: "abonados", titulo: "Abonados", defecto: true, valor: (f) => String(new Set(f.map((x) => x.abonadoId)).size) },
  { id: "deuda", titulo: "Deuda total", defecto: true, valor: total },
  { id: "suspender", titulo: "A suspender", defecto: true, valor: (f) => String(f.filter((x) => x.candidataSuspension).length) },
]

export const ORDENES_PADRON = { nombre: "Nombre", registro: "Más recientes primero", conexiones: "Más conexiones primero" } as const
export const ORDENES_MORA = { deuda: "Mayor deuda primero", meses: "Más meses primero", nombre: "Nombre", sector: "Sector" } as const

export type ConfigAbonados = {
  contenido: Contenido
  busqueda: string
  estado: "todos" | "activo" | "inactivo"
  sectorId: string
  terceraEdad: "todos" | "si" | "no"
  /** Rango de fecha de registro (AAAA-MM-DD) del padrón; vacío = sin límite. */
  desde: string
  hasta: string
  columnas: { padron: string[]; mora: string[] }
  cifras: { padron: string[]; mora: string[] }
  telefonoCompleto: boolean
  ordenPadron: keyof typeof ORDENES_PADRON
  ordenMora: keyof typeof ORDENES_MORA
  agruparPorSector: boolean
  encabezadoJunta: boolean
  mostrarFiltros: boolean
  orientacion: "vertical" | "horizontal"
}

const idsPorDefecto = (defs: { id: string; defecto: boolean }[]) => defs.filter((d) => d.defecto).map((d) => d.id)

export const configInicial = (parcial: Partial<ConfigAbonados> = {}): ConfigAbonados => ({
  contenido: "todos", busqueda: "", estado: "todos", sectorId: "todos", terceraEdad: "todos", desde: "", hasta: "",
  columnas: { padron: idsPorDefecto(COLUMNAS_PADRON), mora: idsPorDefecto(COLUMNAS_MORA) },
  cifras: { padron: idsPorDefecto(CIFRAS_PADRON), mora: idsPorDefecto(CIFRAS_MORA) },
  telefonoCompleto: false, ordenPadron: "nombre", ordenMora: "deuda", agruparPorSector: false,
  encabezadoJunta: true, mostrarFiltros: true, orientacion: "vertical",
  ...parcial,
})

const porNombre = (a: { nombreCompleto: string }, b: { nombreCompleto: string }) => a.nombreCompleto.localeCompare(b.nombreCompleto, "es")

/** Filtros que el servidor no aplica (tercera edad y fecha de registro) y orden del padrón. */
export function filtrarPadron(filas: ItemPadron[], cfg: ConfigAbonados): ItemPadron[] {
  const filtradas = filas.filter((f) => {
    if (cfg.terceraEdad === "si" && !f.terceraEdad) return false
    if (cfg.terceraEdad === "no" && f.terceraEdad) return false
    const dia = diaHonduras(f.fechaRegistro)
    return (!cfg.desde || dia >= cfg.desde) && (!cfg.hasta || dia <= cfg.hasta)
  })
  const orden = {
    nombre: porNombre,
    registro: (a: ItemPadron, b: ItemPadron) => b.fechaRegistro.localeCompare(a.fechaRegistro) || porNombre(a, b),
    conexiones: (a: ItemPadron, b: ItemPadron) => b.conexiones - a.conexiones || porNombre(a, b),
  }[cfg.ordenPadron]
  return [...filtradas].sort(orden)
}

export function ordenarMora(filas: Moroso[], cfg: ConfigAbonados): Moroso[] {
  const orden = {
    deuda: (a: Moroso, b: Moroso) => (aCentavos(b.deudaTotal) > aCentavos(a.deudaTotal) ? 1 : aCentavos(b.deudaTotal) < aCentavos(a.deudaTotal) ? -1 : porNombre(a, b)),
    meses: (a: Moroso, b: Moroso) => b.mesesAdeudados - a.mesesAdeudados || porNombre(a, b),
    nombre: porNombre,
    sector: (a: Moroso, b: Moroso) => a.sector.localeCompare(b.sector, "es") || porNombre(a, b),
  }[cfg.ordenMora]
  return [...filas].sort(orden)
}

function textoFiltros(cfg: ConfigAbonados, sector: string | null): string[] {
  const lineas = [`Contenido: ${CONTENIDOS[cfg.contenido]}`]
  if (cfg.busqueda.trim()) lineas.push(`Búsqueda: «${cfg.busqueda.trim()}»`)
  if (cfg.contenido === "todos") {
    if (cfg.estado !== "todos") lineas.push(`Estado: ${cfg.estado === "activo" ? "activos" : "inactivos"}`)
    if (cfg.terceraEdad !== "todos") lineas.push(`Tercera edad: ${cfg.terceraEdad === "si" ? "sí" : "no"}`)
    if (cfg.desde || cfg.hasta) lineas.push(`Registrados ${cfg.desde ? `desde el ${fechaCorta(cfg.desde)}` : ""}${cfg.desde && cfg.hasta ? " " : ""}${cfg.hasta ? `hasta el ${fechaCorta(cfg.hasta)}` : ""}`)
  } else if (sector) lineas.push(`Sector: ${sector}`)
  return lineas
}

/**
 * Arma el reporte a partir de los datos ya cargados. `padron` o `mora` es null cuando no corresponde al contenido elegido.
 * Las columnas y cifras salen siempre en el orden de su definición, sin importar el orden en que se marcaron.
 */
export function armarReporteAbonados(cfg: ConfigAbonados, padron: ItemPadron[] | null, mora: Moroso[] | null, nombreSector: string | null): ReporteTabla {
  const opciones: Opciones = { telefonoCompleto: cfg.telefonoCompleto }
  const filtros = cfg.mostrarFiltros ? textoFiltros(cfg, nombreSector) : []
  if (cfg.contenido === "todos") {
    const filas = filtrarPadron(padron ?? [], cfg)
    const columnas = COLUMNAS_PADRON.filter((c) => c.obligatoria || cfg.columnas.padron.includes(c.id))
    return {
      titulo: TITULOS.todos, filtros,
      columnas: columnas.map((c) => ({ titulo: c.titulo, alinear: c.alinear ?? "left" })),
      grupos: [{ titulo: null, filas: filas.map((f) => columnas.map((c) => c.valor(f, opciones))) }],
      cifras: CIFRAS_PADRON.filter((c) => cfg.cifras.padron.includes(c.id)).map((c) => ({ titulo: c.titulo, valor: c.valor(filas) })),
    }
  }
  const filas = ordenarMora(mora ?? [], cfg)
  // Agrupado por sector, el grupo aporta la columna «Sector» (en la hoja y en el CSV): no se repite como columna.
  const columnas = COLUMNAS_MORA.filter((c) => (c.obligatoria || cfg.columnas.mora.includes(c.id)) && !(cfg.agruparPorSector && c.id === "sector"))
  const aTexto = (f: Moroso) => columnas.map((c) => c.valor(f, opciones))
  const porSector = new Map<string, Moroso[]>()
  for (const f of filas) porSector.set(f.sector, [...(porSector.get(f.sector) ?? []), f])
  const grupos = cfg.agruparPorSector
    ? [...porSector].sort(([a], [b]) => a.localeCompare(b, "es")).map(([sector, items]) => ({ titulo: sector, filas: items.map(aTexto) }))
    : [{ titulo: null, filas: filas.map(aTexto) }]
  return {
    titulo: TITULOS[cfg.contenido], filtros, grupos, etiquetaGrupo: cfg.agruparPorSector ? "Sector" : undefined,
    // Cada fila es una conexión: un abonado con dos conexiones en mora aparece dos veces (la cifra «Abonados» cuenta personas distintas).
    nota: "Una fila por conexión: un abonado con más de una conexión en mora aparece más de una vez.",
    columnas: columnas.map((c) => ({ titulo: c.titulo, alinear: c.alinear ?? "left" })),
    cifras: CIFRAS_MORA.filter((c) => cfg.cifras.mora.includes(c.id)).map((c) => ({ titulo: c.titulo, valor: c.valor(filas) })),
  }
}
