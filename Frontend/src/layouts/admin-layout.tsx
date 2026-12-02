import { Outlet } from "react-router"

import { JuntasNavbar } from "@/components/juntas-navbar"
import { MenuAdministracion } from "@/components/menu-administracion"
import { avisarError } from "@/lib/avisar"

/** Administración general: la misma barra superior que «Mis juntas», el menú lateral de administración y el contenido de cada pantalla. */
export default function AdminLayout() {
  return (
    <div className="relative isolate min-h-svh overflow-x-hidden bg-background">
      <JuntasNavbar onError={(mensaje) => { if (mensaje) avisarError("No se pudo cerrar la sesión", mensaje) }} />
      <MenuAdministracion />
      <div className="lg:pl-64"><main className="relative mx-auto flex min-h-[calc(100svh-4.5rem)] w-[min(100%,calc(30vw+44.8rem))] flex-col gap-4 px-[0.84rem] py-8">
        <Outlet />
      </main></div>
    </div>
  )
}
