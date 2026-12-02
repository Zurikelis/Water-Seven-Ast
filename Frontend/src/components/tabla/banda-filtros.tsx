import type { ReactNode } from "react"

/**
 * Banda de búsqueda y filtros con rayado diagonal, a todo el ancho del contenido.
 * Va dentro de una página con padding horizontal `px-4 lg:px-6` (los márgenes negativos lo compensan).
 */
export function BandaFiltros({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div role="search" aria-label={etiqueta} className="-mx-4 border-y bg-[repeating-linear-gradient(135deg,transparent_0_5px,color-mix(in_oklab,var(--foreground)_4%,transparent)_5px_6px)] lg:-mx-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 lg:px-6">{children}</div>
    </div>
  )
}
