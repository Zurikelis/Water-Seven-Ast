import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/**
 * Logo oficial de Water Seven (la «7»). Usa `currentColor`: negro en el tema claro y blanco en el oscuro cuando
 * hereda `text-foreground`; también se puede teñir con cualquier color de texto. Por defecto es decorativo
 * (va junto al nombre); con `titulo` se anuncia como imagen.
 */
export function LogoWater7({ className, titulo, ...props }: Omit<ComponentProps<"svg">, "viewBox"> & { titulo?: string }) {
  return (
    <svg
      viewBox="114 95 646 770"
      fill="currentColor"
      fillRule="evenodd"
      clipRule="evenodd"
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
      className={cn("size-8 shrink-0", className)}
      {...props}
    >
      <g transform="matrix(1,0,0,1,-2716,0)">
        <g transform="matrix(0.352217,0,0,0.23864,1759.190818,0)">
          <g transform="matrix(2.115989,0,0,3.12306,1772.058861,-1228.719172)">
            <g transform="matrix(1.181895,0,0,1,-106.798596,6)">
              <path d="M1224.872,521.459L1071.128,754.637L602.792,754.081L778.508,521.631L1224.872,521.459Z" />
            </g>
            <g transform="matrix(-0.958228,1.324404,0.83251,0.602335,1398.791218,-490.523128)">
              <path d="M1185.007,504.24L1071.128,754.637L598.14,761.081L706.088,524.338L1185.007,504.24Z" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  )
}
