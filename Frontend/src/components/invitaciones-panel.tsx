import { VistaPreviaCorreo } from "@/components/invitaciones/vista-previa-correo"
import { errorCorreo } from "@/lib/validaciones"
import { AyudaTutorial } from "@/components/ayuda-tutorial"
import { useConfirmarDescarte } from "@/components/descartar-cambios"
import { CargandoLineas, DetalleInvitacionCargando, ListaInvitacionesCargando } from "@/components/estados-carga"
import { useEffect, useRef, useState } from "react"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { ArrowDownUpIcon, BanIcon, CheckCheckIcon, ChevronLeftIcon, ClockIcon, CopyIcon, InboxIcon, ListFilterIcon, MailPlusIcon, SearchIcon, SendIcon } from "lucide-react"

import { fechaHoraLarga12 } from "@/lib/hora-honduras"
import { avisar } from "@/lib/avisar"
import { EstadoVacio } from "@/components/estado-vacio"
import { useAuth } from "@/components/auth-provider"
import { EstadoModulo } from "@/components/modulo-estado"
import { PiePaginacion } from "@/components/cobros/bloques"
import { useOperacion } from "@/hooks/use-abonados-api"
import { useDebounced } from "@/hooks/use-debounced"
import { api, jsonBody } from "@/lib/api"
import { invitacionesRespuestaSchema, invitacionEnvioSchema, type InvitacionApi } from "@/lib/modulos/contratos-invitaciones"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Label } from "@/components/ui/label"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ReporteInvitaciones } from "@/components/reportes/reporte-invitaciones"
import type { ApiRole } from "@/lib/api"
import { cn } from "@/lib/utils"

type Estado = "pendiente" | "aceptada" | "vencida" | "revocada"
type Invitacion = Omit<InvitacionApi, "invitadaPor" | "mensaje"> & { id: number; invitadaPor: string; mensaje: string }
type RolOpcion = Pick<ApiRole, "id" | "name">
type EstadoRoles = { loading: boolean; error: string | null; reload: () => void }
const ETIQUETA: Record<Estado, string> = { pendiente: "Pendiente", aceptada: "Aceptada", vencida: "Vencida", revocada: "Revocada" }
const ICONO = { pendiente: ClockIcon, aceptada: CheckCheckIcon, vencida: ClockIcon, revocada: BanIcon } as const
const COLORES = ["bg-violet-500", "bg-teal-500", "bg-orange-500", "bg-lime-500", "bg-pink-500"]

const iniciales = (email: string) => email.split("@")[0].split(/[._-]/).map((p) => p[0]).slice(0, 2).join("").toUpperCase()
const fechaCorta = (iso: string) => format(new Date(iso), "d MMM", { locale: es })
const fechaLarga = (iso: string) => fechaHoraLarga12(iso)

