import * as React from "react"
import { EyeIcon, FileTextIcon, LockIcon, PauseCircleIcon, PencilIcon, PlugZapIcon, PlusIcon, PowerIcon, SearchIcon, SearchXIcon, UsersIcon } from "lucide-react"
import { Link, useSearchParams } from "react-router"
import { toast } from "sonner"
import { AbonadoDetalleDrawer, AbonadoDrawer } from "@/components/abonado-drawers"
import { useAuth } from "@/components/auth-provider"
import { FormDrawer } from "@/components/catalogo-drawers"
import { ReconectarDrawer, SuspenderDrawer } from "@/components/cobros/suspension-drawers"
import { ReporteAbonados } from "@/components/reportes/reporte-abonados"
import { EstadoModulo } from "@/components/modulo-estado"
import { AccionesFila } from "@/components/acciones-fila"
import { EstadoVacio } from "@/components/estado-vacio"
import { FranjaResumen, MasFiltros, PiePaginacion } from "@/components/cobros/bloques"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useDebounced } from "@/hooks/use-debounced"
import { useOpcionesCatalogo } from "@/hooks/use-opciones-catalogo"
import { sinContenidoSchema, useMutacionOperacion, useOperacion } from "@/hooks/use-abonados-api"
import { enmascararDni, enmascararTelefono } from "@/lib/abonados"
import { abonadoSchema, abonadosListaSchema, type AbonadoApi, type AbonadoInput, type AbonadoUpdate } from "@/lib/modulos/contratos-operacion"
import { morososRespuestaSchema, type Moroso } from "@/lib/modulos/contratos"
import { lempiras } from "@/lib/modulos/formato"
import { TituloModulo } from "@/components/ayuda-tutorial"

/** Atajos de mora. «En mora» y «A suspender» consultan el reporte de morosos (la lista de abonados no trae deuda). */
const MORA = { todos: "Todos", mora: "En mora", suspender: "A suspender" } as const
type Mora = keyof typeof MORA
type Accion = { tipo: "editar" | "ver" | "estado"; item: AbonadoApi | null; id: number; clave: number }
type Pedido =
  | { tipo: "suspender"; moroso: Moroso }
  | { tipo: "reconectar"; conexionId: number; codigo: string; nombre: string }

