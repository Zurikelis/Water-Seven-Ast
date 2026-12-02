import { CargandoLista } from "@/components/estados-carga"
import { useState } from "react"
import { useNavigate } from "react-router"
import { SearchXIcon, ArrowDownAZIcon, LayoutGridIcon, ListIcon, ArrowRightIcon, DropletIcon, EllipsisVerticalIcon, PlusIcon, SearchIcon, SlidersHorizontalIcon, PencilIcon, PowerIcon, ShieldCheckIcon } from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { GridPattern } from "@/components/ui/grid-pattern"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { avisarError, avisarExito } from "@/lib/avisar"
import { EstadoVacio } from "@/components/estado-vacio"
import { JuntasNavbar } from "@/components/juntas-navbar"
import { MenuAdministracion } from "@/components/menu-administracion"
import { JuntaDrawer } from "@/components/junta-drawer"
import { api, jsonBody } from "@/lib/api"
import { TituloModulo } from "@/components/ayuda-tutorial"

export default function JuntasPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState("")
  const [vista, setVista] = useState<"tarjetas" | "filas">(() => { try { return localStorage.getItem("vista-juntas") === "filas" ? "filas" : "tarjetas" } catch { return "tarjetas" } })
  const cambiarVista = (v: "tarjetas" | "filas") => { setVista(v); try { localStorage.setItem("vista-juntas", v) } catch { /* sin almacenamiento: solo en esta sesión */ } }
  const [orden, setOrden] = useState<"az" | "za">("az")
  const [estadoF, setEstadoF] = useState<"todas" | "activas" | "inactivas">("todas")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const setMessage=(texto:string|null)=>{if(texto)avisarExito(texto)}
  const [editor,setEditor]=useState<{id:number|null;modo:"datos"|"configuracion"}|null>(null)
  const root=Boolean(auth.session?.user.superadmin)
  async function cambiarEstado(id:number,activa:boolean){
    if(busy)return
    setBusy(true);setError(null);setMessage(null)
    try{await api(`/juntas/${id}/estado`,{method:"PATCH",body:jsonBody({activa})});auth.reloadJuntas();setMessage("Estado de junta actualizado")}
    catch(reason){avisarError("No se pudo cambiar el estado de la junta",reason)}finally{setBusy(false)}
  }
  const visibles = auth.juntas
    .filter((j) => j.name.toLowerCase().includes(search.toLowerCase()) && (estadoF === "todas" || (estadoF === "activas") === j.active))
    .sort((a, b) => (orden === "za" ? b.name.localeCompare(a.name, "es") : a.name.localeCompare(b.name, "es")))
  const entrar = (id: number) => {
    auth.selectJunta(id)
    const canReadUsers = auth.session?.user.superadmin || auth.session?.juntas.find((j) => j.id === id)?.permissions.includes("usuarios.ver")
    navigate(`${canReadUsers ? "/usuarios" : "/mi-perfil"}?junta=${id}`)
  }
  const menuDe = (junta: (typeof auth.juntas)[number], puedeEditar: boolean | undefined, hayMenu: boolean | undefined) => hayMenu ? <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="relative z-10 -mt-1.5 -mr-2" disabled={busy} aria-label={`Opciones de ${junta.name}`}><EllipsisVerticalIcon /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                  {puedeEditar && <><DropdownMenuItem onSelect={()=>{setMessage(null);setEditor({id:junta.id,modo:"datos"})}}><PencilIcon />Editar datos</DropdownMenuItem>
                  <DropdownMenuItem onSelect={()=>{setMessage(null);setEditor({id:junta.id,modo:"configuracion"})}}><SlidersHorizontalIcon />Configurar</DropdownMenuItem></>}
                  {puedeEditar && root && <DropdownMenuSeparator />}
                  {root && <DropdownMenuItem disabled={junta.id===auth.session?.user.juntaId} variant={junta.active ? "destructive" : "default"} onSelect={()=>void cambiarEstado(junta.id,!junta.active)}><PowerIcon />{junta.active?"Desactivar":"Activar"} junta</DropdownMenuItem>}
                </DropdownMenuContent></DropdownMenu> : null
  return <div className="relative isolate min-h-svh overflow-hidden bg-background">
    {/* Cuadrícula decorativa: se desvanece en diagonal y solo se alcanza a ver en la esquina inferior izquierda. */}
    <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 -z-10 h-[38rem] w-[min(60rem,100%)] [mask-image:linear-gradient(to_top_right,black_0%,transparent_62%)]">
      <GridPattern squares={[[1, 14], [3, 12], [2, 10], [5, 13], [6, 9], [8, 11], [4, 7], [9, 14], [11, 12], [7, 6]]} />
    </div>
    <JuntasNavbar onError={setError} />
    <MenuAdministracion />
    <div className={root ? "lg:pl-64" : undefined}>
    <main className="relative mx-auto min-h-[calc(100svh-4.5rem)] flex w-[min(100%,calc(30vw+44.8rem))] flex-col gap-8 px-[0.84rem] py-10">
      {/* Líneas verticales que se desvanecen hacia abajo. */}
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 -z-10 w-px bg-border [mask-image:linear-gradient(to_bottom,transparent_0%,black_22%,black_55%,transparent_95%)]" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-px bg-border [mask-image:linear-gradient(to_bottom,transparent_0%,black_22%,black_55%,transparent_95%)]" />
      <div className="space-y-2">{root ? <TituloModulo modulo="nueva-junta" className="text-3xl font-semibold tracking-tight">Mis juntas</TituloModulo> : <h1 className="text-3xl font-semibold tracking-tight">Mis juntas</h1>}<p className="text-muted-foreground">{root ? "Administra todas las juntas de la plataforma: créalas, edítalas, configúralas, desactívalas o entra a una para ver su administración (usuarios, invitaciones, roles, configuración, catálogos, calendario y bitácora)." : "Selecciona la junta con la que vas a trabajar."}</p></div>
      {/* Banda de filtrado: rayado diagonal, bordes superior e inferior a todo el ancho y laterales del contenido. */}
      <div role="search" aria-label="Filtrar juntas" className="relative left-1/2 w-screen -translate-x-1/2 border-y bg-[repeating-linear-gradient(135deg,transparent_0_5px,color-mix(in_oklab,var(--foreground)_4%,transparent)_5px_6px)]">
        <div className="mx-auto flex w-[min(100%,calc(30vw+44.8rem))] flex-wrap items-center gap-x-3 gap-y-2 px-[0.84rem] py-3">
          <InputGroup className="min-w-56 flex-1 bg-background sm:max-w-xs"><InputGroupAddon><SearchIcon /></InputGroupAddon><InputGroupInput aria-label="Buscar junta" placeholder="Buscar junta" value={search} onChange={(event) => setSearch(event.target.value)} /></InputGroup>
          <label htmlFor="orden-juntas" className="text-xs text-muted-foreground">Orden</label>
          <Select value={orden} onValueChange={(v) => setOrden(v as "az" | "za")}><SelectTrigger id="orden-juntas" className="w-36 bg-background"><ArrowDownAZIcon className="size-4" aria-hidden="true" /><SelectValue /></SelectTrigger><SelectContent><SelectItem value="az">Nombre A–Z</SelectItem><SelectItem value="za">Nombre Z–A</SelectItem></SelectContent></Select>
          <label htmlFor="estado-juntas" className="text-xs text-muted-foreground">Estado</label>
          <Select value={estadoF} onValueChange={(v) => setEstadoF(v as "todas" | "activas" | "inactivas")}><SelectTrigger id="estado-juntas" className="w-32 bg-background"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas</SelectItem><SelectItem value="activas">Activas</SelectItem><SelectItem value="inactivas">Inactivas</SelectItem></SelectContent></Select>
          <ToggleGroup type="single" variant="outline" value={vista} onValueChange={(v) => { if (v) cambiarVista(v as "tarjetas" | "filas") }} aria-label="Tipo de vista" className="ml-auto bg-background">
            <ToggleGroupItem value="tarjetas" aria-label="Vista de tarjetas"><LayoutGridIcon /></ToggleGroupItem>
            <ToggleGroupItem value="filas" aria-label="Vista de filas"><ListIcon /></ToggleGroupItem>
          </ToggleGroup>
          {root && <Button onClick={()=>{setMessage(null);setEditor({id:null,modo:"datos"})}}><PlusIcon />Nueva junta</Button>}
        </div>
      </div>
      {(error || auth.error) && <p role="alert" className="text-destructive">{error || auth.error}</p>}
      {auth.error && <Button onClick={auth.reloadJuntas}>Reintentar</Button>}
      {auth.contextLoading ? <CargandoLista nombre="juntas" /> : vista === "filas" ? <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">Juntas <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{visibles.length}</span></div>
        <div aria-hidden="true" className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_7rem_8rem_2.5rem] items-center gap-4 border-b px-4 py-2 text-sm text-muted-foreground md:grid"><span>Junta</span><span>Tu rol</span><span>Estado</span><span>Acceso</span><span /></div>
        <ul role="list">{visibles.map((junta) => {
          const acceso = auth.session?.juntas.find((j) => j.id === junta.id)
          const puedeEditar = junta.active && (root || acceso?.permissions.includes("juntas.editar"))
          const hayMenu = puedeEditar || root
          const roles = root ? "Superadministrador" : acceso?.roles.map((role) => role.name).join(", ")
          return <li key={junta.id} className={`group/fila relative grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-4 gap-y-1 border-b px-4 py-3 transition-colors last:border-b-0 md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_7rem_8rem_2.5rem] ${junta.active ? "hover:bg-primary/5" : "opacity-70"}`}>
            <div className="flex min-w-0 items-center gap-3"><span className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${junta.active ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}><DropletIcon className="size-5 fill-current opacity-80" aria-hidden="true" /></span><div className="min-w-0"><p className="truncate font-medium">{junta.name}</p><p className="text-xs text-muted-foreground">Junta #{junta.id}</p></div></div>
            <p className="col-span-2 flex min-w-0 items-center gap-1.5 truncate text-sm text-muted-foreground md:col-span-1"><ShieldCheckIcon className="size-3.5 shrink-0" aria-hidden="true" />{roles || "Sin roles asignados"}</p>
            <p className="flex items-center gap-1.5 text-sm"><span className={`size-2 rounded-full ${junta.active ? "bg-primary" : "bg-muted-foreground"}`} aria-hidden="true" />{junta.active ? "Activa" : "Inactiva"}</p>
            <p aria-hidden="true" className={`flex items-center gap-1 text-sm font-medium ${junta.active ? "text-primary" : "text-muted-foreground"}`}>{junta.active ? "Entrar" : "Inactiva"}{junta.active && <ArrowRightIcon className="size-4 transition-transform group-hover/fila:translate-x-0.5" />}</p>
            <div className="relative z-10 row-start-1 col-start-2 justify-self-end md:row-start-auto md:col-start-auto">{menuDe(junta, puedeEditar, hayMenu)}</div>
            <button type="button" aria-label={`Entrar a ${junta.name}`} disabled={!junta.active} className="absolute inset-0 z-0 outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 enabled:cursor-pointer disabled:cursor-not-allowed" onClick={() => entrar(junta.id)} />
          </li>
        })}</ul>
      </div> : <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{visibles.map((junta) => {
        const acceso = auth.session?.juntas.find((j) => j.id === junta.id)
        const puedeEditar = junta.active && (root || acceso?.permissions.includes("juntas.editar"))
        const hayMenu = puedeEditar || root
        const roles = root ? "Superadministrador" : acceso?.roles.map((role) => role.name).join(", ")
        return <Card key={junta.id} className={`group/junta relative gap-0 overflow-hidden py-0 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${junta.active ? "bg-gradient-to-br from-primary/[0.07] via-card to-card hover:border-primary/40" : "bg-card/60"}`}>
          {/* Gota decorativa de fondo: grande, inclinada y translúcida; el Card recorta lo que sobra. */}
          <DropletIcon aria-hidden="true" strokeWidth={1.25} className={`pointer-events-none absolute -right-10 -bottom-12 size-56 rotate-[24deg] fill-current transition-transform duration-500 group-hover/junta:rotate-[14deg] group-hover/junta:scale-110 ${junta.active ? "text-primary opacity-[0.10]" : "text-muted-foreground opacity-[0.07]"}`} />
          <CardContent className="relative flex min-h-52 flex-col justify-between gap-6 p-5">
            <div className="flex items-start justify-between gap-3">
              <Badge variant={junta.active ? "default" : "secondary"} className="gap-1.5"><span className={`size-1.5 rounded-full ${junta.active ? "bg-primary-foreground" : "bg-muted-foreground"}`} aria-hidden="true" />{junta.active ? "Activa" : "Inactiva"}</Badge>
              {menuDe(junta, puedeEditar, hayMenu)}
            </div>
            <div className="space-y-1">
              <h2 className="text-2xl leading-tight font-semibold tracking-tight">{junta.name}</h2>
              <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground"><ShieldCheckIcon className="size-3.5 shrink-0" aria-hidden="true" />{roles || "Sin roles asignados"}</p>
            </div>
            <p className={`flex items-center justify-between border-t pt-3 text-sm font-medium ${junta.active ? "text-primary" : "text-muted-foreground"}`} aria-hidden="true">{junta.active ? "Entrar a esta junta" : "Junta inactiva"}{junta.active && <ArrowRightIcon className="size-4 transition-transform group-hover/junta:translate-x-1" />}</p>
            <button type="button" aria-label={`Entrar a ${junta.name}`} disabled={!junta.active} className="absolute inset-0 z-0 rounded-[inherit] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 enabled:cursor-pointer disabled:cursor-not-allowed" onClick={() => entrar(junta.id)} />
          </CardContent>
        </Card>
      })}</div>}
      {!auth.contextLoading && !auth.error && auth.juntas.length === 0 && <EstadoVacio icono={DropletIcon} titulo="Aún no tienes juntas asignadas" descripcion="Consulta a un administrador para que te asigne una junta activa." />}
      {!auth.contextLoading && auth.juntas.length > 0 && visibles.length === 0 && <EstadoVacio icono={SearchXIcon} titulo="Ninguna junta coincide" descripcion="Prueba con otra búsqueda o quita los filtros." accion={<Button variant="outline" onClick={() => { setSearch(""); setEstadoF("todas") }}>Limpiar filtros</Button>} />}
      {editor && <JuntaDrawer key={`${editor.id}:${editor.modo}`} open onOpenChange={open=>{if(!open)setEditor(null)}} juntaId={editor.id} modo={editor.modo} onSaved={()=>{auth.reloadJuntas();setMessage(editor.id?"Cambios guardados":"Junta creada")}}/>}
    </main></div>
  </div>
}