function InvitacionForm({ roles, estadoRoles, onEnviar, onCancel, onOcupado }: { estadoRoles: EstadoRoles; onOcupado: (valor: boolean) => void; roles: RolOpcion[]; onEnviar: (email: string, roleIds: number[], dias: number, mensaje: string) => Promise<void>; onCancel: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const enviando = useRef(false)
  const [email, setEmail] = useState("")
  const [roleIds, setRoleIds] = useState<number[]>([])
  const [mensaje, setMensaje] = useState("")
  const [dias, setDias] = useState("7")
  const valid = !estadoRoles.loading && !estadoRoles.error && email.trim() !== "" && !errorCorreo(email) && roleIds.length > 0 && roleIds.every(id => roles.some(r => r.id === id))
  return <form className="flex min-h-0 flex-1 flex-col" onSubmit={async (e) => { e.preventDefault(); if (!valid || busy || enviando.current) return; enviando.current = true; setBusy(true); onOcupado(true); setError(null); try { await onEnviar(email.trim().toLowerCase(), roleIds, Number(dias), mensaje.trim()) } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo enviar la invitación.") } finally { enviando.current = false; setBusy(false); onOcupado(false) } }}>
    <div className="flex-1 overflow-y-auto px-4 pb-4"><FieldGroup><fieldset disabled={busy} className="contents">
      <Field><FieldLabel htmlFor="inv-correo">Correo de la persona</FieldLabel><Input id="inv-correo" aria-invalid={Boolean(errorCorreo(email))} aria-describedby={errorCorreo(email) ? "inv-correo-error" : undefined} type="email" required maxLength={120} autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />{errorCorreo(email) && <FieldDescription id="inv-correo-error" role="alert" className="text-destructive">{errorCorreo(email)}</FieldDescription>}<FieldDescription>Recibirá un enlace para crear su cuenta y elegir su propia contraseña.</FieldDescription></Field>
      <Field><FieldLabel>Roles en esta junta</FieldLabel>{estadoRoles.loading ? <CargandoLineas nombre="roles" /> : estadoRoles.error ? <div><p role="alert" className="text-destructive">{estadoRoles.error}</p><Button type="button" variant="outline" onClick={estadoRoles.reload}>Reintentar roles</Button></div> : roles.length ? roles.map((role) => <label key={role.id} className="flex items-center gap-3 rounded-md border p-3"><Checkbox checked={roleIds.includes(role.id)} onCheckedChange={(c) => setRoleIds((prev) => c ? [...prev, role.id] : prev.filter((id) => id !== role.id))} /><span className="text-sm font-medium">{role.name}</span></label>) : <p className="text-sm text-muted-foreground">No hay roles activos para asignar.</p>}</Field>
      <Field><FieldLabel htmlFor="inv-dias">Vigencia del enlace</FieldLabel><Select value={dias} onValueChange={setDias}><SelectTrigger id="inv-dias" className="w-full"><SelectValue /></SelectTrigger><SelectContent>{["3", "7", "14", "30"].map((d) => <SelectItem key={d} value={d}>{d} días</SelectItem>)}</SelectContent></Select></Field>
      <Field><FieldLabel htmlFor="inv-mensaje">Mensaje (opcional)</FieldLabel><Textarea id="inv-mensaje" maxLength={300} value={mensaje} onChange={(e) => setMensaje(e.target.value)} /><FieldDescription>{mensaje.length}/300</FieldDescription></Field>
    </fieldset>{error && <p role="alert" className="text-destructive">{error}</p>}</FieldGroup></div>
    <DrawerFooter className="flex-row justify-between border-t"><Button type="button" variant="outline" disabled={busy} onClick={onCancel}>Cancelar</Button><Button type="submit" disabled={!valid || busy}><SendIcon />Enviar invitación</Button></DrawerFooter>
  </form>
}

function ItemLista({ inv, seleccionada, onClick, colorDe }: { inv: Invitacion; seleccionada: boolean; onClick: () => void; colorDe: (id: number) => string }) {
  const sinResponder = inv.estado === "pendiente"
  return <button type="button" onClick={onClick} aria-current={seleccionada ? "true" : undefined} className={cn("relative flex w-full items-start gap-3 rounded-md border border-transparent p-3 text-left text-sm transition-colors", seleccionada ? "border-border bg-accent" : "hover:bg-muted/40")}>
    <Avatar className="size-10 shrink-0"><AvatarFallback>{iniciales(inv.email)}</AvatarFallback></Avatar>
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <div className="flex items-center gap-2"><span className={cn("min-w-0 flex-1 truncate text-sm", sinResponder ? "font-semibold text-foreground" : "text-foreground/80")}>{inv.email}</span><span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{fechaCorta(inv.creadaEn)}</span></div>
      <p className={cn("line-clamp-1 flex items-center justify-between gap-1 text-xs leading-snug", sinResponder ? "font-semibold text-foreground" : "text-foreground/75")}>
        <span>{ETIQUETA[inv.estado]}{inv.envios > 1 && <span className="ml-1 font-normal text-muted-foreground">({inv.envios})</span>}</span>
        <span className="flex flex-1 justify-end gap-1">{inv.roleIds.map((id) => <span key={id} className={cn("size-1.5 shrink-0 rounded-full", colorDe(id))} />)}</span>
      </p>
      <p className="line-clamp-1 text-[11px] leading-relaxed text-muted-foreground">{inv.mensaje || `Invitación para unirse a la junta. Vence el ${fechaCorta(inv.expiraEn)}.`}</p>
    </div>
  </button>
}

function Detalle({ inv, junta, nombreRol, colorDe, onReenviar, onRevocar, onCopiar, ocupado, puedeCrear, puedeRevocar }: {
  ocupado: boolean; puedeCrear: boolean; puedeRevocar: boolean; inv: Invitacion | null; junta: string; nombreRol: (id: number) => string; colorDe: (id: number) => string; onReenviar: (i: Invitacion) => void; onRevocar: (i: Invitacion) => void; onCopiar: () => void
}) {
  if (!inv) return <div className="flex h-full flex-col items-center justify-center gap-2 p-10 text-center text-muted-foreground"><p className="text-sm font-medium text-foreground">Ninguna invitación seleccionada</p><p className="text-xs">Elige una invitación de la lista para ver su detalle.</p></div>
  const Icono = ICONO[inv.estado]
  const abierta = inv.estado === "pendiente"
  const roles = inv.roleIds.map(nombreRol)
  const eventos = [
    { titulo: "Invitación enviada", fecha: inv.creadaEn, texto: `Enviada por ${inv.invitadaPor} a ${inv.email}.` },
    ...(inv.envios > 1 ? [{ titulo: `Reenviada (${inv.envios - 1} ${inv.envios - 1 === 1 ? "vez" : "veces"})`, fecha: inv.ultimoEnvioEn ?? inv.creadaEn, texto: "Cada reenvío genera un enlace nuevo e invalida el anterior." }] : []),
    ...(inv.estado === "aceptada" ? [{ titulo: "Invitación aceptada", fecha: inv.aceptadaEn ?? inv.creadaEn, texto: "La persona creó su cuenta y eligió su contraseña." }] : []),
    ...(inv.estado === "vencida" ? [{ titulo: "Invitación vencida", fecha: inv.expiraEn, texto: "El enlace dejó de funcionar. Crea una nueva invitación." }] : []),
    ...(inv.estado === "revocada" ? [{ titulo: "Invitación revocada", fecha: inv.revocadaEn ?? inv.creadaEn, texto: "El enlace fue inutilizado antes de ser aceptado." }] : []),
  ]
  const accion = (etiqueta: string, icono: React.ReactNode, onClick: () => void, deshabilitado: boolean, destructiva = false) =>
    <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label={etiqueta} disabled={deshabilitado} onClick={onClick} className={destructiva ? "text-destructive hover:text-destructive" : undefined}>{icono}</Button></TooltipTrigger><TooltipContent>{etiqueta}</TooltipContent></Tooltip>
  return <div className="flex h-full min-h-0 flex-col">
    <div className="flex items-center gap-1 p-1 lg:p-3">
      {accion("Reenviar invitación", <SendIcon />, () => onReenviar(inv), !abierta || ocupado || !puedeCrear)}
      {accion("Copiar enlace", <CopyIcon />, onCopiar, true)}
      {accion("Revocar invitación", <BanIcon />, () => onRevocar(inv), inv.estado !== "pendiente" || ocupado || !puedeRevocar, true)}

    </div>
    <Separator />
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="border-b p-3">
        <div className="flex items-start gap-3">
          <Avatar size="lg" className="shrink-0 max-md:hidden"><AvatarFallback>{iniciales(inv.email)}</AvatarFallback></Avatar>
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-base leading-snug font-medium tracking-tight md:font-semibold">Invitación a {junta}</h2>
            <p className="mt-1 text-sm font-medium"><span className="font-normal text-muted-foreground">Para: </span>{inv.email}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Invitada por {inv.invitadaPor} · {fechaLarga(inv.creadaEn)}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge variant={inv.estado === "pendiente" ? "default" : inv.estado === "aceptada" ? "secondary" : "outline"} className="gap-1"><Icono aria-hidden="true" />{ETIQUETA[inv.estado]}</Badge>
              {inv.roleIds.map((id) => <Badge key={id} variant="outline" className="gap-1.5 px-1.5"><span className={cn("size-1.5 rounded-full", colorDe(id))} />{nombreRol(id)}</Badge>)}
            </div>
          </div>
        </div>
      </div>
      <div className="space-y-4 p-3">
        <VistaPreviaCorreo junta={junta} invitadaPor={inv.invitadaPor} correo={inv.email} roles={roles} mensaje={inv.mensaje || null} vence={fechaLarga(inv.expiraEn)} />
        <ol className="space-y-3" aria-label="Historial de la invitación">
          {eventos.map((ev) => <li key={ev.titulo} className="flex gap-3"><span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" /><div><p className="text-sm font-medium">{ev.titulo} <span className="font-normal text-muted-foreground">· {fechaLarga(ev.fecha)}</span></p><p className="text-xs text-muted-foreground">{ev.texto}</p></div></li>)}
        </ol>
      </div>
    </div>
  </div>
}

export function InvitacionesPanel({ roles: todos, junta, estadoRoles }: { roles: ApiRole[]; junta: string; estadoRoles: EstadoRoles }) {
  const auth = useAuth()
  const propias = auth.session?.juntas.find(j => j.id === auth.juntaId)?.roles ?? []
  const roles = auth.can("roles.ver") ? todos.filter(r => r.active && r.juntaId === auth.juntaId && r.code !== "superadmin" && (auth.session?.user.superadmin || r.permissions.every(p => auth.can(p)))) : propias
  const [pagina, setPagina] = useState(0)
  const [porPagina, setPorPagina] = useState(8)
  const vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [estadoF, setEstadoF] = useState<Estado | "todas">("todas")
  const [rolF, setRolF] = useState("todos")
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [search, setSearch] = useState("")
  const [reporteAbierto, setReporteAbierto] = useState(false)

  const [seleccionId, setSeleccionId] = useState<number | null>(null)
  const [abierto, setAbierto] = useState(false)
  const descarte = useConfirmarDescarte(setAbierto)
  const [movil, setMovil] = useState<"lista" | "detalle">("lista")
  const setAviso = (titulo: string | null, detalle?: string) => { if (titulo) avisar.info(titulo, detalle) }

  const colorDe = (id: number) => COLORES[Math.max(0, roles.findIndex((r) => r.id === id)) % COLORES.length]
  const nombreRol = (id: number) => roles.find((r) => r.id === id)?.name ?? `Rol #${id}`
  const texto = useDebounced(search.trim(), 300)
  const recurso = useOperacion("invitaciones.ver", "/invitaciones", invitacionesRespuestaSchema, { q: texto || undefined, estado: soloPendientes ? "pendiente" : estadoF === "todas" ? undefined : estadoF, limit: porPagina, offset: pagina * porPagina })
  const items: Invitacion[] = (recurso.data?.items ?? []).map(i => ({ ...i, id: i.invitacionId, invitadaPor: i.invitadaPor.nombre, mensaje: i.mensaje ?? "" }))
  const filtrosActivos = Number(estadoF !== "todas")
  const titulo = "Invitaciones"
  const pendientes = recurso.data?.resumen.pendientes ?? 0
  const visibles = items
  const seleccionada = visibles.find((i) => i.id === seleccionId) ?? visibles[0] ?? null

  async function cambiar(i: Invitacion, accion: "reenvio" | "revocacion") {
    if (busy) return
    if (accion === "revocacion" && !window.confirm(`Revocar la invitación a ${i.email}?`)) return
    setBusy(true); setError(null)
    try {
      const r = await api(`/juntas/${auth.juntaId}/invitaciones/${i.id}/${accion}`, { method: "POST", body: jsonBody({}) })
      if (!vivo.current) return
      if (accion === "reenvio") { const envio = invitacionEnvioSchema.parse(r); setAviso(envio.correoEnviado ? "Invitación reenviada" : "Invitación guardada; correo pendiente") }
      else setAviso("Invitación revocada")
      recurso.reload()
    } catch (e) { setError(e instanceof Error ? e.message : "No se pudo completar la acción.") }
    finally { setBusy(false) }
  }
  const reenviar = (i: Invitacion) => { void cambiar(i, "reenvio") }
  const revocar = (i: Invitacion) => { void cambiar(i, "revocacion") }
  const detalle = <Detalle ocupado={busy} puedeCrear={auth.can("invitaciones.crear")} puedeRevocar={auth.can("invitaciones.revocar")} inv={seleccionada} junta={junta} nombreRol={nombreRol} colorDe={colorDe} onReenviar={reenviar} onRevocar={revocar} onCopiar={() => setAviso("Enlace no disponible", "El enlace personal solo se envía por correo. Reenvía la invitación para generar uno nuevo.")} />
  const lista = <>
    <div className="flex items-center gap-2 border-b bg-[repeating-linear-gradient(135deg,transparent_0_5px,color-mix(in_oklab,var(--foreground)_4%,transparent)_5px_6px)] px-3 py-3 [&_button]:bg-background [&_[data-slot=input-group]]:bg-background">
      <InputGroup className="relative flex-1"><InputGroupAddon><SearchIcon className="size-4" /><span className="sr-only">Buscar</span></InputGroupAddon><InputGroupInput type="search" aria-label="Buscar invitaciones por correo" placeholder="Buscar por correo" maxLength={120} value={search} onChange={(e) => { setSearch(e.target.value); setPagina(0) }} /></InputGroup>
      <Popover><PopoverTrigger asChild><Button variant="outline" className="shrink-0"><ListFilterIcon aria-hidden="true" />Filtros{filtrosActivos > 0 && <span className="rounded-md bg-primary px-1.5 text-xs text-primary-foreground">{filtrosActivos}</span>}</Button></PopoverTrigger>
        <PopoverContent align="end" className="w-64 space-y-3">
          <div className="space-y-1.5"><Label htmlFor="filtro-estado">Estado</Label><Select value={estadoF} onValueChange={(v) => { setEstadoF(v as Estado | "todas"); setSoloPendientes(false); setPagina(0); setSeleccionId(null) }}><SelectTrigger id="filtro-estado" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todos los estados</SelectItem>{(Object.keys(ETIQUETA) as Estado[]).map((e) => <SelectItem key={e} value={e}>{ETIQUETA[e]}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1.5"><Label htmlFor="filtro-rol-inv">Rol</Label><Select disabled value={rolF} onValueChange={(v) => { setRolF(v); setSeleccionId(null) }}><SelectTrigger id="filtro-rol-inv" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos los roles</SelectItem>{roles.map((r) => <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>)}</SelectContent></Select></div>
          <Button variant="ghost" size="sm" className="w-full" disabled={!filtrosActivos} onClick={() => { setEstadoF("todas"); setRolF("todos"); setSeleccionId(null) }}>Limpiar filtros</Button>
        </PopoverContent></Popover>
      <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="shrink-0" aria-label="Ordenar"><ArrowDownUpIcon className="size-4" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end"><DropdownMenuItem disabled>Orden predeterminado</DropdownMenuItem><DropdownMenuItem disabled>Más recientes primero</DropdownMenuItem><DropdownMenuItem disabled>Más antiguas primero</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
    </div>
    {visibles.length ? <div className="min-h-0 flex-1 overflow-y-auto"><div className="flex flex-col p-3 pt-0">{visibles.map((i) => <ItemLista key={i.id} inv={i} seleccionada={seleccionada?.id === i.id} colorDe={colorDe} onClick={() => { setSeleccionId(i.id); setMovil("detalle") }} />)}</div></div>
      : <EstadoVacio className="flex-1" icono={InboxIcon} titulo="Sin invitaciones" descripcion="No hay invitaciones en esta vista. Prueba con otro filtro o invita a una persona." accion={<Button disabled={!auth.can("invitaciones.crear")} onClick={() => setAbierto(true)}><MailPlusIcon />Invitar usuario</Button>} />}
  </>
  const encabezadoLista = <div className="flex items-center gap-3 p-3 pb-0">
    <h2 className="text-xl font-bold">{titulo}</h2>
    <AyudaTutorial modulo="invitaciones" />
    <div className="ml-auto flex items-center gap-2">
      {auth.can("invitaciones.ver") && <Button variant="outline" size="sm" onClick={() => setReporteAbierto(true)}>Reportes</Button>}
      <Button size="sm" disabled={!auth.can("invitaciones.crear")} onClick={() => setAbierto(true)}><MailPlusIcon />Invitar usuario</Button>
    </div>
  </div>
  const pestanas = <div className="px-3">
    <Tabs value={soloPendientes ? "pendientes" : "todas"} onValueChange={(v) => { setSoloPendientes(v === "pendientes"); setEstadoF("todas"); setPagina(0) }}><TabsList className="bg-muted/60"><TabsTrigger value="todas" className="font-normal">Todas</TabsTrigger><TabsTrigger value="pendientes" className="font-normal">Sin responder{pendientes > 0 ? ` (${pendientes})` : ""}</TabsTrigger></TabsList></Tabs>
  </div>

  return <div className="-mx-4 -mt-4 -mb-4 md:-mt-6 md:-mb-6 lg:-mx-6">
    <div className="flex h-[calc(100dvh-var(--header-height)-1rem)] min-h-[32rem] overflow-hidden bg-background">
      <section aria-label="Lista de invitaciones" className={cn("min-h-0 w-full flex-col gap-3 border-r lg:flex lg:w-[24rem] lg:shrink-0 xl:w-[28rem]", movil === "lista" ? "flex" : "hidden")}>{encabezadoLista}{pestanas}<Separator />{error && <p role="alert" className="px-3 text-sm text-destructive">{error}</p>}<EstadoModulo origen={recurso.origen} error={recurso.error} nombre="las invitaciones" onReintentar={recurso.reload} esqueleto={<ListaInvitacionesCargando />}>{lista}</EstadoModulo><p className="border-t px-3 py-2 text-xs text-muted-foreground">{recurso.origen === "cargando" ? <span aria-hidden="true" className="block h-3 w-56 animate-pulse rounded-md bg-foreground/10" /> : <>{recurso.data?.resumen.total ?? "—"} invitaciones · {recurso.data?.resumen.aceptadas ?? "—"} aceptadas · {recurso.data?.resumen.revocadas ?? "—"} revocadas · {recurso.data?.resumen.vencidas ?? "—"} vencidas</>}</p><PiePaginacion total={recurso.data?.total ?? 0} pagina={pagina} porPagina={porPagina} nombre="invitaciones" onPagina={setPagina} onPorPagina={setPorPagina} /></section>
      <section aria-label="Detalle de la invitación" className={cn("relative min-h-0 min-w-0 flex-1 flex-col lg:flex", movil === "detalle" ? "flex" : "hidden")}>
        <Button variant="ghost" size="sm" className="absolute top-1.5 left-2 z-10 lg:hidden" onClick={() => setMovil("lista")}><ChevronLeftIcon />{titulo}</Button>
        <div className="min-h-0 flex-1 max-lg:pt-9">{recurso.origen === "cargando" ? <DetalleInvitacionCargando /> : detalle}</div>
      </section>
    </div>
    {abierto && <Drawer open onOpenChange={value => { if (!busy) descarte.onOpenChange(value) }} direction="right">{descarte.dialogo}<DrawerContent {...descarte.propsContenido} className="data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:sm:max-w-md"><DrawerHeader><DrawerTitle>Invitar usuario</DrawerTitle><DrawerDescription>La persona elegirá su propia contraseña al aceptar. Nadie más la conoce.</DrawerDescription></DrawerHeader>
      <InvitacionForm onOcupado={setBusy} roles={roles} estadoRoles={estadoRoles} onCancel={() => descarte.onOpenChange(false)} onEnviar={async (email, roleIds, dias, mensaje) => {
        const envio = invitacionEnvioSchema.parse(await api(`/juntas/${auth.juntaId}/invitaciones`, { method: "POST", body: jsonBody({ email, roleIds, diasVigencia: dias, ...(mensaje ? { mensaje } : {}) }) }))
        if (!vivo.current) return
        setEstadoF("todas"); setSoloPendientes(false); setPagina(0); setSeleccionId(envio.invitacionId); setMovil("detalle"); recurso.reload()
        setAviso(envio.correoEnviado ? "Invitación enviada" : "Invitación guardada; correo pendiente", envio.correoEnviado ? `Para ${email}.` : "La invitación quedó guardada. Reenvía después de la espera mínima."); setAbierto(false)
      }} /></DrawerContent></Drawer>}
    {reporteAbierto && <ReporteInvitaciones
      open
      onOpenChange={setReporteAbierto}
      inicial={{ busqueda: search, estado: soloPendientes ? "pendiente" : estadoF }}
      nombreRol={nombreRol}
    />}
  </div>
}
