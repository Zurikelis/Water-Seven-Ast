import { ChevronsUpDownIcon, DropletIcon, ShieldCheckIcon } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { LogoWater7 } from "@/components/logo-water7"
import { Badge } from "@/components/ui/badge"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useCortado } from "@/hooks/use-cortado"
import { useSolicitudesPendientes } from "@/hooks/use-solicitudes-pendientes"

/** Texto sin acentos ni mayúsculas, para que «atlantida» encuentre «Atlántida» (misma regla del buscador de Bitácora). */
const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
function coincidencia(_valor: string, busqueda: string, palabras?: string[]) {
  const texto = normalizar((palabras ?? []).join(" "))
  return busqueda.trim() === "" || normalizar(busqueda).split(/\s+/).every((parte) => texto.includes(parte)) ? 1 : 0
}

/**
 * Encabezado de los menús laterales: el logo y el selector de juntas. Solo el superadministrador ve además la entrada
 * «Administración general» (flujos de toda la plataforma, fuera de cualquier junta); desde allí se vuelve a una junta
 * con el mismo selector.
 */
export function SelectorJuntas() {
  const auth = useAuth()
  const { isMobile } = useSidebar()
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const pendientes = useSolicitudesPendientes()
  const cantidad = pendientes ? (pendientes > 99 ? "99+" : String(pendientes)) : null
  const textoPendientes = pendientes ? `${pendientes} ${pendientes === 1 ? "solicitud de registro pendiente" : "solicitudes de registro pendientes"}` : ""
  const ir = (ruta: string) => { setAbierto(false); void navigate(ruta) }
  const superadmin = Boolean(auth.session?.user.superadmin)
  const actual = auth.juntas.find((j) => j.id === auth.juntaId)
  const [refNombre, nombreCortado] = useCortado<HTMLSpanElement>(actual?.name)
  const Icono = DropletIcon
  return (
    <SidebarMenu>
      <SidebarMenuItem><SidebarMenuButton asChild><Link to="/juntas"><LogoWater7 className="size-5" /><span className="text-base font-semibold">Water Seven</span></Link></SidebarMenuButton></SidebarMenuItem>
      <SidebarMenuItem>
        <Popover open={abierto} onOpenChange={setAbierto}>
          {/* El nombre largo de la junta actual se lee completo al pasar el cursor o enfocar el selector. */}
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <SidebarMenuButton size="lg" aria-label="Cambiar de junta" aria-describedby={pendientes ? "pendientes-selector" : undefined}>
                  <Icono /><span ref={refNombre} className="flex-1 truncate">{actual?.name ?? "Seleccionar junta"}</span>{cantidad && <Badge aria-hidden="true" className="h-5 min-w-5 justify-center px-1.5">{cantidad}</Badge>}{pendientes ? <span id="pendientes-selector" className="sr-only">{textoPendientes}</span> : null}<ChevronsUpDownIcon />
                </SidebarMenuButton>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent side={isMobile ? "bottom" : "right"} hidden={!nombreCortado || abierto}>{actual?.name}</TooltipContent>
          </Tooltip>
          <PopoverContent side={isMobile ? "bottom" : "right"} align="start" className="w-72 p-0">
            <Command filter={coincidencia}>
              <CommandInput placeholder="Buscar junta…" aria-label="Buscar junta" />
              <CommandList className="max-h-64">
                <CommandEmpty>No hay juntas con ese nombre.</CommandEmpty>
                {superadmin && (
                  <CommandGroup heading="Toda la plataforma">
                    <CommandItem value="administracion-general" keywords={["Administración general"]} onSelect={() => { ir("/admin/solicitudes-registro") }}><ShieldCheckIcon />Administración general{cantidad && <Badge className="ml-auto" aria-hidden="true">{cantidad}</Badge>}</CommandItem>
                  </CommandGroup>
                )}
                <CommandGroup heading="Cambiar de junta">
                  {auth.juntas.map((j) => (
                    <CommandItem key={j.id} value={`junta-${j.id}`} keywords={[j.name]} disabled={!j.active} data-checked={j.id === auth.juntaId}
                      onSelect={() => { auth.selectJunta(j.id); setAbierto(false) }}>
                      <span className="line-clamp-2 break-words">{j.name}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem value="ver-mis-juntas" keywords={["Ver mis juntas"]} onSelect={() => { ir("/juntas") }}>Ver mis juntas</CommandItem>
              </CommandGroup>
            </Command>
          </PopoverContent>
        </Popover>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
