import type { ComponentProps, CSSProperties } from "react"

import { cn } from "@/lib/utils"

type ShineBorderProps = Omit<ComponentProps<"div">, "color"> & {
  /** Grosor del borde, en px. */
  borderWidth?: number
  /** Segundos que tarda el destello en dar una vuelta. */
  duration?: number
  /** Uno o varios colores CSS del destello. */
  shineColor?: string | string[]
}

/**
 * Borde con un arco de color que gira por el contorno (estilo Magic UI, hecho con `conic-gradient` y una variable angular animada). Se coloca dentro de un contenedor `relative`
 * con esquinas redondeadas; hereda su radio. Es decorativo: no captura el mouse y se detiene con «reducir
 * movimiento». La animación `shine` está en `index.css`.
 */
export function ShineBorder({ borderWidth = 1, duration = 8, shineColor = "currentColor", className, style, ...props }: ShineBorderProps) {
  const lista = Array.isArray(shineColor) ? shineColor : [shineColor]
  const primero = lista[0]
  // El arco recorre los colores en orden; antes y después queda un anillo tenue del primero.
  const colores = lista.length > 1 ? lista.join(",") : `${primero},${primero}`
  return (
    <div
      aria-hidden="true"
      style={
        {
          "--border-width": `${borderWidth}px`,
          "--duration": `${duration}s`,
          backgroundImage: `conic-gradient(from var(--angulo-brillo), color-mix(in oklab, ${primero} 35%, transparent) 0deg, color-mix(in oklab, ${primero} 35%, transparent) 200deg, ${colores} 300deg, ${primero} 340deg, color-mix(in oklab, ${primero} 35%, transparent) 360deg)`,
          mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
          padding: "var(--border-width)",
          ...style,
        } as CSSProperties
      }
      className={cn("pointer-events-none absolute inset-0 size-full rounded-[inherit] motion-safe:animate-shine", className)}
      {...props}
    />
  )
}
