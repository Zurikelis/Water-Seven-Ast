import type * as React from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"

/** Grupo de casillas (campos o cifras) con las obligatorias siempre marcadas; lo comparten las ventanas de reporte nuevas. */
export function Casillas({ leyenda, prefijo, opciones, activas, onCambio }: {
  leyenda: string
  prefijo: string
  opciones: readonly { id: string; titulo: string; obligatoria?: boolean }[]
  activas: string[]
  onCambio: (ids: string[]) => void
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs font-medium text-muted-foreground">{leyenda}</legend>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
        {opciones.map((opcion) => {
          const marcada = opcion.obligatoria || activas.includes(opcion.id)
          const id = `${prefijo}-${opcion.id}`
          return (
            <div key={opcion.id} className="flex items-center gap-2">
              <Checkbox id={id} checked={marcada} disabled={opcion.obligatoria} onCheckedChange={(valor) => onCambio(valor === true ? [...activas, opcion.id] : activas.filter((x) => x !== opcion.id))} />
              <Label htmlFor={id} className="text-sm font-normal">{opcion.titulo}</Label>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Etiqueta pequeña y su control, apilados. */
export function Campo({ id, etiqueta, children }: { id: string; etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{etiqueta}</Label>
      {children}
    </div>
  )
}
