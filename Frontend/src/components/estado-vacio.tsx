import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * Estado vacío común de las pantallas rediseñadas: ícono con anillos, título, explicación y,
 * si aplica, una acción. Sin tarjeta ni borde: el fondo (resplandor y cuadrícula) se difumina hacia los lados. Ocupa todo el alto libre de su contenedor (`flex-1`), así que el contenedor debe ser una columna flex.
 */
export function EstadoVacio({ icono: Icono, titulo, descripcion, accion, className }: {
  icono: LucideIcon
  titulo: string
  descripcion?: string
  accion?: ReactNode
  className?: string
}) {
  return (
    <div className={cn("relative isolate flex min-h-72 flex-1 flex-col items-center justify-center overflow-hidden px-6 py-14 text-center", className)}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(55%_70%_at_50%_45%,color-mix(in_oklab,var(--primary)_10%,transparent),transparent_75%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(to_right,color-mix(in_oklab,var(--foreground)_5%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklab,var(--foreground)_5%,transparent)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_60%_65%_at_50%_45%,black,transparent_75%)]" />
      <div className="relative mb-5 flex size-16 items-center justify-center">
        <span aria-hidden="true" className="absolute -inset-4 rounded-full border border-primary/10" />
        <span aria-hidden="true" className="absolute -inset-8 rounded-full border border-primary/5" />
        <span className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-sm ring-1 ring-primary/20"><Icono className="size-7" aria-hidden="true" /></span>
      </div>
      <h3 className="text-base font-semibold tracking-tight">{titulo}</h3>
      {descripcion && <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{descripcion}</p>}
      {accion && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{accion}</div>}
    </div>
  )
}
