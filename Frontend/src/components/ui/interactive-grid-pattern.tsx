import { useState, type ComponentProps } from "react"

import { cn } from "@/lib/utils"

type InteractiveGridPatternProps = ComponentProps<"svg"> & {
  /** Alto y ancho de cada celda, en px. */
  width?: number
  height?: number
  /** Número de celdas [columnas, filas]. */
  squares?: [number, number]
  squaresClassName?: string
}

/**
 * Cuadrícula decorativa que se ilumina celda por celda al pasar el mouse (estilo Magic UI), con los colores del tema.
 * Debe colocarse detrás del contenido; las celdas solo reaccionan donde no hay contenido encima.
 */
export function InteractiveGridPattern({ width = 40, height = 40, squares = [24, 24], className, squaresClassName, ...props }: InteractiveGridPatternProps) {
  const [horizontal, vertical] = squares
  const [resaltada, setResaltada] = useState<number | null>(null)

  return (
    <svg aria-hidden="true" width={width * horizontal} height={height * vertical} className={cn("absolute", className)} {...props}>
      {Array.from({ length: horizontal * vertical }, (_, i) => {
        const x = (i % horizontal) * width
        const y = Math.floor(i / horizontal) * height
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={width}
            height={height}
            className={cn(
              "stroke-foreground/[0.1] transition-all duration-100 ease-in-out not-hover:duration-1000",
              resaltada === i ? "fill-primary/20" : "fill-transparent",
              squaresClassName,
            )}
            onMouseEnter={() => setResaltada(i)}
            onMouseLeave={() => setResaltada(null)}
          />
        )
      })}
    </svg>
  )
}
