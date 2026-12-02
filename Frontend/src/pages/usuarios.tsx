import { CargandoInvitaciones, CargandoTabla } from "@/components/estados-carga"
import { lazy, Suspense, useState } from "react"
import { Link, useLocation } from "react-router"
import { MailPlusIcon, SearchXIcon, ArrowDownAZIcon, LayoutGridIcon, ListIcon, ChevronLeftIcon, ChevronRightIcon, CircleCheckIcon, CircleOffIcon, SearchIcon, PencilIcon, PowerIcon, ShieldCheckIcon, UserIcon, FileTextIcon } from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { useRoles } from "@/components/roles-provider"
import { UsuarioDrawer, type UserEditMode, type UserRow } from "@/components/usuario-drawer"
import { ReporteUsuarios } from "@/components/reportes/reporte-usuarios"
import { FotoUsuarioAvatar } from "@/components/foto-perfil"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { avisarError, avisarExito } from "@/lib/avisar"
import { EstadoVacio } from "@/components/estado-vacio"
import { EncabezadoOrdenable, type SentidoOrden } from "@/components/tabla/encabezado-ordenable"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Card, CardContent } from "@/components/ui/card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { AccionesFila, type AccionFila } from "@/components/acciones-fila"
import { UsuarioDetalle } from "@/components/usuario-detalle"
import { useApiResource } from "@/hooks/use-api-resource"
import { filaClicable, tarjetaClicable } from "@/lib/fila-clicable"
import { api, jsonBody } from "@/lib/api"
import type { OrdenUsuarios } from "@/lib/reportes/usuarios"
import { TituloModulo } from "@/components/ayuda-tutorial"

const InvitacionesPanel = lazy(() => import("@/components/invitaciones-panel").then((m) => ({ default: m.InvitacionesPanel })))

type EstadoTab = "todos" | "activos" | "inactivos"
type ClaveOrden = "name" | "username" | "active"

// Cada vista es una ruta del submenú «Usuarios»; `key` reinicia búsqueda, filtros y paginación al cambiar de una a otra.
export default function UsuariosPage() {
  const { pathname } = useLocation()
  return <UsuariosVista key={pathname} vista={pathname.endsWith("/invitaciones") ? "invitaciones" : pathname.endsWith("/cuentas") ? "global" : "members"} />
}

