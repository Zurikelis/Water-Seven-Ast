import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react"

import { TableHead } from "@/components/ui/table"

export type SentidoOrden = "asc" | "desc"

/** Encabezado de tabla ordenable con teclado y `aria-sort`. `sentido` es null cuando la columna no está activa. */
export function EncabezadoOrdenable({ etiqueta, sentido, onOrdenar, className }: {
  etiqueta: string
  sentido: SentidoOrden | null
  onOrdenar: () => void
  className?: string
}) {
  const Icono = sentido === "asc" ? ArrowUpIcon : sentido === "desc" ? ArrowDownIcon : ArrowUpDownIcon
  return (
    <TableHead className={className} aria-sort={sentido === "asc" ? "ascending" : sentido === "desc" ? "descending" : "none"}>
      <button type="button" onClick={onOrdenar} className="-mx-1 inline-flex items-center gap-1.5 rounded-sm px-1 font-medium outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50">
        {etiqueta}
        <Icono className={sentido ? "size-3.5" : "size-3.5 text-muted-foreground"} aria-hidden="true" />
        <span className="sr-only">{sentido === "asc" ? "ordenado ascendente" : sentido === "desc" ? "ordenado descendente" : "ordenar"}</span>
      </button>
    </TableHead>
  )
}