export default function AbonadosPage() {
  const auth = useAuth()
  const [params] = useSearchParams()
  const opciones = useOpcionesCatalogo()
  const puedeVerMora = auth.can("cobros.ver")
  const [busqueda, setBusqueda] = React.useState("")
  const [estado, setEstado] = React.useState("todos")
  // Enlaces como «Ver abonados a suspender» (Suspensiones, tablero) llegan con ?mora=suspender.
  const moraInicial = params.get("mora")
  const [mora, setMora] = React.useState<Mora>(() => (puedeVerMora && (moraInicial === "mora" || moraInicial === "suspender") ? moraInicial : "todos"))
  const [sector, setSector] = React.useState("todos")
  const [pagina, setPagina] = React.useState(0)
  const [porPagina, setPorPagina] = React.useState(8)
  const search = useDebounced(busqueda.trim(), 300)
  const enMora = puedeVerMora && mora !== "todos"

  const lista = useOperacion("abonados.ver", enMora ? null : "/abonados", abonadosListaSchema, {
    search: search || undefined, estado: estado === "todos" ? undefined : estado, limit: porPagina, offset: pagina * porPagina,
  })
  const morosos = useOperacion("cobros.ver", enMora ? "/morosos" : null, morososRespuestaSchema, {
    q: search || undefined, sectorId: sector === "todos" ? undefined : sector, candidataSuspension: mora === "suspender" || undefined,
    limit: porPagina, offset: pagina * porPagina,
  })
  // Resumen de toda la junta (independiente de los filtros): alimenta la franja de mora.
  const resumen = useOperacion("cobros.ver", "/morosos", morososRespuestaSchema, { limit: 1 }).data?.resumen

  const mutar = useMutacionOperacion()
  const verId = Number(params.get("ver"))
  const [accion, setAccion] = React.useState<Accion | null>(
    () => Number.isInteger(verId) && verId > 0 ? { tipo: "ver", item: null, id: verId, clave: 0 } : null,
  )
  const [abierto, setAbierto] = React.useState(Boolean(accion))
  const abrir = (tipo: Accion["tipo"], item: AbonadoApi | null = null, id = item?.abonadoId ?? 0) => {
    setAccion((a) => ({ tipo, item, id, clave: (a?.clave ?? 0) + 1 }))
    setAbierto(true)
  }
  async function guardar(input: AbonadoInput | AbonadoUpdate) {
    const item = accion?.item
    if (item) {
      const cambios = Object.fromEntries(Object.entries(input).filter(([key, value]) => value !== undefined && value !== item[key as keyof AbonadoApi]))
      if (Object.keys(cambios).length === 0) return
      await mutar(`/abonados/${item.abonadoId}`, "PATCH", cambios, abonadoSchema)
    } else await mutar("/abonados", "POST", input, abonadoSchema)
    toast.success(item ? "Abonado actualizado" : "Abonado registrado")
  }

  const puedeSuspender = auth.can("cobros.suspender")
  const [pedido, setPedido] = React.useState<(Pedido & { clave: number }) | null>(null)
  const [pedidoAbierto, setPedidoAbierto] = React.useState(false)
  // El reporte parte de los filtros que la persona tiene en pantalla; cada apertura lo monta de nuevo con su clave.
  const [reporte, setReporte] = React.useState<{ clave: number } | null>(null)
  const [reporteAbierto, setReporteAbierto] = React.useState(false)
  const abrirReporte = () => { setReporte((r) => ({ clave: (r?.clave ?? 0) + 1 })); setReporteAbierto(true) }
  const pedir =(siguiente: Pedido) => { setPedido((p) => ({ ...siguiente, clave: (p?.clave ?? 0) + 1 })); setPedidoAbierto(true) }

  const filtrosActivos = busqueda !== "" || estado !== "todos" || mora !== "todos" || sector !== "todos"
  const secundarios = enMora ? Number(sector !== "todos") : Number(estado !== "todos")
  const limpiar = () => { setBusqueda(""); setEstado("todos"); setMora("todos"); setSector("todos"); setPagina(0) }
  const alAbrirPorTeclado = (evento: React.KeyboardEvent, abrirFila: () => void) => {
    if (evento.target === evento.currentTarget && (evento.key === "Enter" || evento.key === " ")) { evento.preventDefault(); abrirFila() }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3 pt-1">
        <div className="space-y-1">
          <TituloModulo modulo="abonados">Abonados</TituloModulo>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Personas registradas en la junta, con su estado y sus conexiones. Para ver quiénes deben, usa el filtro «En mora».
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {auth.can("abonados.ver") && <Button variant="outline" onClick={abrirReporte}><FileTextIcon /> Reportes</Button>}
          {auth.can("abonados.crear") && <Button onClick={() => abrir("editar")}><PlusIcon /> Nuevo abonado</Button>}
        </div>
      </div>

      {/* Búsqueda y atajos de mora a la vista; el resto en «Más filtros». */}
      <BandaFiltros etiqueta="Filtros de abonados">
        <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
          <InputGroupAddon><SearchIcon /></InputGroupAddon>
          <InputGroupInput aria-label="Buscar abonado" maxLength={80} placeholder="Buscar por nombre o DNI…" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(0) }} />
        </InputGroup>
        {puedeVerMora && (
          <Tabs value={mora} onValueChange={(v) => { setMora(v as Mora); setPagina(0) }}>
            <TabsList aria-label="Mora">
              {Object.entries(MORA).map(([valor, etiqueta]) => <TabsTrigger key={valor} value={valor}>{etiqueta}</TabsTrigger>)}
            </TabsList>
          </Tabs>
        )}
        <MasFiltros activos={secundarios} onLimpiar={() => { setEstado("todos"); setSector("todos"); setPagina(0) }}>
          {enMora ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sector-abonados" className="text-xs text-muted-foreground">Sector</Label>
              <Select value={sector} onValueChange={(v) => { setSector(v); setPagina(0) }}>
                <SelectTrigger id="sector-abonados" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos los sectores</SelectItem>
                  {opciones.sectores.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="estado-abonados" className="text-xs text-muted-foreground">Estado del abonado</Label>
              <Select value={estado} onValueChange={(v) => { setEstado(v); setPagina(0) }}>
                <SelectTrigger id="estado-abonados" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="activo">Activos</SelectItem>
                  <SelectItem value="inactivo">Inactivos</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </MasFiltros>
        {filtrosActivos && <Button variant="ghost" onClick={limpiar}>Limpiar</Button>}
      </BandaFiltros>

      {puedeVerMora && resumen && (
        <FranjaResumen
          etiqueta="Resumen de mora"
          cifras={[
            { titulo: "Conexiones en mora", valor: String(resumen.conexiones), detalle: `Deuda ${lempiras(resumen.deudaTotal)}` },
            { titulo: "A suspender", valor: String(resumen.candidatas), alerta: resumen.candidatas > 0, detalle: "Superan el límite de meses" },
          ]}
        >
          {!enMora && lista.data && <p>{lista.data.total} abonados en total</p>}
        </FranjaResumen>
      )}

      {enMora ? (
        <EstadoModulo origen={morosos.origen} error={morosos.error} nombre="el reporte de mora" onReintentar={morosos.reload}>
          {morosos.data && (
            <div className="overflow-hidden rounded-xl border bg-card" aria-busy={morosos.actualizando}>
              <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
                {mora === "suspender" ? "Abonados a suspender" : "Abonados en mora"} <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{morosos.data.total}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Abonado</TableHead>
                    <TableHead>Conexión</TableHead>
                    <TableHead className="text-right">Meses</TableHead>
                    <TableHead className="text-right">Deuda</TableHead>
                    <TableHead className="text-right"><span className="sr-only">Acciones</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {morosos.data.items.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={5} className="p-0 whitespace-normal">
                        <EstadoVacio icono={SearchXIcon} titulo="Ningún abonado en mora" descripcion={filtrosActivos ? "Prueba con otra búsqueda o quita los filtros." : "Todas las conexiones están al día."} accion={filtrosActivos ? <Button variant="outline" onClick={limpiar}>Limpiar filtros</Button> : undefined} />
                      </TableCell>
                    </TableRow>
                  )}
                  {morosos.data.items.map((m) => (
                    <TableRow
                      key={m.conexionId} tabIndex={0} onClick={() => abrir("ver", null, m.abonadoId)} onKeyDown={(e) => alAbrirPorTeclado(e, () => abrir("ver", null, m.abonadoId))}
                      className="cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none"
                    >
                      <TableCell>
                        <p className="font-medium">{m.nombreCompleto}</p>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground"><LockIcon className="size-3" aria-hidden="true" />{enmascararDni(m.dni)}</p>
                      </TableCell>
                      <TableCell>
                        <Link
                          to={`/abonados/conexiones/${encodeURIComponent(m.codigo)}?junta=${auth.juntaId}`} onClick={(e) => e.stopPropagation()}
                          className="font-mono text-sm underline-offset-4 hover:underline"
                        >{m.codigo}</Link>
                        {m.estadoConexion === "suspendida" && <Badge variant="outline" className="ml-2">Suspendida</Badge>}
                        <p className="text-xs text-muted-foreground">{m.sector}{m.calle ? ` · ${m.calle}` : ""}</p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {m.mesesAdeudados}
                        {m.candidataSuspension && <Badge variant="destructive" className="ml-2">Suspender</Badge>}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{lempiras(m.deudaTotal)}</TableCell>
                      <TableCell>
                        <AccionesFila nombre={`la conexión ${m.codigo}`} acciones={[
                          { etiqueta: "Ver ficha del abonado", icono: EyeIcon, onSelect: () => abrir("ver", null, m.abonadoId) },
                          puedeSuspender && m.estadoConexion === "activa" && { etiqueta: "Suspender conexión", icono: PauseCircleIcon, destructiva: m.candidataSuspension, separada: true, onSelect: () => pedir({ tipo: "suspender", moroso: m }) },
                          puedeSuspender && m.estadoConexion === "suspendida" && { etiqueta: "Reconectar conexión", icono: PlugZapIcon, separada: true, onSelect: () => pedir({ tipo: "reconectar", conexionId: m.conexionId, codigo: m.codigo, nombre: m.nombreCompleto }) },
                        ]} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PiePaginacion total={morosos.data.total} pagina={pagina} porPagina={porPagina} nombre="conexiones en mora" onPagina={setPagina} onPorPagina={setPorPagina} />
            </div>
          )}
        </EstadoModulo>
      ) : (
        <EstadoModulo origen={lista.origen} error={lista.error} nombre="los abonados" onReintentar={lista.reload}>
          {lista.data && (
            <div className="overflow-hidden rounded-xl border bg-card" aria-busy={lista.actualizando}>
              <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
                Abonados <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{lista.data.total}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Abonado</TableHead>
                    <TableHead className="hidden md:table-cell">Teléfono</TableHead>
                    <TableHead className="hidden sm:table-cell">Conexiones</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right"><span className="sr-only">Acciones</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lista.data.items.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={5} className="p-0 whitespace-normal">
                        {filtrosActivos
                          ? <EstadoVacio icono={SearchXIcon} titulo="Ningún abonado coincide" descripcion="Prueba con otra búsqueda o quita los filtros." accion={<Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>} />
                          : <EstadoVacio icono={UsersIcon} titulo="Aún no hay abonados" descripcion="Registra el primer abonado de la junta para empezar." />}
                      </TableCell>
                    </TableRow>
                  )}
                  {lista.data.items.map((a) => (
                    <TableRow
                      key={a.abonadoId} tabIndex={0} onClick={() => abrir("ver", a)} onKeyDown={(e) => alAbrirPorTeclado(e, () => abrir("ver", a))}
                      className="cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none"
                    >
                      <TableCell>
                        <p className="font-medium">{a.nombreCompleto}</p>
                        <p className="flex items-center gap-1 text-xs text-muted-foreground">
                          <LockIcon className="size-3" aria-hidden="true" />{enmascararDni(a.dni ?? "")}{a.terceraEdad && " · Tercera edad"}
                        </p>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{enmascararTelefono(a.telefono ?? "")}</TableCell>
                      <TableCell className="hidden sm:table-cell"><span className="tabular-nums" aria-label={`Conexiones no canceladas ${a.conexiones}`}>{a.conexiones}</span></TableCell>
                      <TableCell><Badge variant={a.estado === "activo" ? "default" : "secondary"}>{a.estado === "activo" ? "Activo" : "Inactivo"}</Badge></TableCell>
                      <TableCell>
                        <AccionesFila nombre={a.nombreCompleto} acciones={[
                          { etiqueta: "Ver ficha", icono: EyeIcon, onSelect: () => abrir("ver", a) },
                          auth.can("abonados.editar") && { etiqueta: "Editar datos", icono: PencilIcon, separada: true, onSelect: () => abrir("editar", a) },
                          auth.can("abonados.editar") && { etiqueta: a.estado === "activo" ? "Desactivar abonado" : "Activar abonado", icono: PowerIcon, destructiva: a.estado === "activo", onSelect: () => abrir("estado", a) },
                        ]} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PiePaginacion total={lista.data.total} pagina={pagina} porPagina={porPagina} nombre="abonados" onPagina={setPagina} onPorPagina={setPorPagina} />
            </div>
          )}
        </EstadoModulo>
      )}

      {reporte && (
        <ReporteAbonados
          key={reporte.clave} open={reporteAbierto} onOpenChange={setReporteAbierto}
          inicial={{ contenido: puedeVerMora ? mora : "todos", busqueda: busqueda.trim(), estado: estado as "todos" | "activo" | "inactivo", sectorId: sector }}
        />
      )}
      {pedido?.tipo === "suspender" && <SuspenderDrawer key={pedido.clave} open={pedidoAbierto} onOpenChange={setPedidoAbierto} moroso={pedido.moroso} />}
      {pedido?.tipo === "reconectar" && (
        <ReconectarDrawer key={pedido.clave} open={pedidoAbierto} onOpenChange={setPedidoAbierto} conexion={{ conexionId: pedido.conexionId, codigo: pedido.codigo, nombre: pedido.nombre }} />
      )}
      {accion?.tipo === "editar" && <AbonadoDrawer key={accion.clave} open={abierto} onOpenChange={setAbierto} item={accion.item} onGuardar={guardar} />}
      {accion?.tipo === "ver" && (
        <AbonadoDetalleDrawer
          key={accion.clave} open={abierto} onOpenChange={setAbierto} abonadoId={accion.id}
          onEditar={(a) => abrir("editar", a)} onEstado={(a) => abrir("estado", a)}
          extras={puedeSuspender && enMora ? (morosos.data?.items ?? []).filter((m) => m.abonadoId === accion.id).map((m) => m.estadoConexion === "activa"
            ? <Button key={m.conexionId} variant={m.candidataSuspension ? "destructive" : "outline"} onClick={() => pedir({ tipo: "suspender", moroso: m })}><PauseCircleIcon />Suspender {m.codigo}</Button>
            : m.estadoConexion === "suspendida"
              ? <Button key={m.conexionId} variant="outline" onClick={() => pedir({ tipo: "reconectar", conexionId: m.conexionId, codigo: m.codigo, nombre: m.nombreCompleto })}><PlugZapIcon />Reconectar {m.codigo}</Button>
              : null) : undefined}
        />
      )}
      {accion?.tipo === "estado" && accion.item && (
        <FormDrawer
          key={accion.clave} open={abierto} onOpenChange={setAbierto}
          titulo={`${accion.item.estado === "activo" ? "Desactivar" : "Activar"} abonado`} descripcion={accion.item.nombreCompleto}
          etiquetaGuardar="Confirmar estado" valido={auth.can("abonados.editar")}
          onSubmit={async () => {
            await mutar(`/abonados/${accion.item!.abonadoId}/estado`, "PATCH", { activo: accion.item!.estado !== "activo" }, sinContenidoSchema)
            toast.success("Estado del abonado actualizado")
          }}
        >
          <p>El cambio se guardará para este abonado.</p>
        </FormDrawer>
      )}
    </div>
  )
}
