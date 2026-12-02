import type { ComponentProps, ReactNode } from "react"

import { cn } from "@/lib/utils"

type BacklightProps = ComponentProps<"div"> & {
  /** Contenido que se muestra al frente. */
  children: ReactNode
  /**
   * Lo que se difumina detrás como resplandor. Por omisión es una copia de `children`; conviene pasar algo ligero
   * (una imagen o un video mudo) cuando el contenido es interactivo, para no duplicar botones ni diálogos.
   */
  glow?: ReactNode
  /** Desenfoque del resplandor, en px. */
  blur?: number
}

/**
 * Resplandor difuminado que toma los colores del contenido (estilo Magic UI «Backlight»). El resplandor es decorativo:
 * se oculta a lectores de pantalla, no recibe el mouse ni el teclado y se queda dentro del contexto de apilamiento.
 */
export function Backlight({ children, glow, blur = 32, className, ...props }: BacklightProps) {
  return (
    <div className={cn("relative isolate", className)} {...props}>
      <div
        aria-hidden="true"
        inert
        className="pointer-events-none absolute inset-0 -z-10 translate-y-3 scale-[0.96] opacity-60 select-none *:size-full motion-reduce:opacity-40 dark:opacity-45"
        style={{ filter: `blur(${blur}px)` }}
      >
        {glow ?? children}
      </div>
      {children}
    </div>
  )
}
