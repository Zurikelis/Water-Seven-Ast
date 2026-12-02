import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable } from "@/lib/fila-clicable"
import { CargandoTabla } from "@/components/estados-carga"
import * as React from "react"
import { useLocation } from "react-router"
import { BanIcon, CalendarIcon, CircleCheckIcon, CircleDollarSignIcon, CircleOffIcon, FileTextIcon, MapPinIcon, PlusIcon, PowerIcon, SearchIcon, SearchXIcon, SignpostIcon, TagIcon, type LucideIcon } from "lucide-react"

import {
  CalleDrawer,
  SectorDrawer,
  TarifaDrawer,
  TipoDrawer,
} from "@/components/catalogo-drawers"
import { useAuth } from "@/components/auth-provider"
import { CancelarTarifaDialog } from "@/components/cancelar-tarifa-dialog"
import { ReporteCatalogos } from "@/components/reportes/reporte-catalogos"
import { avisarError, avisarExito } from "@/lib/avisar"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { EncabezadoOrdenable, type SentidoOrden } from "@/components/tabla/encabezado-ordenable"
import { vigenteEn, hoyLocal } from "@/lib/operaciones-api"
import { useCatalogos } from "@/components/catalogos-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import {
  SIN_SECTOR,
  fechaCorta,
  moneda,
} from "@/lib/catalogos"
import { TituloModulo } from "@/components/ayuda-tutorial"

type Pestana = "sectores" | "calles" | "tipos" | "tarifas"

const BOTON_NUEVO: Record<Pestana, string> = {
  sectores: "Nuevo sector",
  calles: "Nueva calle",
  tipos: "Nuevo tipo",
  tarifas: "Nueva tarifa",
}

/** Menú ⋮ de una fila: editar se hace con el clic en la fila; aquí solo va lo secundario. */
function Acciones({
  etiqueta,
  activo,
  onAlternar,
  disabled = false,
}: {
  etiqueta: string
  activo: boolean
  onAlternar: () => void
  disabled?: boolean
}) {
  return (
    <AccionesFila nombre={etiqueta} deshabilitado={disabled} acciones={[
      { etiqueta: activo ? "Desactivar" : "Activar", icono: PowerIcon, onSelect: onAlternar },
    ]} />
  )
}

function Buscador({
  placeholder,
  value,
  onChange,
}: {
  placeholder: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        aria-label={placeholder.replace("...", "")}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </InputGroup>
  )
}

const coincide = (texto: string, busqueda: string) =>
  texto.toLowerCase().includes(busqueda.toLowerCase())

const pasaEstado = (activo: boolean, estado: string) =>
  estado === "todos" || (estado === "activo") === activo

// Cada catálogo es una ruta del submenú «Catálogos»; `key` reinicia búsqueda y filtros al cambiar de uno a otro.
export default function CatalogosPage() {
  const { pathname } = useLocation()
  const actual: Pestana = pathname.endsWith("/calles") ? "calles" : pathname.endsWith("/tipos") ? "tipos" : pathname.endsWith("/tarifas") ? "tarifas" : "sectores"
  return <CatalogosVista key={actual} pestana={actual} />
}

const ICONO_VACIO: Record<Pestana, LucideIcon> = { sectores: MapPinIcon, calles: SignpostIcon, tipos: TagIcon, tarifas: CircleDollarSignIcon }

const TITULOS: Record<Pestana, { titulo: string; texto: string }> = {
  sectores: { titulo: "Sectores", texto: "Zonas en las que se organiza la junta." },
  calles: { titulo: "Calles", texto: "Calles de cada sector de la junta." },
  tipos: { titulo: "Tipos de tarifa", texto: "Categorías de tarifa según el perfil del abonado." },
  tarifas: { titulo: "Tarifas", texto: "Montos y vigencias de cada tipo de tarifa." },
}

const MODULO_TUTORIAL = { sectores: "sectores", calles: "calles", tipos: "tipos-tarifa", tarifas: "tarifas" } as const

