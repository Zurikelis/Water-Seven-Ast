import type { LucideIcon } from "lucide-react"
import { EllipsisVerticalIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

export type AccionFila = { etiqueta: string; icono?: LucideIcon; onSelect: () => void; destructiva?: boolean; separada?: boolean }

/**
 * Único control de acciones de una fila de tabla: un botón de opciones (⋮) con las acciones secundarias. La fila entera
 * abre el detalle al hacer clic, y los botones principales viven dentro de ese detalle. El clic no llega a la fila.
 */
export function AccionesFila({ nombre, acciones, deshabilitado }: { nombre: string; acciones: (AccionFila | false | null | undefined)[]; deshabilitado?: boolean }) {
  const lista = acciones.filter((a): a is AccionFila => Boolean(a))
  if (lista.length === 0) return null
  return (
    <div className="flex justify-end" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8" disabled={deshabilitado} aria-label={nombre.startsWith("el ") ? `Acciones del ${nombre.slice(3)}` : `Acciones de ${nombre}`}><EllipsisVerticalIcon /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {lista.map((a) => (
            <div key={a.etiqueta}>
              {a.separada && <DropdownMenuSeparator />}
              <DropdownMenuItem variant={a.destructiva ? "destructive" : "default"} onSelect={a.onSelect}>{a.icono && <a.icono />}{a.etiqueta}</DropdownMenuItem>
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
