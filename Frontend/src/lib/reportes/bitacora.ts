import { z } from "zod"

import { api } from "@/lib/api"
import { fechaHora12 } from "@/lib/hora-honduras"
import { MAX_FILAS_REPORTE } from "@/hooks/use-carga-completa"
import type { ApiEvento } from "@/lib/operaciones-api"
import {
  ACCIONES_POR_CATEGORIA, CATEGORIAS, MODULOS, categoriaDeAccion, describir, etiquetaAccion,
  type CategoriaAccion,
} from "@/lib/bitacora-presentacion"
import type { ReporteTabla } from "./tipos"

const eventoReporteSchema = z.object({
  id: z.string(),
  juntaId: z.number().nullable(),
  usuarioId: z.number().nullable(),
  accion: z.string(),
  tabla: z.string().nullable(),
  registroId: z.string().nullable(),
  fecha: z.string(),
  ipOrigen: z.string().nullable(),
  modulo: z.string().optional(),
  categoria: z.enum(["sesion", "creacion", "edicion", "anulacion"]).optional(),
  detalle: z.record(z.string(), z.unknown()),
  usuario: z.object({ nombre: z.string(), correo: z.string(), roles: z.array(z.string()) }).nullable().optional(),
  junta: z.object({ nombre: z.string() }).nullable().optional(),
})
const eventosReporteSchema = z.array(eventoReporteSchema)
const resumenReporteSchema = z.object({
  totalEventos: z.number().int().nonnegative(),
  totalActores: z.number().int().nonnegative(),
})
const POR_PAGINA = 100

export type OrdenBitacora = "defecto" | "antiguos" | "persona-asc" | "accion-asc"
export type FiltrosBitacora = {
  persona: string
  modulo: string
  accion: string
  desde: string
  hasta: string
}

export const COLUMNAS_BITACORA = [
  { id: "fecha", titulo: "Fecha y hora", obligatoria: true, defecto: true },
  { id: "persona", titulo: "Persona", obligatoria: true, defecto: true },
  { id: "correo", titulo: "Correo", defecto: false },
  { id: "roles", titulo: "Roles", defecto: true },
  { id: "junta", titulo: "Junta", defecto: false },
  { id: "accion", titulo: "Acción", obligatoria: true, defecto: true },
  { id: "categoria", titulo: "Categoría", defecto: true },
  { id: "modulo", titulo: "Módulo", defecto: true },
  { id: "descripcion", titulo: "Descripción", defecto: true },
  { id: "tabla", titulo: "Tabla", defecto: false },
  { id: "registro", titulo: "ID del registro", defecto: false },
  { id: "ip", titulo: "IP de origen", defecto: false },
] as const

export const CIFRAS_BITACORA = [
  { id: "eventos", titulo: "Eventos incluidos", defecto: true },
  { id: "actores", titulo: "Actores distintos", defecto: true },
  { id: "sesiones", titulo: "Sesiones incluidas", defecto: false },
  { id: "creaciones", titulo: "Creaciones incluidas", defecto: false },
  { id: "ediciones", titulo: "Ediciones incluidas", defecto: false },
  { id: "anulaciones", titulo: "Anulaciones incluidas", defecto: false },
] as const

export const ORDENES_BITACORA: Record<OrdenBitacora, string> = {
  defecto: "Más recientes primero",
  antiguos: "Más antiguos primero",
  "persona-asc": "Persona A–Z",
  "accion-asc": "Acción A–Z",
}

export type ConfigBitacora = FiltrosBitacora & {
  columnas: string[]
  cifras: string[]
  orden: OrdenBitacora
  mostrarFiltros: boolean
  encabezadoJunta: boolean
  orientacion: "vertical" | "horizontal"
}

export const configInicialBitacora = (parcial: Partial<ConfigBitacora> = {}): ConfigBitacora => ({
  persona: "",
  modulo: "todos",
  accion: "todas",
  desde: "",
  hasta: "",
  columnas: COLUMNAS_BITACORA.filter((columna) => columna.defecto).map((columna) => columna.id),
  cifras: CIFRAS_BITACORA.filter((cifra) => cifra.defecto).map((cifra) => cifra.id),
  orden: "defecto",
  mostrarFiltros: true,
  encabezadoJunta: true,
  orientacion: "horizontal",
  ...parcial,
})

export async function cargarEventosBitacoraReporte(
  juntaId: number,
  filtros: FiltrosBitacora,
  signal: AbortSignal,
  onProgreso: (cargadas: number, total: number) => void,
): Promise<{ filas: ApiEvento[]; total: number; totalActores: number; truncado: boolean }> {
  const resumen = resumenReporteSchema.parse(await api(
    `/juntas/${juntaId}/bitacora/resumen?${consultaBitacora(filtros, 1, 0)}`,
    { signal },
  ))
  const filas: ApiEvento[] = []
  const limite = Math.min(resumen.totalEventos, MAX_FILAS_REPORTE)
  let offset = 0
  while (offset < limite) {
    const pagina = eventosReporteSchema.parse(await api(
      `/juntas/${juntaId}/bitacora?${consultaBitacora(filtros, POR_PAGINA, offset)}`,
      { signal },
    ))
    if (signal.aborted) break
    filas.push(...pagina as ApiEvento[])
    offset += pagina.length
    onProgreso(filas.length, resumen.totalEventos)
    if (pagina.length === 0) break
  }
  return {
    filas,
    total: resumen.totalEventos,
    totalActores: resumen.totalActores,
    truncado: resumen.totalEventos > filas.length,
  }
}

