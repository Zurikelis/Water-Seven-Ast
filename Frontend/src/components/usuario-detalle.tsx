import type * as React from "react"
import { AtSignIcon, CircleCheckIcon, CircleOffIcon, MailIcon, ShieldCheckIcon } from "lucide-react"

import type { AccionFila } from "@/components/acciones-fila"
import { Ficha, FichaAcciones, FichaDato, FichaDatos, FichaDrawer, FichaSeccion } from "@/components/ficha"
import { FotoUsuarioAvatar } from "@/components/foto-perfil"
import type { UserRow } from "@/components/usuario-drawer"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

/** Detalle de una cuenta: ficha con su identidad, perfil o roles y, dentro de ella, las acciones disponibles para quien consulta. */
export function UsuarioDetalle({ open, onOpenChange, row, titulo, perfil, acciones }: {
  open: boolean; onOpenChange: (open: boolean) => void; row: UserRow; titulo: string; perfil: React.ReactNode; acciones: AccionFila[]
}) {
  return (
    <FichaDrawer open={open} onOpenChange={onOpenChange} titulo={titulo} descripcion={row.name}>
      <Ficha
        etiqueta={`Ficha de ${row.username}`}
        estado={<Badge variant={row.active ? "default" : "secondary"} className="gap-1">{row.active ? <CircleCheckIcon aria-hidden="true" /> : <CircleOffIcon aria-hidden="true" />}{row.active ? "Activa" : "Inactiva"}</Badge>}
      >
        <div className="flex items-center gap-4 px-5 pt-5">
          <FotoUsuarioAvatar usuarioId={row.id} nombre={row.name} className="size-14" />
          <div className="min-w-0"><h2 className="truncate text-xl leading-tight font-semibold tracking-tight">{row.name}</h2><p className="truncate font-mono text-sm text-muted-foreground">@{row.username}</p></div>
        </div>
        <FichaSeccion titulo="Cuenta">
          <FichaDatos>
            <FichaDato icono={MailIcon} etiqueta="Correo">{row.email}</FichaDato>
            <FichaDato icono={AtSignIcon} etiqueta="Nombre de usuario"><span className="font-mono">{row.username}</span></FichaDato>
            <FichaDato icono={ShieldCheckIcon} etiqueta="Perfil o roles"><div className="flex flex-wrap gap-1">{perfil}</div></FichaDato>
          </FichaDatos>
        </FichaSeccion>
        {acciones.length > 0 && (
          <FichaAcciones>
            <div className="flex flex-wrap gap-2">
              {acciones.map((a) => <Button key={a.etiqueta} variant={a.destructiva ? "destructive" : "outline"} onClick={a.onSelect}>{a.icono && <a.icono />}{a.etiqueta}</Button>)}
            </div>
          </FichaAcciones>
        )}
      </Ficha>
    </FichaDrawer>
  )
}
