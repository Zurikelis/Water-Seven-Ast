/**
 * Base común de los reportes: un reporte ya armado es una tabla de texto (columnas, filas, cifras y filtros aplicados).
 * La hoja imprimible, la vista previa y el CSV salen de esta misma estructura, así que no pueden diferir entre sí.
 */
export type ColumnaReporte = { titulo: string; alinear: "left" | "right" }

export type ReporteTabla = {
  titulo: string
  columnas: ColumnaReporte[]
  /** Filas por grupo; un reporte sin agrupar trae un solo grupo con `titulo: null`. */
  grupos: { titulo: string | null; filas: string[][] }[]
  /** Si hay grupos con título, nombre de la columna que los identifica en el CSV (p. ej. «Sector»). */
  etiquetaGrupo?: string
  cifras: { titulo: string; valor: string }[]
  /** Filtros aplicados, una frase por línea, para imprimirlos en la hoja. */
  filtros: string[]
  /** Aclaración que siempre se imprime bajo los filtros (p. ej. cómo se cuentan las filas); no va en el CSV. */
  nota?: string
}

export const totalDeFilas = (reporte: ReporteTabla) => reporte.grupos.reduce((suma, grupo) => suma + grupo.filas.length, 0)

/** Una celda que empieza con = + - @ o tabulación se leería como fórmula en Excel; se antepone una comilla. */
const seguro = (valor: string) => (/^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor)
const celdaCsv = (valor: string) => {
  const texto = seguro(valor)
  return /[",\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
}

/** CSV en UTF-8 con BOM (Excel muestra bien las tildes), separado por comas y con saltos de línea CRLF. */
export function aCsv(reporte: ReporteTabla): string {
  const conGrupo = Boolean(reporte.etiquetaGrupo) && reporte.grupos.some((grupo) => grupo.titulo !== null)
  const encabezado = [...(conGrupo ? [reporte.etiquetaGrupo!] : []), ...reporte.columnas.map((columna) => columna.titulo)]
  const filas = reporte.grupos.flatMap((grupo) => grupo.filas.map((fila) => [...(conGrupo ? [grupo.titulo ?? ""] : []), ...fila]))
  return `﻿${[encabezado, ...filas].map((fila) => fila.map(celdaCsv).join(",")).join("\r\n")}\r\n`
}

/** Descarga un texto como archivo en el navegador. */
export function descargarTexto(nombre: string, contenido: string, tipo = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }))
  const enlace = document.createElement("a")
  enlace.href = url
  enlace.download = nombre
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  URL.revokeObjectURL(url)
}
