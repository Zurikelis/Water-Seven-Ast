import * as React from "react"

import { LogoWater7 } from "@/components/logo-water7"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ENLACE_PLATAFORMA, type DatosJunta } from "@/lib/recibo"
import { totalDeFilas, type ReporteTabla } from "@/lib/reportes/tipos"

/** Ancho útil del papel carta (píxeles CSS) con márgenes de 14 mm: horizontal 11 in y vertical 8,5 in. */
const PAPEL_HORIZONTAL = 950
const PAPEL_VERTICAL = 710
/** Margen de seguridad: el ancho se estima por el texto, no se mide, y una tabla que se pase un poco se cortaría. */
const HOLGURA = 0.94

/**
 * Ancho estimado (px) que ocupa la tabla en su forma natural: por columna, lo que pida su texto más largo (con tope, porque
 * el texto largo se parte en líneas) o su encabezado, más el relleno. Sirve para reducir la tabla de una vez, sin partir
 * palabras, cuando no cabe en el papel o en la vista previa.
 */
function anchoNatural(reporte: ReporteTabla) {
  return reporte.columnas.reduce((suma, columna, k) => {
    const celdas = reporte.grupos.reduce((mayor, grupo) => grupo.filas.reduce((m, fila) => Math.max(m, (fila[k] ?? "").length), mayor), 0)
    return suma + Math.max(Math.min(celdas, TOPE_CELDA) * 6.6, Math.min(columna.titulo.length, TOPE_ENCABEZADO) * 8) + 20
  }, 0)
}
const TOPE_CELDA = 26
const TOPE_ENCABEZADO = 14

/**
 * Hoja de un reporte: documento impreso, siempre blanco con tinta oscura (también en modo oscuro), como el recibo.
 * En móvil, la vista previa presenta las mismas filas como fichas; `maxFilas` solo recorta la vista previa.
 */
