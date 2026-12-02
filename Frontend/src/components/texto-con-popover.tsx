import * as React from "react"

import { useCortado } from "@/hooks/use-cortado"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const detener = (evento: React.SyntheticEvent) => evento.stopPropagation()

/**
 * Texto en una sola línea que, si no cabe, se corta con «…» y se puede leer completo al tocarlo o con Enter
 * (popover). Si cabe, es solo texto. Dentro de filas o tarjetas clicables no las activa: detiene el clic y el teclado.
 */
export function TextoConPopover({ texto, className }: { texto: string; className?: string }) {
  const [referencia, cortado] = useCortado<HTMLSpanElement>(texto)
  const contenido = <span ref={referencia} className={cn("block truncate", className)}>{texto}</span>
  if (!cortado) return contenido
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Ver completo: ${texto}`} onClick={detener} onKeyDown={detener}
          className="block max-w-full cursor-help rounded-sm text-left underline decoration-muted-foreground/40 decoration-dotted underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          {contenido}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto max-w-80 text-sm font-normal break-words whitespace-normal" onClick={detener} onKeyDown={detener}>{texto}</PopoverContent>
    </Popover>
  )
}
