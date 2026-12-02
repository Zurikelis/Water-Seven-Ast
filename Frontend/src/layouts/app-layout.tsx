import { Outlet, useLocation } from "react-router"

import { AppSidebar } from "@/components/app-sidebar"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"

const TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/abonados": "Abonados y conexiones",
  "/conexiones": "Abonados y conexiones · Conexiones",
  "/reclamos": "Abonados y conexiones · Reclamos",
  "/configuracion": "Administración · Configuración de la junta",
  "/suspensiones": "Abonados y conexiones · Suspensiones",
  "/catalogos": "Catálogos · Sectores",
  "/catalogos/calles": "Catálogos · Calles",
  "/catalogos/tipos": "Catálogos · Tipos de tarifa",
  "/catalogos/tarifas": "Catálogos · Tarifas",
  "/cobros/cargos": "Cobros · Cargos y facturación",
  "/cobros/emision": "Cobros · Generar mensualidades",
  "/cobros/caja": "Cobros · Caja y ventanilla",
  "/cobros/verificar": "Cobros · Pagos por verificar",
  "/tarifas/conexiones": "Tarifas · Tarifa aplicada por conexión",
  "/finanzas/cuentas": "Finanzas · Cuentas y fondos",
  "/finanzas/saldos": "Finanzas · Cierre de cuentas",
  "/finanzas/categorias": "Finanzas · Categorías y destino contable",
  "/finanzas/informes": "Finanzas · Informes y resúmenes",
  "/finanzas/conciliacion": "Finanzas · Conciliación",
  "/finanzas/conciliacion/nueva": "Finanzas · Nueva conciliación",
  "/mi-perfil": "Mi perfil",
  "/bitacora": "Bitácora",
  "/usuarios": "Usuarios · Miembros de la junta",
  "/usuarios/invitaciones": "Usuarios · Invitaciones",
  "/preferencias": "Preferencias de diseño",
}

export default function AppLayout() {
  const { pathname } = useLocation()

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 72)",
          "--header-height": "calc(var(--spacing) * 12)",
        } as React.CSSProperties
      }
    >
      <AppSidebar variant="inset" />
      <SidebarInset>
        <SiteHeader
          title={
            TITLES[pathname] ??
            (pathname.startsWith("/abonados") ? "Abonados y conexiones" : pathname.startsWith("/finanzas/conciliacion/") ? "Finanzas · Detalle de la conciliación" : pathname.startsWith("/finanzas/cuentas/") ? "Finanzas · Movimientos de la cuenta" : "")
          }
        />
        <div className="flex flex-1 flex-col">
          <div className="@container/main flex flex-1 flex-col gap-2">
            <div className="flex flex-1 flex-col gap-4 py-4 md:gap-6 md:py-6">
              <Outlet />
            </div>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
