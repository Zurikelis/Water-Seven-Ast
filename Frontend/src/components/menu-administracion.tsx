import { ClipboardCheckIcon, ShieldCheckIcon, TagsIcon, UserCogIcon } from "lucide-react"
import { Link, useLocation } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useRegistroDisponible } from "@/hooks/use-registro-disponible"
import { useSolicitudesPendientes } from "@/hooks/use-solicitudes-pendientes"

/**
 * Menú lateral de la administración general, con la estética de «Mis juntas» (barra superior, bordes finos y fondo
 * translúcido). Reúne lo que es de toda la plataforma y no de una junta, y solo existe para superadministradores:
 * en pantallas grandes es un riel fijo a la izquierda; en pequeñas, una franja horizontal bajo la barra superior.
 */
export function MenuAdministracion() {
  const auth = useAuth()
  const { pathname } = useLocation()
  const superadmin = Boolean(auth.session?.user.superadmin)
  const registro = useRegistroDisponible(superadmin)
  const pendientes = useSolicitudesPendientes()
  if (!superadmin) return null
  const entradas = [
    { title: "Solicitudes de registro", url: "/admin/solicitudes-registro", icon: ClipboardCheckIcon, allowed: registro.state === "available", pendientes },
    { title: "Todos los usuarios de las juntas", url: "/admin/cuentas", icon: UserCogIcon, allowed: true },
    { title: "Categorías financieras", url: "/admin/categorias-financieras", icon: TagsIcon, allowed: true },
  ].filter((e) => e.allowed)
  return (
    <nav aria-label="Administración general" className="z-20 border-b bg-background/80 px-4 py-2 backdrop-blur-md lg:fixed lg:inset-y-0 lg:top-16 lg:left-0 lg:w-64 lg:border-r lg:border-b-0 lg:px-3 lg:py-6">
      <p className="mb-2 hidden items-center gap-2 px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase lg:flex"><ShieldCheckIcon className="size-3.5" aria-hidden="true" />Administración general</p>
      <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
        {entradas.map((e) => {
          const activa = pathname === e.url
          return (
            <li key={e.url} className="shrink-0">
              <Button asChild variant={activa ? "secondary" : "ghost"} className="h-auto w-full justify-start py-2 text-left whitespace-normal">
                <Link to={e.url} aria-current={activa ? "page" : undefined} aria-describedby={e.pendientes ? "pendientes-solicitudes" : undefined}>
                  <e.icon aria-hidden="true" />{e.title}
                  {e.pendientes ? <Badge className="ml-auto" aria-hidden="true">{e.pendientes > 99 ? "99+" : e.pendientes}</Badge> : null}
                </Link>
              </Button>
              {e.pendientes ? <span id="pendientes-solicitudes" className="sr-only">{e.pendientes} {e.pendientes === 1 ? "solicitud pendiente" : "solicitudes pendientes"}</span> : null}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
