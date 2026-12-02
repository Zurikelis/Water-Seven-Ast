import type * as React from "react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

type Origen = "api" | "no-disponible" | "error" | "cargando" | "sin-acceso"

/** Estados comunes de un módulo: sin permiso, cargando, error con reintento y módulo aún no disponible. */
export function EstadoModulo({ origen, error, nombre, onReintentar, esqueleto, children }: {
  origen: Origen
  error: string | null
  nombre: string
  onReintentar: () => void
  /** Skeleton propio con la forma del contenido; si falta, se usan dos bloques genéricos. */
  esqueleto?: React.ReactNode
  children: React.ReactNode
}) {
  if (origen === "sin-acceso") {
    return <p role="alert" className="text-muted-foreground">No tienes permisos para ver {nombre} en la junta seleccionada.</p>
  }
  if (origen === "cargando") {
    return (
      <div role="status" aria-busy="true" className="flex flex-col gap-3">
        <span className="sr-only">Cargando {nombre}…</span>
        {esqueleto ?? <><Skeleton className="h-24 w-full" /><Skeleton className="h-64 w-full" /></>}
      </div>
    )
  }
  if (origen === "error") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-destructive">{error ?? "No se pudo cargar la información."}</p>
        <Button variant="outline" onClick={onReintentar}>Reintentar</Button>
      </div>
    )
  }
  if (origen === "no-disponible") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="status" className="text-muted-foreground">{nombre} aún no está disponible en el servidor.</p>
        <Button variant="outline" onClick={onReintentar}>Volver a intentar</Button>
      </div>
    )
  }
  return <>{children}</>
}