function consultaBitacora(filtros: FiltrosBitacora, limit: number, offset: number): string {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  if (filtros.persona.trim()) query.set("persona", filtros.persona.trim())
  if (filtros.modulo !== "todos") query.set("modulo", filtros.modulo)
  if (filtros.accion.startsWith("cat:")) query.set("categoria", filtros.accion.slice(4))
  else if (filtros.accion.startsWith("acc:")) query.set("accion", filtros.accion.slice(4))
  if (filtros.desde) query.set("desde", fechaCivilIso(filtros.desde, false))
  if (filtros.hasta) query.set("hasta", fechaCivilIso(filtros.hasta, true))
  return query.toString()
}

function fechaCivilIso(valor: string, fin: boolean): string {
  return new Date(`${valor}T${fin ? "23:59:59.999" : "00:00:00"}-06:00`).toISOString()
}

function fechaDeEvento(valor: string): Date {
  return new Date(valor.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"))
}

function fechaVisible(valor: string): string {
  const [anio, mes, dia] = valor.split("-")
  return `${dia}/${mes}/${anio}`
}

function etiquetaAccionFiltro(valor: string): string {
  if (valor.startsWith("cat:")) return `Categoría: ${CATEGORIAS[valor.slice(4) as CategoriaAccion].etiqueta}`
  if (valor.startsWith("acc:")) return `Acción: ${etiquetaAccion(valor.slice(4))}`
  return ""
}

export function armarReporteBitacora(
  cfg: ConfigBitacora,
  eventos: ApiEvento[],
  juntaNombre: string,
  totalActores: number,
): ReporteTabla {
  const eventosConFecha = eventos.map((evento) => {
    const categoria = evento.categoria ?? categoriaDeAccion(evento.accion)
    const modulo = evento.modulo ?? "sin_clasificar"
    const persona = evento.usuario ?? null
    return {
      evento,
      fecha: fechaDeEvento(evento.fecha),
      categoria,
      modulo,
      etiqueta: etiquetaAccion(evento.accion),
      descripcion: describir({
        accion: evento.accion,
        categoria,
        tabla: evento.tabla,
        registro: evento.registroId,
        detalle: evento.detalle,
        persona: persona?.nombre ?? null,
      }),
    }
  })
  if (cfg.orden === "antiguos") eventosConFecha.sort((a, b) => a.fecha.getTime() - b.fecha.getTime())
  else if (cfg.orden === "persona-asc") eventosConFecha.sort((a, b) =>
    (a.evento.usuario?.nombre ?? "Sistema").localeCompare(b.evento.usuario?.nombre ?? "Sistema", "es"),
  )
  else if (cfg.orden === "accion-asc") eventosConFecha.sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, "es"))

  const columnas = COLUMNAS_BITACORA.filter((columna) =>
    ("obligatoria" in columna && columna.obligatoria) || cfg.columnas.includes(columna.id),
  )
  const valores: Record<(typeof COLUMNAS_BITACORA)[number]["id"], (fila: (typeof eventosConFecha)[number]) => string> = {
    fecha: (fila) => fechaHora12(fila.fecha),
    persona: (fila) => fila.evento.usuario?.nombre ?? "Sistema",
    correo: (fila) => fila.evento.usuario?.correo ?? "—",
    roles: (fila) => fila.evento.usuario?.roles.join(" · ") || (fila.evento.usuario ? "Sin rol activo en esta junta" : "Sistema"),
    junta: (fila) => fila.evento.junta?.nombre ?? "—",
    accion: (fila) => fila.etiqueta,
    categoria: (fila) => CATEGORIAS[fila.categoria].etiqueta,
    modulo: (fila) => MODULOS[fila.modulo] ?? fila.modulo,
    descripcion: (fila) => fila.descripcion,
    tabla: (fila) => fila.evento.tabla ?? "—",
    registro: (fila) => fila.evento.registroId ?? "—",
    ip: (fila) => fila.evento.ipOrigen ?? "—",
  }

  const filtros: string[] = []
  if (cfg.mostrarFiltros) {
    filtros.push(`Junta: ${juntaNombre}`)
    if (cfg.persona.trim()) filtros.push(`Persona: «${cfg.persona.trim()}»`)
    if (cfg.modulo !== "todos") filtros.push(`Módulo: ${MODULOS[cfg.modulo] ?? cfg.modulo}`)
    const accion = etiquetaAccionFiltro(cfg.accion)
    if (accion) filtros.push(accion)
    if (cfg.desde) filtros.push(`Desde: ${fechaVisible(cfg.desde)}`)
    if (cfg.hasta) filtros.push(`Hasta: ${fechaVisible(cfg.hasta)}`)
    if (cfg.orden !== "defecto") filtros.push(`Orden: ${ORDENES_BITACORA[cfg.orden]}`)
  }
  const cifras: Record<(typeof CIFRAS_BITACORA)[number]["id"], string> = {
    eventos: String(eventosConFecha.length),
    actores: String(totalActores),
    sesiones: String(eventosConFecha.filter((fila) => fila.categoria === "sesion").length),
    creaciones: String(eventosConFecha.filter((fila) => fila.categoria === "creacion").length),
    ediciones: String(eventosConFecha.filter((fila) => fila.categoria === "edicion").length),
    anulaciones: String(eventosConFecha.filter((fila) => fila.categoria === "anulacion").length),
  }

  return {
    titulo: "Bitácora de actividad",
    filtros,
    columnas: columnas.map((columna) => ({ titulo: columna.titulo, alinear: "left" as const })),
    grupos: [{ titulo: null, filas: eventosConFecha.map((fila) => columnas.map((columna) => valores[columna.id](fila))) }],
    cifras: CIFRAS_BITACORA.filter((cifra) => cfg.cifras.includes(cifra.id)).map((cifra) => ({ titulo: cifra.titulo, valor: cifras[cifra.id] })),
  }
}

export { ACCIONES_POR_CATEGORIA }
