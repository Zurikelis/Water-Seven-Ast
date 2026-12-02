import * as React from "react"
import type { LucideIcon } from "lucide-react"
import { Link, useLocation, useNavigate } from "react-router"
import {
  ChartColumnIcon, FileCheck2Icon, ChevronRightIcon, ClipboardCheckIcon,
  FilePlus2Icon, HandCoinsIcon, HistoryIcon, LandmarkIcon, ListIcon, ReceiptTextIcon, ScaleIcon,
  ShieldIcon, TagsIcon, UserCogIcon, UsersIcon, MailPlusIcon, WalletIcon, BadgePercentIcon,
  MapPinIcon, SignpostIcon, TagIcon, CircleDollarSignIcon, UserPlusIcon, PlugIcon, PauseCircleIcon, MessageSquareIcon, SlidersHorizontalIcon, LayoutDashboardIcon, SparklesIcon,
} from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { NavUser } from "@/components/nav-user"
import { SelectorJuntas } from "@/components/selector-juntas"
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInput, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem,
} from "@/components/ui/sidebar"
import { normalizarNombre } from "@/lib/nombres"
import { cn } from "@/lib/utils"

type Hoja = { title: string; url: string; icon: LucideIcon; allowed: boolean; /** Otras rutas que también cuentan como «estar en esta pantalla» (por ejemplo, la ficha de una conexión). */ coincide?: (pathname: string) => boolean }
/** Módulo con varias pantallas: se despliega en línea, como una lista dentro del menú. */
type Rama = { title: string; icon: LucideIcon; hijos: Hoja[] }
const esRama = (entrada: Hoja | Rama): entrada is Rama => "hijos" in entrada

