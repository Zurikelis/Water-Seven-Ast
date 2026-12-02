import { CargandoTabla } from "@/components/estados-carga"
import { useState } from "react"
import { SearchXIcon, ArrowDownAZIcon, CircleCheckIcon, CircleOffIcon, LayoutGridIcon, ListIcon, PencilIcon, PlusIcon, SearchIcon, ShieldCheckIcon, ShieldIcon } from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { useRoles } from "@/components/roles-provider"
import { avisarExito } from "@/lib/avisar"
import { EstadoVacio } from "@/components/estado-vacio"
import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable, tarjetaClicable } from "@/lib/fila-clicable"
import { RolDrawer } from "@/components/rol-drawer"
import { ReporteRoles } from "@/components/reportes/reporte-roles"
import { EncabezadoOrdenable, type SentidoOrden } from "@/components/tabla/encabezado-ordenable"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { ApiRole } from "@/lib/api"
import type { ConfigRoles, OrdenRoles } from "@/lib/reportes/roles"
import { TituloModulo } from "@/components/ayuda-tutorial"

type ClaveOrden = "name" | "active"
const SIN_ADMIN = "Sin administración de usuarios"

export default function RolesPermisosPage(){
 const auth=useAuth();const store=useRoles()
 // Los roles son de cada junta: esta pantalla muestra siempre los de la junta activa.
 const juntaId=auth.juntaId
 const [editor,setEditor]=useState<{role:ApiRole|null;juntaId:number|null}|null>(null)
 const [reporteAbierto,setReporteAbierto]=useState(false)
 const setMessage=(texto:string|null)=>{if(texto)avisarExito(texto)}
 const [search,setSearch]=useState("")
 const [estado,setEstado]=useState<"todos"|"activos"|"inactivos">("todos")
 const [capacidad,setCapacidad]=useState<"todas"|"con"|"sin">("todas")
 const [orden,setOrden]=useState<{clave:ClaveOrden;sentido:SentidoOrden}|null>(null)
 const [vista,setVista]=useState<"tarjetas"|"filas">(()=>{try{return localStorage.getItem("vista-roles")==="tarjetas"?"tarjetas":"filas"}catch{return"filas"}})
 const cambiarVista=(v:"tarjetas"|"filas")=>{setVista(v);try{localStorage.setItem("vista-roles",v)}catch{/* sin almacenamiento: solo en esta sesión */}}
 const roles=store.roles.filter(role=>role.juntaId===juntaId)
  const manager=Boolean(auth.session?.user.superadmin)||auth.can("roles.crear")
 const filtro=search.trim().toLowerCase()
 const visibles=roles
  .filter(r=>(!filtro||[r.name,r.description??""].some(v=>v.toLowerCase().includes(filtro)))&&(estado==="todos"||(estado==="activos")===r.active)&&(capacidad==="todas"||(capacidad==="con")===(r.permissions.length>0)))
  .sort((a,b)=>{if(!orden)return 0;const r=orden.clave==="active"?Number(a.active)-Number(b.active):a[orden.clave].localeCompare(b[orden.clave],"es");return orden.sentido==="asc"?r:-r})
 const limpiarFiltros=()=>{setSearch("");setEstado("todos");setCapacidad("todas")}
 const sentidoDe=(c:ClaveOrden)=>orden?.clave===c?orden.sentido:null
 const alternar=(c:ClaveOrden)=>setOrden(a=>a?.clave!==c?{clave:c,sentido:"asc"}:a.sentido==="asc"?{clave:c,sentido:"desc"}:null)
 const MAX_CAPACIDADES=4
 const capacidades=(role:ApiRole)=>{
  if(!role.permissions.length)return <span className="text-sm text-muted-foreground">{SIN_ADMIN}</span>
  const resto=role.permissions.slice(MAX_CAPACIDADES)
  return <>{role.permissions.slice(0,MAX_CAPACIDADES).map(p=><Badge key={p} variant="outline">{p}</Badge>)}{resto.length>0&&<Badge variant="outline" title={`Y ${resto.length} más: ${resto.join(", ")}`} aria-label={`Y ${resto.length} capacidades más: ${resto.join(", ")}`}>…</Badge>}</>
 }
 const estadoBadge=(role:ApiRole)=><Badge variant={role.active?"default":"secondary"} className="gap-1">{role.active?<CircleCheckIcon aria-hidden="true" />:<CircleOffIcon aria-hidden="true" />}{role.active?"Activo":"Inactivo"}</Badge>
 const editar=(role:ApiRole)=><AccionesFila nombre={`el rol ${role.name}`} acciones={[{etiqueta:"Editar rol",icono:PencilIcon,onSelect:()=>setEditor({role,juntaId})}]} />
 const abrirRol=(role:ApiRole)=>setEditor({role,juntaId})
 return <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
  <div className="space-y-1 pt-1"><TituloModulo modulo="roles">Roles y permisos</TituloModulo><p className="max-w-3xl text-sm text-muted-foreground">Cada junta tiene sus propios roles y permisos. Los permisos se asignan a cada rol.</p></div>
  {/* Banda de filtrado con rayado, igual que en juntas y miembros. */}
  <div role="search" aria-label="Filtrar roles" className="-mx-4 border-y bg-[repeating-linear-gradient(135deg,transparent_0_5px,color-mix(in_oklab,var(--foreground)_4%,transparent)_5px_6px)] lg:-mx-6">
   <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 lg:px-6">
    <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs"><InputGroupAddon><SearchIcon /></InputGroupAddon><InputGroupInput aria-label="Buscar roles" placeholder="Buscar rol o código" value={search} onChange={e=>setSearch(e.target.value)} /></InputGroup>
    <label htmlFor="orden-roles" className="text-xs text-muted-foreground">Orden</label>
    <Select value={orden?`${orden.clave}-${orden.sentido}`:"defecto"} onValueChange={v=>{if(v==="defecto")setOrden(null);else{const [clave,sentido]=v.split("-");setOrden({clave:clave as ClaveOrden,sentido:sentido as SentidoOrden})}}}>
     <SelectTrigger id="orden-roles" className="w-44 bg-background"><ArrowDownAZIcon className="size-4" aria-hidden="true" /><SelectValue /></SelectTrigger>
     <SelectContent><SelectItem value="defecto">Orden del servidor</SelectItem><SelectItem value="name-asc">Nombre A–Z</SelectItem><SelectItem value="name-desc">Nombre Z–A</SelectItem><SelectItem value="active-desc">Activos primero</SelectItem></SelectContent>
    </Select>
    <label htmlFor="estado-roles" className="text-xs text-muted-foreground">Estado</label>
    <Select value={estado} onValueChange={v=>setEstado(v as typeof estado)}>
     <SelectTrigger id="estado-roles" className="w-40 bg-background"><SelectValue /></SelectTrigger>
     <SelectContent><SelectItem value="todos">Todos ({roles.length})</SelectItem><SelectItem value="activos">Activos ({roles.filter(r=>r.active).length})</SelectItem><SelectItem value="inactivos">Inactivos ({roles.filter(r=>!r.active).length})</SelectItem></SelectContent>
    </Select>
    <label htmlFor="capacidad-roles" className="text-xs text-muted-foreground">Capacidades</label>
    <Select value={capacidad} onValueChange={v=>setCapacidad(v as typeof capacidad)}>
     <SelectTrigger id="capacidad-roles" className="w-52 bg-background"><SelectValue /></SelectTrigger>
     <SelectContent><SelectItem value="todas">Todas</SelectItem><SelectItem value="con">Con administración</SelectItem><SelectItem value="sin">{SIN_ADMIN}</SelectItem></SelectContent>
    </Select>
    <div className="ml-auto flex items-center gap-2">
     <ToggleGroup type="single" variant="outline" value={vista} onValueChange={v=>{if(v)cambiarVista(v as "tarjetas"|"filas")}} aria-label="Tipo de vista" className="bg-background">
      <ToggleGroupItem value="tarjetas" aria-label="Vista de tarjetas"><LayoutGridIcon /></ToggleGroupItem>
      <ToggleGroupItem value="filas" aria-label="Vista de filas"><ListIcon /></ToggleGroupItem>
     </ToggleGroup>
     {Boolean(auth.session?.user.superadmin)&&auth.can("roles.ver")&&<Button variant="outline" disabled={!juntaId} onClick={()=>setReporteAbierto(true)}>Reportes</Button>}
     {manager&&<Button disabled={!juntaId||store.loading} onClick={()=>setEditor({role:null,juntaId})}><PlusIcon />Nuevo rol</Button>}
    </div>
   </div>
  </div>
  {store.error&&<div role="alert"><p>{store.error}</p><Button onClick={store.reload}>Reintentar</Button></div>}
  {store.loading?<CargandoTabla nombre="roles" columnas={5} />:visibles.length===0?<EstadoVacio icono={SearchXIcon} titulo="No se encontraron roles" descripcion="Prueba con otra búsqueda o cambia los filtros." accion={<Button variant="outline" onClick={limpiarFiltros}>Limpiar filtros</Button>} />:vista==="tarjetas"?(visibles.length?<div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{visibles.map(role=><Card key={role.id} {...tarjetaClicable(()=>abrirRol(role))} className={`cursor-pointer group/rol relative gap-0 overflow-hidden py-0 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${role.active?"bg-gradient-to-br from-primary/[0.07] via-card to-card hover:border-primary/40":"bg-card/60 opacity-80"}`}>
    <ShieldIcon aria-hidden="true" strokeWidth={1.25} className={`pointer-events-none absolute -right-8 -bottom-10 size-48 rotate-[18deg] fill-current transition-transform duration-500 group-hover/rol:rotate-[10deg] group-hover/rol:scale-110 ${role.active?"text-primary opacity-[0.09]":"text-muted-foreground opacity-[0.06]"}`} />
    <CardContent className="relative flex min-h-48 flex-col justify-between gap-5 p-5">
     <div className="flex items-start justify-between gap-3">{estadoBadge(role)}{editar(role)&&<div className="-mt-1.5 -mr-2">{editar(role)}</div>}</div>
     <div className="space-y-1"><h2 className="text-lg leading-tight font-semibold tracking-tight">{role.name}</h2><p className="line-clamp-2 text-sm text-muted-foreground">{role.description}</p></div>
     <div className="flex flex-wrap items-center gap-1 border-t pt-3"><ShieldCheckIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />{capacidades(role)}</div>
    </CardContent>
   </Card>)}</div>:<EstadoVacio icono={SearchXIcon} titulo="No se encontraron roles" descripcion="Prueba con otra búsqueda o cambia los filtros." accion={<Button variant="outline" onClick={limpiarFiltros}>Limpiar filtros</Button>} />):<div className="overflow-hidden rounded-xl border bg-card">
    <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">Roles <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{visibles.length}</span></div>
    <Table><TableHeader><TableRow>
     <EncabezadoOrdenable etiqueta="Rol" sentido={sentidoDe("name")} onOrdenar={()=>alternar("name")} />
     <TableHead>Capacidades</TableHead>
     <EncabezadoOrdenable etiqueta="Estado" sentido={sentidoDe("active")} onOrdenar={()=>alternar("active")} />
     <TableHead>Acciones</TableHead></TableRow></TableHeader><TableBody>
     {visibles.map(role=><TableRow key={role.id} {...filaClicable(()=>abrirRol(role))}><TableCell><p className="font-medium">{role.name}</p><p className="text-sm text-muted-foreground">{role.description}</p></TableCell><TableCell><div className="flex flex-wrap gap-1">{capacidades(role)}</div></TableCell><TableCell>{estadoBadge(role)}</TableCell><TableCell>{editar(role)}</TableCell></TableRow>)}
    </TableBody></Table></div>}
  {editor&&editor.juntaId===juntaId&&juntaId&&<RolDrawer open onOpenChange={open=>{if(!open)setEditor(null)}} rol={editor.role} juntaId={juntaId} onSaved={()=>{setMessage("Rol guardado");store.reload()}} />}
  {reporteAbierto&&juntaId&&<ReporteRoles
   open
   onOpenChange={setReporteAbierto}
   inicial={{
    busqueda:search,
    estado,
    capacidad,
    orden:(orden?orden.clave==="active"?"active-desc":`name-${orden.sentido}`:"defecto") as OrdenRoles,
   } satisfies Partial<ConfigRoles>}
   juntaId={juntaId}
   juntaNombre={auth.juntas.find(j=>j.id===juntaId)?.name??"Junta seleccionada"}
   roles={roles}
   cargando={store.loading}
   error={store.error}
   onReintentar={store.reload}
  />}
 </div>
}
