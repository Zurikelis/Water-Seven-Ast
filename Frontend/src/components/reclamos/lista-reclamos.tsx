import { rangoInvertido, MENSAJE_RANGO } from "@/lib/validaciones"
import { CampoFecha } from "@/components/campo-fecha"
import * as React from "react"
import { ChevronRightIcon, FileTextIcon, MessageSquareIcon, PencilIcon, PlusIcon, SearchIcon, SearchXIcon } from "lucide-react"
import { Link } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { FranjaResumen, MasFiltros, PiePaginacion } from "@/components/cobros/bloques"
import { EstadoVacio } from "@/components/estado-vacio"
import { EstadoModulo } from "@/components/modulo-estado"
import { ReporteReclamos } from "@/components/reportes/reporte-reclamos"
import { GestionarReclamoDrawer, NuevoReclamoDrawer } from "@/components/reclamo-drawers"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useOperacion } from "@/hooks/use-abonados-api"
import { api } from "@/lib/api"
import { categoriasReclamo, estadosReclamo, reclamoSchema, reclamosRespuestaSchema, tiposReclamo, type ReclamoApi } from "@/lib/modulos/contratos-reclamos"
import { fechaHora } from "@/lib/modulos/formato"

type Estado = "todos" | ReclamoApi["estado"]
/** Atajos de estado; la clave del resumen del servidor es distinta (camelCase y plural). */
const ESTADOS: { valor: Estado; etiqueta: string; resumen?: "abiertos" | "enProceso" | "resueltos" | "rechazados" }[] = [
  { valor: "todos", etiqueta: "Todos" },
  { valor: "abierto", etiqueta: "Abiertos", resumen: "abiertos" },
  { valor: "en_proceso", etiqueta: "En proceso", resumen: "enProceso" },
  { valor: "resuelto", etiqueta: "Resueltos", resumen: "resueltos" },
  { valor: "rechazado", etiqueta: "Rechazados", resumen: "rechazados" },
]
const FILTROS_INICIALES = { categoria: "todos", tipo: "todos", desde: "", hasta: "" }

/**
 * Lista de reclamos de la junta. Sin `conexion` muestra los de toda la junta (con el resumen y los conteos del servidor);
 * con `conexion` filtra por ella y ofrece «Nuevo reclamo». La usan la pantalla «Reclamos» y la pestaña de la ficha.
 */
export function ListaReclamos({ conexion, reporteAbierto, onReporteOpenChange }: {
  conexion?: { id: number; codigo: string }
  reporteAbierto?: boolean
  onReporteOpenChange?: (abierto: boolean) => void
}) {
  const auth = useAuth()
  return <PanelReclamos
    key={`${auth.identityKey}:${auth.juntaId}:${conexion?.id ?? "junta"}`}
    conexion={conexion}
    reporteAbierto={reporteAbierto}
    onReporteOpenChange={onReporteOpenChange}
  />
}