function CatalogosVista({ pestana }: { pestana: Pestana }) {
  const auth = useAuth()
  const [today] = React.useState(hoyLocal)
  const { sectores, calles, tipos, tarifas, loading, error, reload, guardarSector, guardarCalle, guardarTipo, guardarTarifa, editarTarifa, cancelarTarifa, estado: guardarEstado } = useCatalogos()
  const [busy, setBusy] = React.useState(false)
  const setMessage = (texto: string | null) => { if (texto) avisarExito(texto) }
  const [mutationError, setMutationError] = React.useState<string | null>(null)
  const canEdit = auth.can("catalogos.editar")
  async function changeState(recurso: "sectores"|"calles"|"tipos-tarifa", id: string, activo: boolean) {
    if (busy) return
    setBusy(true); setMutationError(null); setMessage(null)
    try { await guardarEstado(recurso,id,activo); setMessage("Estado actualizado") }
    catch(reason) { avisarError("No se pudo cambiar el estado", reason) }
    finally { setBusy(false) }
  }
  // El aviso dice qué pasó: «… creado» al crear y «Cambios guardados» solo al editar.
  async function saved(work: () => Promise<void>, creado: string) { setMessage(null); await work(); setMessage(drawer?.id === null ? creado : "Cambios guardados") }

  // Drawer abierto: cuál, qué elemento edita y una clave para remontar el formulario
  const [drawer, setDrawer] = React.useState<{
    tipo: Pestana
    id: string | null
    clave: number
  } | null>(null)
  const [drawerAbierto, setDrawerAbierto] = React.useState(false)
  const abrir = (tipo: Pestana, id: string | null = null) => {
    setDrawer((d) => ({ tipo, id, clave: (d?.clave ?? 0) + 1 }))
    setDrawerAbierto(true)
  }

  const [busqueda, setBusqueda] = React.useState({ sectores: "", calles: "", tipos: "" })
  const [estado, setEstado] = React.useState({ sectores: "todos", calles: "todos", tipos: "todos" })
  const [filtroSector, setFiltroSector] = React.useState("todos")
  // Reporte del catálogo de esta pestaña; la clave lo remonta para que parta de los filtros que tenía la pantalla.
  const [reporte, setReporte] = React.useState<{ clave: number; abierto: boolean } | null>(null)
  const abrirReporte = () => setReporte((r) => ({ clave: (r?.clave ?? 0) + 1, abierto: true }))

  const tiposActivos = tipos.filter((t) => t.activo)
  const [tipoElegidoId, setTipoElegidoId] = React.useState("")
  const tipoElegido = tipos.find((t) => t.id === tipoElegidoId) ?? tiposActivos[0]
  const historial = tarifas
    .filter((f) => f.tipoId === tipoElegido?.id)
    .sort((a, b) => b.desde.localeCompare(a.desde))
  const activa = (f: { estado?: string }) => f.estado !== "cancelada"
  const vigente = historial.find((f) => activa(f) && vigenteEn(f.desde, f.hasta, today))
  const [cancelando, setCancelando] = React.useState<{ id: string; clave: number; descripcion: string } | null>(null)
  const [cancelacionAbierta, setCancelacionAbierta] = React.useState(false)
  const tarifaVigenteDe = (tipoId: string) =>
    tarifas.find((f) => f.tipoId === tipoId && activa(f) && vigenteEn(f.desde, f.hasta, today))

  const nombreSector = (id: string | null) =>
    sectores.find((s) => s.id === id)?.nombre ?? null

  const sectoresFiltrados = sectores.filter(
    (s) => coincide(s.nombre, busqueda.sectores) && pasaEstado(s.activo, estado.sectores)
  )
  const callesFiltradas = calles.filter(
    (c) =>
      coincide(c.nombre, busqueda.calles) &&
      pasaEstado(c.activa, estado.calles) &&
      (filtroSector === "todos" ||
        (filtroSector === SIN_SECTOR ? c.sectorId === null : c.sectorId === filtroSector))
  )
  const tiposFiltrados = tipos.filter(
    (t) => coincide(t.nombre, busqueda.tipos) && pasaEstado(t.activo, estado.tipos)
  )

  const editando = {
    sector: sectores.find((s) => s.id === drawer?.id) ?? null,
    calle: calles.find((c) => c.id === drawer?.id) ?? null,
    tipo: tipos.find((t) => t.id === drawer?.id) ?? null,
    tarifa: tarifas.find((f) => f.id === drawer?.id) ?? null,
  }

  const [orden, setOrden] = React.useState<{ clave: string; sentido: SentidoOrden } | null>(null)
  const sentidoDe = (clave: string) => (orden?.clave === clave ? orden.sentido : null)
  const alternar = (clave: string) => setOrden((actual) => (actual?.clave !== clave ? { clave, sentido: "asc" } : actual.sentido === "asc" ? { clave, sentido: "desc" } : null))
  const ordenar = <T,>(items: T[], valores: (item: T) => Record<string, string | number | boolean>) => {
    if (!orden) return items
    const signo = orden.sentido === "asc" ? 1 : -1
    return items.slice().sort((x, y) => {
      const u = valores(x)[orden.clave], v = valores(y)[orden.clave]
      return (typeof u === "string" && typeof v === "string" ? u.localeCompare(v, "es") : Number(u) - Number(v)) * signo
    })
  }
  const conteoEstado = (activos: number, total: number) => ({ todos: total, activo: activos, inactivo: total - activos })
  const selectEstado = (value: string, onChange: (v: string) => void, activos: number, total: number) => {
    const c = conteoEstado(activos, total)
    return <>
      <label htmlFor="estado-catalogo" className="text-xs text-muted-foreground">Estado</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="estado-catalogo" className="w-40 bg-background"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="todos">Todos ({c.todos})</SelectItem><SelectItem value="activo">Activos ({c.activo})</SelectItem><SelectItem value="inactivo">Inactivos ({c.inactivo})</SelectItem></SelectContent>
      </Select>
    </>
  }
  const botonNuevo = (
    <div className="ml-auto flex flex-wrap items-center gap-2">
      <Button variant="outline" className="bg-background" onClick={abrirReporte}><FileTextIcon /> Reportes</Button>
      <Button disabled={!canEdit || busy} onClick={() => abrir(pestana)}><PlusIcon /> {BOTON_NUEVO[pestana]}</Button>
    </div>
  )
  const cabeceraTabla = (titulo: string, n: number) => <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">{titulo} <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{n}</span></div>
  const vacio = (total: number, singular: string, plural: string, limpiar: () => void) => total === 0
    ? <EstadoVacio icono={ICONO_VACIO[pestana]} titulo={`Aún no hay ${plural}`} descripcion={canEdit ? `Crea ${singular} para empezar a usar este catálogo.` : "Cuando se registren, aparecerán aquí."} accion={canEdit ? <Button disabled={busy} onClick={() => abrir(pestana)}><PlusIcon /> {BOTON_NUEVO[pestana]}</Button> : undefined} />
    : <EstadoVacio icono={SearchXIcon} titulo={`Ningún ${singular.replace(/^(un|una) /, "")} coincide`} descripcion="Prueba con otra búsqueda o quita los filtros." accion={<Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>} />
  const limpiar = () => { setBusqueda({ sectores: "", calles: "", tipos: "" }); setEstado({ sectores: "todos", calles: "todos", tipos: "todos" }); setFiltroSector("todos") }
  const estadoBadge = (activo: boolean, f: "o" | "a") => <Badge variant={activo ? "default" : "secondary"} className="gap-1">{activo ? <CircleCheckIcon aria-hidden="true" /> : <CircleOffIcon aria-hidden="true" />}{activo ? `Activ${f}` : `Inactiv${f}`}</Badge>
  const tiposVisibles = tiposActivos.filter((t) => coincide(t.nombre, busqueda.tipos))

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="space-y-1 pt-1"><TituloModulo modulo={MODULO_TUTORIAL[pestana]}>{TITULOS[pestana].titulo}</TituloModulo><p className="text-sm text-muted-foreground">{TITULOS[pestana].texto}</p></div>
      {(error || mutationError) && <p role="alert" className="text-destructive">{error || mutationError}</p>}
      {error && <Button variant="outline" onClick={reload}>Reintentar catálogos</Button>}
      {loading && <CargandoTabla nombre="catálogos" />}
      {!loading && !error && <>
      <Tabs value={pestana} className="flex-1 gap-4">

        {/* Sectores */}
        <TabsContent value="sectores" className="flex flex-1 flex-col gap-4">
          <BandaFiltros etiqueta="Filtrar sectores">
            <Buscador placeholder="Buscar sector..." value={busqueda.sectores} onChange={(v) => setBusqueda({ ...busqueda, sectores: v })} />
            {selectEstado(estado.sectores, (v) => setEstado({ ...estado, sectores: v }), sectores.filter((s) => s.activo).length, sectores.length)}
            {botonNuevo}
          </BandaFiltros>
          {sectoresFiltrados.length === 0 ? vacio(sectores.length, "un sector", "sectores", limpiar) : <div className="overflow-hidden rounded-xl border bg-card">
            {cabeceraTabla("Sectores", sectoresFiltrados.length)}
            <Table>
              <TableHeader>
                <TableRow>
                  <EncabezadoOrdenable etiqueta="Sector" sentido={sentidoDe("nombre")} onOrdenar={() => alternar("nombre")} />
                  <EncabezadoOrdenable etiqueta="Calles" className="text-right" sentido={sentidoDe("calles")} onOrdenar={() => alternar("calles")} />
                  <EncabezadoOrdenable etiqueta="Estado" sentido={sentidoDe("estado")} onOrdenar={() => alternar("estado")} />
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordenar(sectoresFiltrados, (s) => ({ nombre: s.nombre, calles: s.calles, estado: s.activo })).map((s) => (
                  <TableRow key={s.id} {...(canEdit ? filaClicable(() => abrir("sectores", s.id)) : {})}>
                    <TableCell className="font-medium">{s.nombre}</TableCell>
                    <TableCell className="text-right">{s.calles}</TableCell>
                    <TableCell>{estadoBadge(s.activo, "o")}</TableCell>
                    <TableCell>
                      <Acciones disabled={!canEdit || busy} etiqueta={s.nombre} activo={s.activo} onAlternar={() => void changeState("sectores", s.id, !s.activo)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>}
        </TabsContent>

        {/* Calles */}
        <TabsContent value="calles" className="flex flex-1 flex-col gap-4">
          <BandaFiltros etiqueta="Filtrar calles">
            <Buscador placeholder="Buscar calle..." value={busqueda.calles} onChange={(v) => setBusqueda({ ...busqueda, calles: v })} />
            <label htmlFor="sector-calles" className="text-xs text-muted-foreground">Sector</label>
            <Select value={filtroSector} onValueChange={setFiltroSector}>
              <SelectTrigger id="sector-calles" className="w-48 bg-background"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los sectores</SelectItem>
                <SelectItem value={SIN_SECTOR}>Sin sector</SelectItem>
                {sectores.map((s) => (<SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>))}
              </SelectContent>
            </Select>
            {selectEstado(estado.calles, (v) => setEstado({ ...estado, calles: v }), calles.filter((c) => c.activa).length, calles.length)}
            {botonNuevo}
          </BandaFiltros>
          {callesFiltradas.length === 0 ? vacio(calles.length, "una calle", "calles", limpiar) : <div className="overflow-hidden rounded-xl border bg-card">
            {cabeceraTabla("Calles", callesFiltradas.length)}
            <Table>
              <TableHeader>
                <TableRow>
                  <EncabezadoOrdenable etiqueta="Calle" sentido={sentidoDe("nombre")} onOrdenar={() => alternar("nombre")} />
                  <EncabezadoOrdenable etiqueta="Sector" sentido={sentidoDe("sector")} onOrdenar={() => alternar("sector")} />
                  <EncabezadoOrdenable etiqueta="Estado" sentido={sentidoDe("estado")} onOrdenar={() => alternar("estado")} />
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordenar(callesFiltradas, (c) => ({ nombre: c.nombre, sector: nombreSector(c.sectorId) ?? "", estado: c.activa })).map((c) => (
                  <TableRow key={c.id} {...(canEdit ? filaClicable(() => abrir("calles", c.id)) : {})}>
                    <TableCell className="font-medium">{c.nombre}</TableCell>
                    <TableCell><Badge variant={c.sectorId ? "outline" : "secondary"}>{nombreSector(c.sectorId) ?? "Sin sector"}</Badge></TableCell>
                    <TableCell>{estadoBadge(c.activa, "a")}</TableCell>
                    <TableCell>
                      <Acciones disabled={!canEdit || busy} etiqueta={c.nombre} activo={c.activa} onAlternar={() => void changeState("calles", c.id, !c.activa)} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>}
        </TabsContent>

        {/* Tipos de tarifa */}
        <TabsContent value="tipos" className="flex flex-1 flex-col gap-4">
          <BandaFiltros etiqueta="Filtrar tipos de tarifa">
            <Buscador placeholder="Buscar tipo de tarifa..." value={busqueda.tipos} onChange={(v) => setBusqueda({ ...busqueda, tipos: v })} />
            {selectEstado(estado.tipos, (v) => setEstado({ ...estado, tipos: v }), tipos.filter((t) => t.activo).length, tipos.length)}
            {botonNuevo}
          </BandaFiltros>
          {tiposFiltrados.length === 0 ? vacio(tipos.length, "un tipo de tarifa", "tipos de tarifa", limpiar) : <div className="overflow-hidden rounded-xl border bg-card">
            {cabeceraTabla("Tipos de tarifa", tiposFiltrados.length)}
            <Table>
              <TableHeader>
                <TableRow>
                  <EncabezadoOrdenable etiqueta="Tipo" sentido={sentidoDe("nombre")} onOrdenar={() => alternar("nombre")} />
                  <TableHead>Descripción</TableHead>
                  <EncabezadoOrdenable etiqueta="Tarifa vigente" sentido={sentidoDe("monto")} onOrdenar={() => alternar("monto")} />
                  <EncabezadoOrdenable etiqueta="Estado" sentido={sentidoDe("estado")} onOrdenar={() => alternar("estado")} />
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordenar(tiposFiltrados, (t) => ({ nombre: t.nombre, monto: Number(tarifaVigenteDe(t.id)?.monto ?? -1), estado: t.activo })).map((t) => {
                  const f = tarifaVigenteDe(t.id)
                  return (
                    <TableRow key={t.id} {...(canEdit ? filaClicable(() => abrir("tipos", t.id)) : {})}>
                      <TableCell className="font-medium">{t.nombre}</TableCell>
                      <TableCell>{t.descripcion}</TableCell>
                      <TableCell>{f ? moneda(f.monto) : "—"}</TableCell>
                      <TableCell>{estadoBadge(t.activo, "o")}</TableCell>
                      <TableCell>
                        <Acciones disabled={!canEdit || busy} etiqueta={t.nombre} activo={t.activo} onAlternar={() => void changeState("tipos-tarifa", t.id, !t.activo)} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>}
        </TabsContent>

        {/* Tarifas */}
        <TabsContent value="tarifas" className="flex flex-1 flex-col gap-4">
          <BandaFiltros etiqueta="Buscar tipo de tarifa">
            <Buscador placeholder="Buscar tipo de tarifa..." value={busqueda.tipos} onChange={(v) => setBusqueda({ ...busqueda, tipos: v })} />
            {botonNuevo}
          </BandaFiltros>
          {tiposActivos.length === 0 ? <EstadoVacio icono={TagIcon} titulo="Aún no hay tipos de tarifa activos" descripcion="Para registrar tarifas primero hace falta un tipo de tarifa activo." /> : (
          <div className="-mx-4 -mt-4 grid border-b lg:-mx-6 lg:grid-cols-[20rem_1fr] lg:divide-x">
            {/* Tipos de tarifa */}
            <section aria-label="Tipos de tarifa" className="flex flex-col max-lg:border-b">
              <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium lg:px-6">Tipo de tarifa <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{tiposVisibles.length}</span></div>
              <RadioGroup value={tipoElegido?.id} onValueChange={setTipoElegidoId} className="gap-0">
                {tiposVisibles.map((t) => {
                  const f = tarifaVigenteDe(t.id)
                  const elegido = tipoElegido?.id === t.id
                  return (
                    <label key={t.id} htmlFor={`tipo-${t.id}`} className={`flex cursor-pointer items-center justify-between gap-3 border-b px-4 py-3 transition-colors last:border-b-0 hover:bg-muted/40 lg:px-6 ${elegido ? "bg-primary/5" : ""}`}>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{t.nombre}</span>
                        <span className={`block text-xs ${f ? "text-muted-foreground tabular-nums" : "text-muted-foreground/70"}`}>{f ? `${moneda(f.monto)} / mes` : "Sin tarifa vigente"}</span>
                      </span>
                      <RadioGroupItem value={t.id} id={`tipo-${t.id}`} />
                    </label>
                  )
                })}
              </RadioGroup>
              {tiposVisibles.length === 0 && <p className="px-4 py-6 text-sm text-muted-foreground lg:px-6">Ningún tipo coincide con la búsqueda.</p>}
            </section>

            <div className="flex min-w-0 flex-col">
              {/* Tarifa vigente */}
              <section aria-label="Tarifa vigente" className="relative isolate overflow-hidden border-b px-4 py-6 lg:px-6">
                <CircleDollarSignIcon aria-hidden="true" strokeWidth={1.25} className={`pointer-events-none absolute -right-6 -bottom-10 -z-10 size-44 rotate-12 ${vigente ? "text-primary opacity-[0.08]" : "text-muted-foreground opacity-[0.06]"}`} />
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">Tarifa vigente · {tipoElegido?.nombre}</p>
                  {vigente && <Badge className="gap-1"><CircleCheckIcon aria-hidden="true" />Vigente</Badge>}
                </div>
                {vigente ? (
                  <>
                    <p className="mt-2 text-4xl font-bold tracking-tight tabular-nums">{moneda(vigente.monto)}{" "}<span className="text-base font-normal text-muted-foreground">por mes</span></p>
                    <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><CalendarIcon className="size-4" />Desde {fechaCorta(vigente.desde)} · sin fecha final</p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">Este tipo no tiene una tarifa vigente.</p>
                )}
              </section>

              {/* Historial de precios */}
              <section aria-label="Historial de precios" className="flex flex-1 flex-col">
                <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium lg:px-6">Historial de precios <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{historial.length}</span></div>
                {historial.length === 0
                  ? <EstadoVacio className="flex-1" icono={CalendarIcon} titulo="Sin historial de precios" descripcion="Este tipo todavía no tiene tarifas registradas." accion={canEdit ? <Button disabled={busy} onClick={() => abrir("tarifas")}><PlusIcon /> Nueva tarifa</Button> : undefined} />
                  : <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="ps-4 lg:ps-6">Monto mensual</TableHead>
                        <TableHead>Vigente desde</TableHead>
                        <TableHead>Vigente hasta</TableHead>
                        <TableHead>Estado</TableHead>
                        {canEdit && <TableHead className="pe-4 text-end lg:pe-6">Acciones</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {historial.map((f) => (
                        <TableRow key={f.id} {...(canEdit && activa(f) ? filaClicable(() => abrir("tarifas", f.id)) : {})}>
                          <TableCell className="ps-4 font-medium tabular-nums lg:ps-6">{moneda(f.monto)}</TableCell>
                          <TableCell>{fechaCorta(f.desde)}</TableCell>
                          <TableCell>{f.hasta ? fechaCorta(f.hasta) : "—"}</TableCell>
                          <TableCell>
                            {activa(f)
                              ? <Badge variant={vigenteEn(f.desde,f.hasta,today) ? "default" : "secondary"}>
                                {vigenteEn(f.desde,f.hasta,today) ? "Vigente" : f.desde > today ? "Programada" : "Cerrada"}
                              </Badge>
                              : <div className="space-y-1">
                                <Badge variant="outline" className="gap-1"><BanIcon aria-hidden="true" />Cancelada</Badge>
                                {f.motivoCancelacion && <p className="max-w-56 text-xs text-muted-foreground">Motivo: {f.motivoCancelacion}</p>}
                              </div>}
                          </TableCell>
                          {canEdit && <TableCell className="pe-4 lg:pe-6">
                            {activa(f) && <AccionesFila nombre={`la tarifa de ${moneda(f.monto)} desde ${fechaCorta(f.desde)}`} deshabilitado={busy} acciones={[
                              // Una tarifa cerrada ya cumplió su vigencia: solo se puede cancelar la vigente o la programada.
                              (vigenteEn(f.desde, f.hasta, today) || f.desde > today) && { etiqueta: "Cancelar tarifa", icono: BanIcon, destructiva: true, onSelect: () => { setCancelando((c) => ({ id: f.id, clave: (c?.clave ?? 0) + 1, descripcion: `Tarifa de ${moneda(f.monto)} desde ${fechaCorta(f.desde)}` })); setCancelacionAbierta(true) } },
                            ]} />}
                          </TableCell>}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>}
              </section>
            </div>
          </div>)}
        </TabsContent>
      </Tabs>

      {cancelando && (
        <CancelarTarifaDialog
          key={`cancelar-${cancelando.clave}`}
          open={cancelacionAbierta}
          onOpenChange={setCancelacionAbierta}
          descripcion={cancelando.descripcion}
          onConfirmar={async (motivo) => { await cancelarTarifa(cancelando.id, motivo); avisarExito("Tarifa cancelada") }}
        />
      )}

      {drawer && (
        <>
          <SectorDrawer
            key={`sector-${drawer.clave}`}
            open={drawerAbierto && drawer.tipo === "sectores"}
            onOpenChange={setDrawerAbierto}
            item={editando.sector}
            sectores={sectores}
            onGuardar={(s) => saved(() => guardarSector(s, drawer.id !== null), "Sector creado")}
          />
          <CalleDrawer
            key={`calle-${drawer.clave}`}
            open={drawerAbierto && drawer.tipo === "calles"}
            onOpenChange={setDrawerAbierto}
            item={editando.calle}
            sectores={sectores}
            calles={calles}
            onGuardar={(c) => saved(() => guardarCalle(c, drawer.id !== null), "Calle creada")}
          />
          <TipoDrawer
            key={`tipo-${drawer.clave}`}
            open={drawerAbierto && drawer.tipo === "tipos"}
            onOpenChange={setDrawerAbierto}
            item={editando.tipo}
            tipos={tipos}
            onGuardar={(value) => saved(() => guardarTipo(value, drawer.id !== null), "Tipo de tarifa creado")}
          />
          <TarifaDrawer
            key={`tarifa-${drawer.clave}`}
            open={drawerAbierto && drawer.tipo === "tarifas"}
            onOpenChange={setDrawerAbierto}
            tipos={tiposActivos}
            tipoInicialId={tipoElegido?.id ?? ""}
            item={editando.tarifa}
            onGuardar={(value) => saved(async () => {
              const original = editando.tarifa
              if (original) {
                // Solo viaja lo que cambió: el servidor decide si la tarifa admite la corrección.
                await editarTarifa(original.id, {
                  ...(value.monto !== original.monto ? { monto: value.monto } : {}),
                  ...(value.desde !== original.desde ? { desde: value.desde } : {}),
                  ...(value.hasta !== original.hasta ? { hasta: value.hasta } : {}),
                })
              } else {
                await guardarTarifa(value)
                setTipoElegidoId(value.tipoId)
              }
            }, "Tarifa creada")}
          />
        </>
      )}
      </>}
      {reporte && <ReporteCatalogos key={reporte.clave} open={reporte.abierto} onOpenChange={(abierto) => setReporte((r) => (r ? { ...r, abierto } : r))} tipo={pestana}
        inicial={{
          busqueda: busqueda[pestana === "tarifas" ? "tipos" : pestana],
          estado: pestana === "tarifas" ? "todos" : (estado[pestana] as "todos" | "activo" | "inactivo") === "activo" ? "activos" : estado[pestana] === "inactivo" ? "inactivos" : "todos",
          sectorId: filtroSector, tipoId: pestana === "tarifas" ? (tipoElegido?.id ?? "todos") : "todos",
        }} />}
    </div>
  )
}
