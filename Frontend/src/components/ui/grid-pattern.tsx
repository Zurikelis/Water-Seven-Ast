import { useId, type ComponentProps } from "react"

import { cn } from "@/lib/utils"

type GridPatternProps = ComponentProps<"svg"> & {
  width?: number
  height?: number
  x?: number
  y?: number
  /** Celdas [columna, fila] que se rellenan, para dar vida a la cuadrícula. */
  squares?: [number, number][]
  strokeDasharray?: string | number
}

/** Cuadrícula decorativa en SVG (estilo Magic UI), con los colores del tema. */
export function GridPattern({ width = 40, height = 40, x = -1, y = -1, strokeDasharray = 0, squares, className, ...props }: GridPatternProps) {
  const id = useId()
  return (
    <svg aria-hidden="true" className={cn("pointer-events-none absolute inset-0 size-full fill-foreground/[0.06] stroke-foreground/[0.12]", className)} {...props}>
      <defs>
        <pattern id={id} width={width} height={height} patternUnits="userSpaceOnUse" x={x} y={y}>
          <path d={`M.5 ${height}V.5H${width}`} fill="none" strokeDasharray={strokeDasharray} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" strokeWidth={0} fill={`url(#${id})`} />
      {squares && (
        <svg x={x} y={y} className="overflow-visible">
          {squares.map(([col, row]) => (
            <rect key={`${col}-${row}`} strokeWidth="0" width={width - 1} height={height - 1} x={col * width + 1} y={row * height + 1} />
          ))}
        </svg>
      )}
    </svg>
  )
}