function PanelReclamos({ conexion, reporteAbierto, onReporteOpenChange }: {
  conexion?: { id: number; codigo: string }
  reporteAbierto?: boolean
  onReporteOpenChange?: (abierto: boolean) => void
}) {
  const auth = useAuth()
  const global = !conexion
  const [pagina, setPagina] = React.useState(0)
  const [porPagina, setPorPagina] = React.useState(8)
  const [q, setQ] = React.useState("")
  const [estado, setEstado] = React.useState<Estado>("todos")
  const [filtros, setFiltros] = React.useState(FILTROS_INICIALES)
  const [seleccion, setSeleccion] = React.useState<{ modo: "nuevo" | "editar" | "ver"; item: ReclamoApi | null; key: number } | null>(null)
  const [abierto, setAbierto] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [cargando, setCargando] = React.useState(false)
  const controller = React.useRef<AbortController | null>(null)
  const clave = React.useRef(0) // reinicia el drawer en cada apertura
  React.useEffect(() => () => controller.current?.abort(), [])
  const base = `/juntas/${auth.juntaId}/reclamos`
  const sinFiltro = (v: string) => (v === "todos" || v === "" ? undefined : v)
  const lista = useOperacion("reclamos.ver", "/reclamos", reclamosRespuestaSchema, {
    conexionId: conexion?.id, q: q.trim() || undefined, estado: sinFiltro(estado), categoria: sinFiltro(filtros.categoria), tipo: sinFiltro(filtros.tipo),
    desde: sinFiltro(filtros.desde), hasta: sinFiltro(filtros.hasta), limit: porPagina, offset: pagina * porPagina,
  })
  const datos = lista.data
  const secundarios = Number(filtros.categoria !== "todos") + Number(filtros.tipo !== "todos") + Number(filtros.desde !== "") + Number(filtros.hasta !== "")
  const filtrosActivos = q !== "" || estado !== "todos" || secundarios > 0
  const limpiar = () => { setQ(""); setEstado("todos"); setFiltros(FILTROS_INICIALES); setPagina(0) }
  const puedeCrear = auth.can("reclamos.crear")

  async function abrir(modo: "nuevo" | "editar" | "ver", id?: number) {
    if (cargando) return
    setError(null)
    if (modo === "nuevo") { setSeleccion({ modo, item: null, key: ++clave.current }); setAbierto(true); return }
    const abort = new AbortController(); controller.current?.abort(); controller.current = abort; setCargando(true)
    try {
      const item = reclamoSchema.parse(await api(`${base}/${id}`, { signal: abort.signal }))
      if (!abort.signal.aborted) { setSeleccion({ modo, item, key: ++clave.current }); setAbierto(true) }
    } catch (reason) { if (!abort.signal.aborted) setError(reason instanceof Error ? reason.message : "No se pudo abrir el reclamo.") }
    finally { if (!abort.signal.aborted) setCargando(false) }
  }
  const alTeclado = (evento: React.KeyboardEvent, id: number) => {
    if (evento.target === evento.currentTarget && (evento.key === "Enter" || evento.key === " ")) { evento.preventDefault(); void abrir("ver", id) }
  }
  const selectorCatalogo = (clave: "categoria" | "tipo", etiqueta: string, valores: Record<string, string>) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`filtro-${clave}`} className="text-xs text-muted-foreground">{etiqueta}</Label>
      <Select value={filtros[clave]} onValueChange={(v) => { setFiltros((f) => ({ ...f, [clave]: v })); setPagina(0) }}>
        <SelectTrigger id={`filtro-${clave}`} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="todos">Todos</SelectItem>
          {Object.entries(valores).map(([v, t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      {error && <p role="alert" className="text-destructive">{error} Intenta abrir el reclamo de nuevo.</p>}

      {/* Búsqueda y atajos de estado a la vista; categoría, tipo y fechas en «Más filtros». */}
      <BandaFiltros etiqueta="Filtros de reclamos">
        <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
          <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput aria-label="Buscar reclamos" maxLength={100} placeholder="Buscar por descripción, abonado o conexión…" value={q} onChange={(e) => { setQ(e.target.value); setPagina(0) }} />
        </InputGroup>
        <Tabs value={estado} onValueChange={(v) => { setEstado(v as Estado); setPagina(0) }}>
          <TabsList aria-label="Estado del reclamo">
            {ESTADOS.map(({ valor, etiqueta, resumen }) => (
              <TabsTrigger key={valor} value={valor}>{etiqueta}{global && datos && resumen ? ` (${datos.resumen[resumen]})` : ""}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <MasFiltros activos={secundarios} onLimpiar={() => { setFiltros(FILTROS_INICIALES); setPagina(0) }}>
          {selectorCatalogo("categoria", "Categoría", categoriasReclamo)}
          {selectorCatalogo("tipo", "Tipo de problema", tiposReclamo)}
          {(["desde", "hasta"] as const).map((clave) => (
            <div key={clave} className="flex flex-col gap-1.5">
              <Label htmlFor={`reclamos-${clave}`} className="text-xs text-muted-foreground">{clave === "desde" ? "Desde" : "Hasta"}</Label>
              <CampoFecha id={`reclamos-${clave}`} value={filtros[clave]} aria-invalid={rangoInvertido(filtros.desde, filtros.hasta)} onChange={(fecha) => { setFiltros((f) => ({ ...f, [clave]: fecha })); setPagina(0) }} />
            </div>
          ))}
          {rangoInvertido(filtros.desde, filtros.hasta) && <p role="alert" className="w-full text-sm text-destructive">{MENSAJE_RANGO}</p>}
        </MasFiltros>
        {filtrosActivos && <Button variant="ghost" onClick={limpiar}>Limpiar</Button>}
        {global && onReporteOpenChange && auth.can("reclamos.ver") && (
          <Button variant="outline" onClick={() => onReporteOpenChange(true)}>
            <FileTextIcon /> Reportes
          </Button>
        )}
        {conexion && puedeCrear && <Button className="ml-auto" onClick={() => void abrir("nuevo")}><PlusIcon /> Nuevo reclamo</Button>}
      </BandaFiltros>

      <EstadoModulo origen={lista.origen} error={lista.error} nombre="los reclamos" onReintentar={lista.reload}>
        {datos && (
          <>
            {global && (
              <FranjaResumen
                etiqueta="Resumen de reclamos"
                cifras={[
                  { titulo: "Abiertos", valor: String(datos.resumen.abiertos), alerta: datos.resumen.abiertos > 0, detalle: "Esperan respuesta" },
                  { titulo: "En proceso", valor: String(datos.resumen.enProceso), detalle: "En atención" },
                ]}
              >
                <p>{datos.resumen.resueltos} {datos.resumen.resueltos === 1 ? "resuelto" : "resueltos"} · {datos.resumen.rechazados} {datos.resumen.rechazados === 1 ? "rechazado" : "rechazados"}</p>
              </FranjaResumen>
            )}
            <div className="overflow-hidden rounded-xl border bg-card" aria-busy={lista.actualizando}>
              <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
                {global ? "Reclamos" : "Reclamos de esta conexión"} <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{datos.total}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reclamo</TableHead>
                    {global && <TableHead className="hidden md:table-cell">Conexión y abonado</TableHead>}
                    <TableHead className="hidden sm:table-cell">Fecha</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right"><span className="sr-only">Acciones</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {datos.items.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={global ? 5 : 4} className="p-0 whitespace-normal">
                        {filtrosActivos
                          ? <EstadoVacio icono={SearchXIcon} titulo="Ningún reclamo coincide" descripcion="Prueba con otra búsqueda o quita los filtros." accion={<Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>} />
                          : <EstadoVacio icono={MessageSquareIcon} titulo="Sin reclamos" descripcion={global ? "Todavía no hay reclamos, solicitudes ni consultas registradas en esta junta." : "Esta conexión no tiene reclamos registrados."} />}
                      </TableCell>
                    </TableRow>
                  )}
                  {datos.items.map((r) => (
                    <TableRow
                      key={r.reclamoId} tabIndex={0} onClick={() => void abrir("ver", r.reclamoId)} onKeyDown={(e) => alTeclado(e, r.reclamoId)}
                      className="cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none"
                    >
                      <TableCell className="max-w-72 whitespace-normal">
                        <p className="font-medium">{tiposReclamo[r.tipo]} <span className="font-normal text-muted-foreground">· {categoriasReclamo[r.categoria]}</span></p>
                        <p className="line-clamp-1 text-xs text-muted-foreground">{r.descripcion}</p>
                      </TableCell>
                      {global && (
                        <TableCell className="hidden md:table-cell">
                          {r.conexionCodigo ? (
                            <>
                              <Link
                                to={`/abonados/conexiones/${encodeURIComponent(r.conexionCodigo)}?junta=${auth.juntaId}`} onClick={(e) => e.stopPropagation()}
                                className="font-mono text-sm underline-offset-4 hover:underline"
                              >{r.conexionCodigo}</Link>
                              {r.abonadoNombre && <p className="text-xs text-muted-foreground">{r.abonadoNombre}</p>}
                            </>
                          ) : <span className="text-sm text-muted-foreground">Sin conexión</span>}
                        </TableCell>
                      )}
                      <TableCell className="hidden text-sm sm:table-cell">{fechaHora(r.fecha)}</TableCell>
                      <TableCell>
                        <Badge variant={r.estado === "resuelto" ? "default" : r.estado === "en_proceso" ? "secondary" : r.estado === "rechazado" ? "destructive" : "outline"}>{estadosReclamo[r.estado]}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-0.5">
                          {puedeCrear && r.estado === "abierto" && (global ? r.conexionId !== null : true) && (
                            <Button variant="ghost" size="icon" className="size-8" disabled={cargando} aria-label={`Editar reclamo #${r.reclamoId}`} onClick={(e) => { e.stopPropagation(); void abrir("editar", r.reclamoId) }}>
                              <PencilIcon />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" className="size-8" disabled={cargando} aria-label={`Ver reclamo #${r.reclamoId}`} onClick={(e) => { e.stopPropagation(); void abrir("ver", r.reclamoId) }}>
                            <ChevronRightIcon />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PiePaginacion total={datos.total} pagina={pagina} porPagina={porPagina} nombre="reclamos" onPagina={setPagina} onPorPagina={setPorPagina} />
            </div>
          </>
        )}
      </EstadoModulo>

      {seleccion && (seleccion.modo === "ver" && seleccion.item
        ? <GestionarReclamoDrawer key={seleccion.key} open={abierto} onOpenChange={setAbierto} base={base} onGuardado={lista.reload} reclamo={seleccion.item} puedeResponder={auth.can("reclamos.responder")} puedeFoto={puedeCrear} />
        : <NuevoReclamoDrawer
            key={seleccion.key} open={abierto} onOpenChange={setAbierto} base={base} onGuardado={lista.reload} reclamo={seleccion.item}
            conexionId={seleccion.item?.conexionId ?? conexion?.id ?? 0} conexionCodigo={seleccion.item?.conexionCodigo ?? conexion?.codigo ?? ""}
          />)}
      {reporteAbierto && onReporteOpenChange && global && <ReporteReclamos open onOpenChange={onReporteOpenChange} inicial={{
        busqueda: q,
        estado,
        categoria: filtros.categoria,
        tipo: filtros.tipo,
        desde: filtros.desde,
        hasta: filtros.hasta,
      }} />}
    </div>
  )
}