function UsuariosVista({ vista }: { vista: "members" | "invitaciones" | "global" }) {
  const auth = useAuth()
  const roles = useRoles()
  const root = Boolean(auth.session?.user.superadmin)
  const [search, setSearch] = useState("")
  const [paging, setPaging] = useState({ key: "", offset: 0 })
  const [editor, setEditor] = useState<{ row: UserRow | null; mode: UserEditMode; juntaId: number | null } | null>(null)
  const [estadoTab, setEstadoTab] = useState<EstadoTab>("todos")
  const [rolFiltro, setRolFiltro] = useState("todos")
  const [orden, setOrden] = useState<{ clave: ClaveOrden; sentido: SentidoOrden } | null>(null)
  const [reporteAbierto, setReporteAbierto] = useState(false)
  const [claveReporte, setClaveReporte] = useState(0)
  const setMessage = (texto: string | null) => { if (texto) avisarExito(texto) }
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const canAssign = Boolean(auth.juntaId && auth.can("usuarios.asignar_roles") && auth.can("roles.ver"))
  const view = vista
  const invitaciones = view === "invitaciones"
  const globalView = root && view === "global"
  const contextKey = `${auth.identityKey}:${auth.juntaId}:${globalView}`
  const offset = paging.key === contextKey ? paging.offset : 0
  const path = invitaciones ? null : globalView ? `/usuarios?limit=25&offset=${offset}` : auth.juntaId ? `/juntas/${auth.juntaId}/usuarios?limit=25&offset=${offset}` : null
  const resource = useApiResource<UserRow[]>(path, auth.identityKey)
  const rows = resource.data ?? []
  const filter = search.toLowerCase()
  const filtered = rows.filter((row) => [row.name, row.email, row.username].some((value) => value.toLowerCase().includes(filter)))
  const conteo = { todos: rows.length, activos: rows.filter((row) => row.active).length, inactivos: rows.filter((row) => !row.active).length }
  const visibles = filtered
    .filter((row) => (estadoTab === "todos" || (estadoTab === "activos") === row.active) && (globalView || rolFiltro === "todos" || row.roleIds?.includes(Number(rolFiltro))))
    .sort((a, b) => {
      if (!orden) return 0
      const r = orden.clave === "active" ? Number(a.active) - Number(b.active) : a[orden.clave].localeCompare(b[orden.clave], "es")
      return orden.sentido === "asc" ? r : -r
    })
  const sentidoDe = (clave: ClaveOrden) => (orden?.clave === clave ? orden.sentido : null)
  const alternar = (clave: ClaveOrden) => setOrden((actual) => (actual?.clave !== clave ? { clave, sentido: "asc" } : actual.sentido === "asc" ? { clave, sentido: "desc" } : null))
  const assignable = roles.allowedRoles.filter((role) => role.active && role.code !== "superadmin")
  const open = (mode: UserEditMode, row: UserRow | null = null) => { setEditor({ row, mode, juntaId: auth.juntaId }); setError(null) }
  const reload = () => { resource.reload(); roles.reload() }
  const toggleAccountState = async (row: UserRow) => {
    const juntaId = auth.juntaId
    if (!juntaId || busy || !window.confirm(`${row.active ? "Desactivar" : "Activar"} el acceso de ${row.username} en esta junta?`)) return
    setBusy(true); setError(null); setMessage(null)
    try { await api(`/juntas/${juntaId}/usuarios/${row.id}/estado`, { method: "PATCH", body: jsonBody({ active: !row.active }) }); setMessage("Estado de cuenta actualizado"); resource.reload() }
    catch (reason) { avisarError("No se pudo cambiar el acceso", reason) } finally { setBusy(false) }
  }
  /** Nombra o retira a un superadministrador: añade o quita su rol `superadmin` sin tocar el resto de sus roles (el servidor reemplaza el conjunto). */
  const cambiarSuperadmin = async (row: UserRow, otorgar: boolean) => {
    const rolRaiz = roles.superadminRoles.find((role) => role.juntaId === row.juntaId && role.active)
    if (!rolRaiz) { avisarError("No se pudo cambiar la superadministración", new Error("La junta de esta cuenta no tiene un rol de superadministrador activo. Pide al DBA que lo cree.")); return }
    if (busy || !window.confirm(otorgar ? `¿Nombrar a ${row.username} superadministrador de toda la plataforma?` : `¿Quitar la superadministración a ${row.username}?`)) return
    setBusy(true); setError(null); setMessage(null)
    try {
      const actual = await api<UserRow>(`/juntas/${row.juntaId}/usuarios/${row.id}`)
      const previos = actual.roleIds ?? []
      const roleIds = otorgar ? [...new Set([...previos, rolRaiz.id])] : previos.filter((id) => id !== rolRaiz.id)
      await api(`/juntas/${row.juntaId}/usuarios/${row.id}/roles`, { method: "PUT", body: jsonBody({ roleIds }) })
      setMessage(otorgar ? "Superadministración otorgada. La persona deberá iniciar sesión de nuevo." : "Superadministración retirada")
      resource.reload()
    } catch (reason) { avisarError("No se pudo cambiar la superadministración", reason) } finally { setBusy(false) }
  }
  const [vistaLista, setVistaLista] = useState<"tarjetas" | "filas">(() => { try { return localStorage.getItem("vista-miembros") === "tarjetas" ? "tarjetas" : "filas" } catch { return "filas" } })
  const cambiarVista = (v: "tarjetas" | "filas") => { setVistaLista(v); try { localStorage.setItem("vista-miembros", v) } catch { /* sin almacenamiento: solo en esta sesión */ } }
  const limpiarFiltros = () => { setSearch(""); setEstadoTab("todos"); setRolFiltro("todos") }
  const abrirReporte = () => { setClaveReporte((actual) => actual + 1); setReporteAbierto(true) }
  const rolesDe = (row: UserRow) => globalView ? <Badge variant="outline" className="gap-1">{row.superadmin ? <ShieldCheckIcon aria-hidden="true" /> : <UserIcon aria-hidden="true" />}{row.superadmin ? "Superadministrador" : "Usuario"}</Badge> : row.roleIds?.map((id) => <Badge key={id} variant="outline">{roles.roles.find((role) => role.id === id)?.name ?? `Rol #${id}`}</Badge>)
  /** Acciones disponibles para una cuenta según quién consulta; las usan el menú de la fila y la ficha de detalle. */
  const accionesDe = (row: UserRow): AccionFila[] => {
    const own = row.id === auth.session?.user.id
    const editable = root || (!own && !row.superadmin)
    if (globalView) return [
      { etiqueta: "Editar cuenta", icono: PencilIcon, onSelect: () => open("account", row) },
      ...(row.superadmin
        ? own ? [] : [{ etiqueta: "Quitar superadministración", icono: ShieldCheckIcon, destructiva: true, separada: true, onSelect: () => { void cambiarSuperadmin(row, false) } }]
        : [{ etiqueta: "Hacer superadministrador", icono: ShieldCheckIcon, separada: true, onSelect: () => { void cambiarSuperadmin(row, true) } }]),
    ]
    if (!(editable && (canAssign || auth.can("usuarios.editar")))) return []
    const lista: (AccionFila | false)[] = [
      canAssign && { etiqueta: "Editar roles", icono: ShieldCheckIcon, onSelect: () => open("roles", row) },
      auth.can("usuarios.editar") && { etiqueta: "Editar datos", icono: PencilIcon, onSelect: () => open("account", row) },
      auth.can("usuarios.editar") && { etiqueta: row.active ? "Desactivar acceso" : "Activar acceso", icono: PowerIcon, destructiva: row.active, separada: true, onSelect: () => { void toggleAccountState(row) } },
    ]
    return lista.filter((a): a is AccionFila => a !== false)
  }
  const menuFila = (row: UserRow) => <AccionesFila nombre={row.username} deshabilitado={busy} acciones={accionesDe(row)} />
  const [detalle, setDetalle] = useState<UserRow | null>(null)
  return <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
    {invitaciones && InvitacionesPanel ? <Suspense fallback={<CargandoInvitaciones />}><InvitacionesPanel roles={assignable} estadoRoles={{ loading: auth.can("roles.ver") && roles.loading, error: auth.can("roles.ver") ? roles.error : null, reload: roles.reload }} junta={auth.juntas.find((j) => j.id === auth.juntaId)?.name ?? "la junta"} /></Suspense> : <>
    <div className="space-y-1 pt-1"><TituloModulo modulo={globalView ? "cuentas-plataforma" : invitaciones ? "invitaciones" : "miembros"}>{globalView ? "Todas las cuentas" : "Miembros de la junta"}</TituloModulo><p className="text-sm text-muted-foreground">{globalView ? "Cuentas de toda la plataforma." : `Personas con acceso a ${auth.juntas.find((j) => j.id === auth.juntaId)?.name ?? "la junta"}, con su rol y estado.`}</p></div>
    {/* Banda de filtrado con rayado, igual que en el selector de juntas. */}
    <div role="search" aria-label="Filtrar miembros" className="-mx-4 border-y bg-[repeating-linear-gradient(135deg,transparent_0_5px,color-mix(in_oklab,var(--foreground)_4%,transparent)_5px_6px)] lg:-mx-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 lg:px-6">
        <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs"><InputGroupAddon><SearchIcon /></InputGroupAddon><InputGroupInput aria-label="Buscar usuarios en esta página" placeholder="Buscar en esta página" value={search} onChange={(e) => setSearch(e.target.value)} /></InputGroup>
        <label htmlFor="orden-miembros" className="text-xs text-muted-foreground">Orden</label>
        <Select value={orden ? `${orden.clave}-${orden.sentido}` : "defecto"} onValueChange={(v) => { if (v === "defecto") setOrden(null); else { const [clave, sentido] = v.split("-"); setOrden({ clave: clave as ClaveOrden, sentido: sentido as SentidoOrden }) } }}>
          <SelectTrigger id="orden-miembros" className="w-44 bg-background"><ArrowDownAZIcon className="size-4" aria-hidden="true" /><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="defecto">Orden del servidor</SelectItem><SelectItem value="name-asc">Nombre A–Z</SelectItem><SelectItem value="name-desc">Nombre Z–A</SelectItem><SelectItem value="username-asc">Usuario A–Z</SelectItem><SelectItem value="active-desc">Activos primero</SelectItem></SelectContent>
        </Select>
        <label htmlFor="estado-miembros" className="text-xs text-muted-foreground">Estado</label>
        <Select value={estadoTab} onValueChange={(v) => setEstadoTab(v as EstadoTab)}>
          <SelectTrigger id="estado-miembros" className="w-40 bg-background"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="todos">Todos ({conteo.todos})</SelectItem><SelectItem value="activos">Activos ({conteo.activos})</SelectItem><SelectItem value="inactivos">Inactivos ({conteo.inactivos})</SelectItem></SelectContent>
        </Select>
        {!globalView && <><label htmlFor="rol-miembros" className="text-xs text-muted-foreground">Rol</label>
          <Select value={rolFiltro} onValueChange={setRolFiltro}>
            <SelectTrigger id="rol-miembros" className="w-44 bg-background"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="todos">Todos los roles</SelectItem>{roles.allowedRoles.map((role) => <SelectItem key={role.id} value={String(role.id)}>{role.name}</SelectItem>)}</SelectContent>
          </Select></>}
        {!globalView && auth.can("usuarios.ver") && <Button variant="outline" onClick={abrirReporte}><FileTextIcon />Reportes</Button>}
        {!globalView && (auth.can("invitaciones.ver") || auth.can("invitaciones.crear")) && <Button asChild><Link to="/usuarios/invitaciones"><MailPlusIcon />Invitaciones</Link></Button>}
        <ToggleGroup type="single" variant="outline" value={vistaLista} onValueChange={(v) => { if (v) cambiarVista(v as "tarjetas" | "filas") }} aria-label="Tipo de vista" className="ml-auto bg-background">
          <ToggleGroupItem value="tarjetas" aria-label="Vista de tarjetas"><LayoutGridIcon /></ToggleGroupItem>
          <ToggleGroupItem value="filas" aria-label="Vista de filas"><ListIcon /></ToggleGroupItem>
        </ToggleGroup>
      </div>
    </div>
    {(error || resource.error || roles.error) && <div role="alert" className="space-y-2"><p className="text-destructive">{error || resource.error || roles.error}</p><Button variant="outline" onClick={reload}>Reintentar</Button></div>}
    {!globalView && !auth.juntaId && <p>Selecciona una junta activa para consultar sus usuarios.</p>}
    {resource.loading ? <CargandoTabla nombre="usuarios" /> : visibles.length === 0 ? <EstadoVacio icono={SearchXIcon} titulo="No se encontraron usuarios" descripcion="Prueba con otra búsqueda o cambia los filtros." accion={<Button variant="outline" onClick={limpiarFiltros}>Limpiar filtros</Button>} /> : vistaLista === "tarjetas" ? (visibles.length ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{visibles.map((row) => <Card key={row.id} {...tarjetaClicable(() => setDetalle(row))} className={`cursor-pointer group/miembro relative gap-0 overflow-hidden py-0 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${row.active ? "bg-gradient-to-br from-primary/[0.07] via-card to-card hover:border-primary/40" : "bg-card/60 opacity-80"}`}>
      <UserIcon aria-hidden="true" strokeWidth={1.25} className={`pointer-events-none absolute -right-8 -bottom-10 size-48 rotate-[18deg] fill-current transition-transform duration-500 group-hover/miembro:rotate-[10deg] group-hover/miembro:scale-110 ${row.active ? "text-primary opacity-[0.09]" : "text-muted-foreground opacity-[0.06]"}`} />
      <CardContent className="relative flex min-h-48 flex-col justify-between gap-5 p-5">
        <div className="flex items-start justify-between gap-3">
          <Badge variant={row.active ? "default" : "secondary"} className="gap-1">{row.active ? <CircleCheckIcon aria-hidden="true" /> : <CircleOffIcon aria-hidden="true" />}{row.active ? "Activa" : "Inactiva"}</Badge>
          {menuFila(row)}
        </div>
        <div className="flex items-center gap-3"><FotoUsuarioAvatar usuarioId={row.id} nombre={row.name} className="size-12" /><div className="min-w-0"><h2 className="truncate text-lg leading-tight font-semibold tracking-tight">{row.name}</h2><p className="truncate text-sm text-muted-foreground">{row.email}</p><p className="truncate font-mono text-xs text-muted-foreground">@{row.username}</p></div></div>
        <div className="flex flex-wrap gap-1 border-t pt-3">{rolesDe(row)}</div>
      </CardContent>
    </Card>)}</div> : <EstadoVacio icono={SearchXIcon} titulo="No se encontraron usuarios" descripcion="Prueba con otra búsqueda o cambia los filtros." accion={<Button variant="outline" onClick={limpiarFiltros}>Limpiar filtros</Button>} />) : <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">{globalView ? "Cuentas" : "Miembros"} <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{visibles.length}</span></div>
      <Table><TableHeader><TableRow>
      <EncabezadoOrdenable etiqueta="Usuario" sentido={sentidoDe("name")} onOrdenar={() => alternar("name")} />
      <EncabezadoOrdenable etiqueta="Nombre de usuario" sentido={sentidoDe("username")} onOrdenar={() => alternar("username")} />
      <TableHead>{globalView ? "Perfil" : "Roles"}</TableHead>
      <EncabezadoOrdenable etiqueta="Estado de cuenta" sentido={sentidoDe("active")} onOrdenar={() => alternar("active")} />
      <TableHead>Acciones</TableHead></TableRow></TableHeader><TableBody>
      {visibles.map((row) => <TableRow key={row.id} {...filaClicable(() => setDetalle(row))}><TableCell><div className="flex items-center gap-3"><FotoUsuarioAvatar usuarioId={row.id} nombre={row.name} /><div><p className="font-medium">{row.name}</p><p className="text-xs text-muted-foreground">{row.email}</p></div></div></TableCell><TableCell className="font-mono text-sm">{row.username}</TableCell>
        <TableCell><div className="flex flex-wrap gap-1">{rolesDe(row)}</div></TableCell>
        <TableCell><Badge variant={row.active ? "default" : "secondary"} className="gap-1">{row.active ? <CircleCheckIcon aria-hidden="true" /> : <CircleOffIcon aria-hidden="true" />}{row.active ? "Activa" : "Inactiva"}</Badge></TableCell>
        <TableCell>{menuFila(row)}</TableCell>
      </TableRow>)}
    </TableBody></Table></div>}
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><p className="text-muted-foreground">{visibles.length} usuarios en esta página</p><div className="flex items-center gap-3"><Button variant="outline" disabled={resource.loading || offset === 0} onClick={() => setPaging({ key: contextKey, offset: Math.max(0, offset - 25) })}><ChevronLeftIcon />Anterior</Button><span className="font-medium">Página {Math.floor(offset / 25) + 1}</span><Button variant="outline" disabled={resource.loading || rows.length < 25} onClick={() => setPaging({ key: contextKey, offset: offset + 25 })}>Siguiente<ChevronRightIcon /></Button></div></div>
    </>}
    {detalle && <UsuarioDetalle key={detalle.id} open onOpenChange={(value) => { if (!value) setDetalle(null) }} row={detalle} titulo={globalView ? "Cuenta de la plataforma" : "Miembro de la junta"} perfil={rolesDe(detalle)}
      acciones={accionesDe(detalle).map((a) => ({ ...a, onSelect: () => { setDetalle(null); a.onSelect() } }))} />}
    {editor && editor.juntaId === auth.juntaId && <UsuarioDrawer key={`${contextKey}:${editor.mode}:${editor.row?.id ?? "new"}`} open onOpenChange={(value) => { if (!value) setEditor(null) }} usuario={editor.row} mode={editor.mode} roles={assignable} onGuardar={async (value) => {
      if (editor.mode === "roles") await api(`/juntas/${editor.juntaId}/usuarios/${editor.row!.id}/roles`, { method: "PUT", body: jsonBody({ roleIds: value.roleIds }) })
      else await api(globalView ? `/usuarios/${editor.row!.id}` : `/juntas/${editor.juntaId}/usuarios/${editor.row!.id}`, { method: "PATCH", body: jsonBody({ ...(value.dni ? {dni:value.dni} : {}), firstName: value.firstName, middleName: value.middleName, lastName: value.lastName, secondLastName: value.secondLastName, username: value.username, email: value.email, active: value.active }) })
      setMessage("Cambios guardados")
      reload()
    }} />}
    {reporteAbierto && !globalView && !invitaciones && <ReporteUsuarios key={claveReporte} open onOpenChange={setReporteAbierto} inicial={{
      busqueda: search,
      estado: estadoTab,
      rolId: rolFiltro,
      orden: orden ? `${orden.clave}-${orden.sentido}` as OrdenUsuarios : "defecto",
    }} />}
  </div>
}