export function HojaReporte({ reporte, junta, emitido, version, maxFilas, truncadoDe }: {
  reporte: ReporteTabla
  /** Datos de la junta para el encabezado; null = reporte sin encabezado de junta. */
  junta: DatosJunta | null
  emitido: string
  version: string | null
  /** Recorta las filas mostradas (vista previa); la hoja dice cuántas hay en total. */
  maxFilas?: number
  /** Total real en la junta cuando la carga se detuvo en el tope de filas. */
  truncadoDe?: number
}) {
  const logo = junta?.logoBase64 ? `data:image/png;base64,${junta.logoBase64}` : null
  const detalles = junta ? [junta.personeriaJuridica ? `Personería jurídica: ${junta.personeriaJuridica}` : null, junta.direccion || null, [junta.telefono ? `Tel. ${junta.telefono}` : null, junta.correo || null].filter(Boolean).join(" · ") || null].filter((l): l is string => Boolean(l)) : []
  const total = totalDeFilas(reporte)
  // Recorta las filas grupo por grupo hasta `maxFilas` (vista previa); sin límite se muestran todas.
  const { grupos } = reporte.grupos.reduce<{ restantes: number; grupos: ReporteTabla["grupos"] }>((acumulado, grupo) => {
    const filas = grupo.filas.slice(0, Math.max(acumulado.restantes, 0))
    return { restantes: acumulado.restantes - filas.length, grupos: [...acumulado.grupos, { ...grupo, filas }] }
  }, { restantes: maxFilas ?? Number.POSITIVE_INFINITY, grupos: [] })
  const visibles = grupos.filter((grupo, i) => grupo.filas.length > 0 || (grupos.length === 1 && i === 0))
  const mostradas = visibles.reduce((suma, g) => suma + g.filas.length, 0)
  // Escala de la tabla: en pantalla según el ancho disponible; en el papel, según su orientación (ver «.reporte-zoom» en index.css).
  const natural = React.useMemo(() => anchoNatural(reporte), [reporte])
  const contenedor = React.useRef<HTMLDivElement>(null)
  const [anchoDisponible, setAnchoDisponible] = React.useState(0)
  React.useEffect(() => {
    const el = contenedor.current
    if (!el) return
    const observador = new ResizeObserver(([entrada]) => setAnchoDisponible(entrada?.contentRect.width ?? 0))
    observador.observe(el)
    return () => observador.disconnect()
  }, [])
  const escala = (ancho: number) => (ancho > 0 ? Math.min(1, (ancho * HOLGURA) / natural) : 1)
  const variablesZoom = { "--z-pantalla": escala(anchoDisponible), "--z-horizontal": escala(PAPEL_HORIZONTAL), "--z-vertical": escala(PAPEL_VERTICAL) } as React.CSSProperties

  return (
    <article
      aria-label="Reporte"
      className="relative w-full overflow-hidden border bg-background text-sm text-foreground scheme-light [print-color-adjust:exact] [--background:oklch(1_0_0)] [--border:oklch(0.922_0_0)] [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.556_0_0)] [--muted:oklch(0.97_0_0)] print:border-0"
    >
      <div className="h-2 bg-primary" aria-hidden="true" />
      <div className="flex flex-col gap-4 p-5 print:p-0 print:pt-4">
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          {junta ? (
            <div className="flex min-w-0 items-start gap-3">
              {logo && <img src={logo} alt="" className="size-12 shrink-0 rounded object-contain" />}
              <div className="min-w-0 space-y-0.5">
                <p className="text-base leading-tight font-bold">{junta.nombre}</p>
                {detalles.map((linea) => <p key={linea} className="text-xs text-muted-foreground">{linea}</p>)}
              </div>
            </div>
          ) : <span />}
          <div className="max-w-full text-left sm:shrink-0 sm:text-right">
            <h2 className="text-base leading-tight font-bold tracking-tight uppercase">{reporte.titulo}</h2>
            <p className="text-xs text-muted-foreground">Emitido el {emitido}</p>
          </div>
        </header>
        <div className="border-t-4 border-double border-foreground" aria-hidden="true" />

        {reporte.filtros.length > 0 && (
          <p className="text-xs text-muted-foreground"><span className="font-semibold text-foreground">Filtros:</span> {reporte.filtros.join(" · ")}</p>
        )}

        {reporte.nota && <p className="text-xs text-muted-foreground">{reporte.nota}</p>}

        {reporte.cifras.length > 0 && (
          <dl aria-label="Resumen del reporte" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {reporte.cifras.map((cifra) => (
              <div key={cifra.titulo} className="rounded-md border px-3 py-2">
                <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">{cifra.titulo}</dt>
                <dd className="text-lg leading-tight font-semibold tabular-nums">{cifra.valor}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="space-y-2 sm:hidden print:hidden">
          {total === 0 && (
            <p className="rounded-md border py-8 text-center text-muted-foreground">No hay datos con estos filtros.</p>
          )}
          {visibles.map((grupo, i) => (
            <React.Fragment key={grupo.titulo ?? `grupo-${i}`}>
              {grupo.titulo !== null && (
                <p className="bg-muted/40 px-2 py-1.5 text-xs font-semibold">{grupo.titulo} <span className="font-normal text-muted-foreground">· {grupo.filas.length}</span></p>
              )}
              {grupo.filas.map((fila, j) => (
                <dl key={`${i}-${j}`} className="rounded-md border px-3 py-2">
                  {fila.map((valor, k) => {
                    const columna = reporte.columnas[k]
                    return (
                      <div key={columna?.titulo ?? k} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-3 border-b py-1.5 last:border-0">
                        <dt className="min-w-0 text-xs font-medium text-muted-foreground">{columna?.titulo}</dt>
                        <dd className={`min-w-0 break-words [overflow-wrap:anywhere] ${columna?.alinear === "right" ? "text-right tabular-nums" : ""}`}>{valor}</dd>
                      </div>
                    )
                  })}
                </dl>
              ))}
            </React.Fragment>
          ))}
        </div>

        <div ref={contenedor} style={variablesZoom} className="hidden sm:block print:block">
          <Table className="reporte-zoom w-max min-w-full table-auto border-y border-foreground">
            <TableHeader>
              <TableRow className="bg-muted/60 hover:bg-muted/60">
                {reporte.columnas.map((columna) => (
                  <TableHead key={columna.titulo} className={`h-auto max-w-[18ch] whitespace-normal break-words text-[11px] tracking-wider uppercase ${columna.alinear === "right" ? "text-right" : ""}`}>{columna.titulo}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {total === 0 && (
                <TableRow className="hover:bg-transparent"><TableCell colSpan={reporte.columnas.length} className="py-8 text-center text-muted-foreground">No hay datos con estos filtros.</TableCell></TableRow>
              )}
              {visibles.map((grupo, i) => (
                <React.Fragment key={grupo.titulo ?? `grupo-${i}`}>
                  {grupo.titulo !== null && (
                    <TableRow className="bg-muted/40 hover:bg-muted/40"><TableCell colSpan={reporte.columnas.length} className="py-1.5 text-xs font-semibold">{grupo.titulo} <span className="font-normal text-muted-foreground">· {grupo.filas.length}</span></TableCell></TableRow>
                  )}
                  {grupo.filas.map((fila, j) => (
                    <TableRow key={`${i}-${j}`} className="break-inside-avoid">
                      {fila.map((valor, k) => (
                        <TableCell key={k} className={`${reporte.columnas[k]?.alinear === "right" ? "text-right tabular-nums" : ""} max-w-[26ch] whitespace-normal break-words`}>{valor}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </React.Fragment>
              ))}
            </TableBody>
          </Table>
        </div>

        {mostradas < total && (
          <p role="status" className="text-xs text-muted-foreground">Vista previa: se muestran las primeras {mostradas} de {total} filas. Al imprimir o descargar se incluyen todas.</p>
        )}
        {truncadoDe !== undefined && (
          <p role="status" className="rounded-md border border-foreground/30 px-3 py-2 text-xs">
            Este reporte incluye las primeras {total} filas de {truncadoDe}. Acota los filtros para ver el resto.
          </p>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <div className="flex items-center gap-2">
            <LogoWater7 className="size-6 text-foreground" />
            <div>
              <p className="text-xs leading-tight font-bold">Emitido por Water Seven{version && ` · versión ${version}`}</p>
              <p className="text-[10px] text-muted-foreground">Sistema de gestión para juntas de agua · {ENLACE_PLATAFORMA}</p>
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground">Documento con datos personales: consérvalo y deséchalo con cuidado.</p>
        </footer>
      </div>
    </article>
  )
}