function RamaMenu({ rama, pathname, forzarAbierta = false }: { rama: Rama; pathname: string; forzarAbierta?: boolean }) {
  const id = React.useId()
  const hijos = rama.hijos.filter((h) => h.allowed)
  const esActiva = (h: Hoja) => (h.coincide ? h.coincide(pathname) : pathname === h.url)
  const activa = hijos.some(esActiva)
  // Abierta por defecto si la pantalla actual es del módulo; después manda lo que decida la persona.
  const [manual, setManual] = React.useState<boolean | null>(null)
  const abierta = forzarAbierta || (manual ?? activa)
  return (
    <SidebarMenuItem>
      <SidebarMenuButton isActive={activa && !abierta} aria-expanded={abierta} aria-controls={id} onClick={() => { if (!forzarAbierta) setManual(!abierta) }}>
        <rama.icon /><span>{rama.title}</span>
        <ChevronRightIcon className={cn("ml-auto transition-transform", abierta && "rotate-90")} aria-hidden="true" />
      </SidebarMenuButton>
      {abierta && (
        <SidebarMenuSub id={id}>
          {hijos.map((h) => (
            <SidebarMenuSubItem key={h.url}>
              <SidebarMenuSubButton asChild isActive={esActiva(h)}>
                <Link to={h.url} aria-current={esActiva(h) ? "page" : undefined}><h.icon /><span>{h.title}</span></Link>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  )
}

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const auth = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  // Buscador del menú: filtra opciones y subopciones (sin distinguir mayúsculas ni acentos) y se limpia al cambiar de pantalla.
  const [busqueda, setBusqueda] = React.useState("")
  React.useEffect(() => { setBusqueda("") }, [pathname])
  const cobros = auth.can("cobros.ver")
  const finanzas = auth.can("finanzas.ver")
  const catalogos = auth.can("catalogos.ver")
  // Un módulo con varias pantallas va como lista desplegable y solo aparece si la cuenta puede ver alguna.
  const grupos: { titulo: string; entradas: (Hoja | Rama)[] }[] = [
    {
      // El Dashboard es la pantalla de inicio de la junta: se adapta a los permisos de la cuenta, así que siempre se ofrece.
      titulo: "General",
      entradas: [
        { title: "Dashboard", url: "/dashboard", icon: LayoutDashboardIcon, allowed: true },
        // TODO(Backend/DBA): condicionar al permiso `ia.consultar` cuando exista.
        { title: "Asistente IA", url: "/asistente-ia", icon: SparklesIcon, allowed: true },
      ],
    },
    {
      titulo: "Administración",
      entradas: [
        {
          title: "Usuarios", icon: UserCogIcon,
          hijos: [
            { title: "Miembros de la junta", url: "/usuarios", icon: UsersIcon, allowed: auth.can("usuarios.ver") },
            { title: "Invitaciones", url: "/usuarios/invitaciones", icon: MailPlusIcon, allowed: auth.can("invitaciones.ver") || auth.can("invitaciones.crear") },
            { title: "Roles y permisos", url: "/roles-y-permisos", icon: ShieldIcon, allowed: auth.can("roles.ver") },
          ],
        },
        { title: "Configuración de la junta", url: "/configuracion", icon: SlidersHorizontalIcon, allowed: auth.can("juntas.ver") },
        { title: "Bitácora", url: "/bitacora", icon: HistoryIcon, allowed: auth.can("bitacora.ver") },
      ],
    },
    {
      titulo: "Módulos",
      entradas: [
        // Los catálogos (sectores, calles, tipos y tarifas) son la base del padrón y del cobro: viven con los módulos operativos.
        {
          title: "Catálogos", icon: ListIcon,
          hijos: [
            { title: "Sectores", url: "/catalogos", icon: MapPinIcon, allowed: catalogos },
            { title: "Calles", url: "/catalogos/calles", icon: SignpostIcon, allowed: catalogos },
            { title: "Tipos de tarifa", url: "/catalogos/tipos", icon: TagIcon, allowed: catalogos },
            { title: "Tarifas", url: "/catalogos/tarifas", icon: CircleDollarSignIcon, allowed: catalogos },
          ],
        },
        {
          title: "Abonados y conexiones", icon: UserPlusIcon,
          hijos: [
            { title: "Abonados", url: "/abonados", icon: UsersIcon, allowed: auth.can("abonados.ver") },
            // La ficha de una conexión (/abonados/conexiones/:codigo) también pertenece a «Conexiones».
            { title: "Conexiones", url: "/conexiones", icon: PlugIcon, allowed: auth.can("conexiones.ver"), coincide: (p) => p === "/conexiones" || p.startsWith("/abonados/conexiones/") },
            { title: "Reclamos", url: "/reclamos", icon: MessageSquareIcon, allowed: auth.can("reclamos.ver") },
            { title: "Suspensiones", url: "/suspensiones", icon: PauseCircleIcon, allowed: cobros },
          ],
        },
        { title: "Tarifa por conexión", url: "/tarifas/conexiones", icon: BadgePercentIcon, allowed: catalogos },
        {
          title: "Cobros", icon: ReceiptTextIcon,
          hijos: [
            { title: "Generar mensualidades", url: "/cobros/emision", icon: FilePlus2Icon, allowed: cobros },
            { title: "Cargos", url: "/cobros/cargos", icon: ReceiptTextIcon, allowed: cobros },
            { title: "Caja", url: "/cobros/caja", icon: HandCoinsIcon, allowed: cobros },
            { title: "Pagos por verificar", url: "/cobros/verificar", icon: ClipboardCheckIcon, allowed: cobros },
          ],
        },
        {
          title: "Finanzas", icon: LandmarkIcon,
          hijos: [
            { title: "Cuentas", url: "/finanzas/cuentas", icon: WalletIcon, allowed: finanzas, coincide: (p) => p.startsWith("/finanzas/cuentas") },
            { title: "Categorías y destino contable", url: "/finanzas/categorias", icon: TagsIcon, allowed: finanzas },
            { title: "Cierre de cuentas", url: "/finanzas/saldos", icon: ScaleIcon, allowed: finanzas },
            { title: "Conciliación", url: "/finanzas/conciliacion", icon: FileCheck2Icon, allowed: finanzas, coincide: (p) => p.startsWith("/finanzas/conciliacion") },
            { title: "Informes", url: "/finanzas/informes", icon: ChartColumnIcon, allowed: finanzas },
          ],
        },
      ],
    },
  ]
  const visible = (entrada: Hoja | Rama) => (esRama(entrada) ? entrada.hijos.some((h) => h.allowed) : entrada.allowed)
  // El superadministrador solo ve la parte administrativa de la junta: ni el Dashboard («General») ni los «Módulos» operativos.
  const superadmin = Boolean(auth.session?.user.superadmin)
  const gruposDelMenu = superadmin ? grupos.filter((grupo) => grupo.titulo === "Administración") : grupos
  const q = normalizarNombre(busqueda)
  const buscando = q !== ""
  const coincide = (texto: string) => normalizarNombre(texto).includes(q)
  /** Con búsqueda: queda lo que coincide por su nombre, por el de su módulo o por el de su grupo (un módulo que coincide muestra todas sus pantallas). */
  const filtrar = (grupo: (typeof grupos)[number]): (typeof grupos)[number] => {
    if (!buscando || coincide(grupo.titulo)) return grupo
    const entradas = grupo.entradas.flatMap((e): (Hoja | Rama)[] => {
      if (esRama(e)) {
        const hijos = coincide(e.title) ? e.hijos : e.hijos.filter((h) => coincide(h.title))
        return hijos.length > 0 ? [{ ...e, hijos }] : []
      }
      return coincide(e.title) ? [e] : []
    })
    return { ...grupo, entradas }
  }
  const gruposVisibles = gruposDelMenu.map(filtrar).filter((grupo) => grupo.entradas.some(visible))
  const primero = gruposVisibles.flatMap((g) => g.entradas.filter(visible)).flatMap((e) => (esRama(e) ? e.hijos.filter((h) => h.allowed) : [e]))[0]
  return <Sidebar collapsible="offcanvas" {...props}>
    <SidebarHeader>
      <SelectorJuntas />
      <div role="search" aria-label="Buscar en el menú">
        <SidebarInput
          type="search" aria-label="Buscar en el menú" placeholder="Buscar en el menú…" autoComplete="off" value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setBusqueda("")
            else if (e.key === "Enter" && primero) { e.preventDefault(); navigate(primero.url) }
          }}
        />
      </div>
    </SidebarHeader>
    <SidebarContent>
      {buscando && gruposVisibles.length === 0 && <p role="status" className="px-4 py-3 text-sm text-muted-foreground">Ninguna opción coincide con «{busqueda.trim()}».</p>}
      {gruposVisibles.map((grupo) => <SidebarGroup key={grupo.titulo}><SidebarGroupLabel>{grupo.titulo}</SidebarGroupLabel><SidebarGroupContent><SidebarMenu>
      {grupo.entradas.filter(visible).map((entrada) => esRama(entrada)
        ? <RamaMenu key={entrada.title} rama={entrada} pathname={pathname} forzarAbierta={buscando} />
        : <SidebarMenuItem key={entrada.url}><SidebarMenuButton asChild isActive={pathname === entrada.url}><Link to={entrada.url} aria-current={pathname === entrada.url ? "page" : undefined}><entrada.icon /><span>{entrada.title}</span></Link></SidebarMenuButton></SidebarMenuItem>)}
    </SidebarMenu></SidebarGroupContent></SidebarGroup>)}
    </SidebarContent>
    <SidebarFooter>{auth.session && <NavUser user={{ name: auth.session.user.name, email: auth.session.user.email, avatar: "" }} />}</SidebarFooter>
  </Sidebar>
}
