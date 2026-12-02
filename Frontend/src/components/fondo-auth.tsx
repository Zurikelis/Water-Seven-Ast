import type { ReactNode } from "react"

import { InteractiveGridPattern } from "@/components/ui/interactive-grid-pattern"
import { cn } from "@/lib/utils"

/**
 * Fondo de las pantallas de acceso (inicio de sesión, recuperación y cambio de contraseña): cuadrícula
 * interactiva inclinada (skew) en la esquina inferior izquierda, visible solo en un pequeño radio y desvanecida
 * hacia el fondo.
 *
 * La capa de contenido no captura el mouse (para que la cuadrícula reaccione debajo); los elementos
 * interactivos del contenido deben llevar `pointer-events-auto`.
 */
export function FondoAuth({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="relative isolate min-h-svh overflow-hidden bg-background">
      <div aria-hidden="true" className="absolute bottom-0 left-0 -z-10 h-[34rem] w-[40rem] max-w-full overflow-hidden [mask-image:radial-gradient(340px_circle_at_0%_100%,black,transparent)]">
        <InteractiveGridPattern squares={[20, 30]} className="inset-x-0 inset-y-[-30%] skew-y-12" />
      </div>
      <div className={cn("pointer-events-none relative z-0 min-h-svh", className)}>{children}</div>
    </div>
  )
}
