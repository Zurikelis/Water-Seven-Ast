import * as React from "react"
import { EyeIcon, FileTextIcon, PauseCircleIcon, PlugIcon, PlugZapIcon, PlusIcon, SearchIcon, SearchXIcon } from "lucide-react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { ConexionDrawer } from "@/components/abonado-drawers"
import { useCatalogos } from "@/components/catalogos-provider"
import { useAuth } from "@/components/auth-provider"
import { AccionesFila } from "@/components/acciones-fila"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { FranjaResumen, MasFiltros, PiePaginacion } from "@/components/cobros/bloques"
import { ReconectarDrawer, SuspenderDrawer } from "@/components/cobros/suspension-drawers"
import { ReporteConexiones } from "@/components/reportes/reporte-conexiones"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useDebounced } from "@/hooks/use-debounced"
import { useOperacion } from "@/hooks/use-abonados-api"
import { abonadoSchema, conexionesListaSchema, conexionDetalleSchema, ESTADO_CONEXION, type ConexionApi } from "@/lib/modulos/contratos-operacion"
import { morososRespuestaSchema, conexionTarifaDetalleSchema, type Moroso } from "@/lib/modulos/contratos"
import { VARIANTE_ESTADO_CONEXION } from "@/lib/modulos/etiquetas"
import { lempiras } from "@/lib/modulos/formato"
import { TituloModulo } from "@/components/ayuda-tutorial"

/** Atajos de mora. «En mora» y «A suspender» consultan el reporte de morosos (la lista de conexiones no trae deuda). */
const MORA = { todos: "Todas", mora: "En mora", suspender: "A suspender" } as const
type Mora = keyof typeof MORA
type Pedido =
  | { tipo: "suspender"; moroso: Moroso }
  | { tipo: "reconectar"; conexionId: number; codigo: string; nombre: string }

const urlFicha = (codigo: string, juntaId: number | null) => `/abonados/conexiones/${encodeURIComponent(codigo)}?junta=${juntaId}`

/** Fila de la lista: el abonado, la tarifa aplicada y el saldo se piden por conexión (la lista no los trae). */
function FilaConexion({ conexion }: { conexion: ConexionApi }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const catalogos = useCatalogos()
  const abonado = useOperacion("abonados.ver", `/abonados/${conexion.abonadoId}`, abonadoSchema)
  const detalle = useOperacion("conexiones.ver", `/conexiones/${conexion.conexionId}`, conexionDetalleSchema)
  const tarifa = useOperacion("catalogos.ver", `/conexiones-tarifa/${conexion.conexionId}`, conexionTarifaDetalleSchema)
  const ir = () => navigate(urlFicha(conexion.codigo, auth.juntaId))
  const calle = catalogos.calles.find((c) => Number(c.id) === conexion.calleId)?.nombre
  const sector = catalogos.sectores.find((s) => Number(s.id) === conexion.sectorId)?.nombre ?? `Sector #${conexion.sectorId}`
  return (
    <TableRow
      tabIndex={0} onClick={ir} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); ir() } }}
      className="cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none"
    >
      <TableCell>
        <Link to={urlFicha(conexion.codigo, auth.juntaId)} onClick={(e) => e.stopPropagation()} className="font-mono text-sm font-semibold underline-offset-4 hover:underline">{conexion.codigo}</Link>
        <p className="text-xs text-muted-foreground">{abonado.data?.nombreCompleto ?? abonado.error ?? `Abonado #${conexion.abonadoId}`}</p>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <p>{calle ?? "—"}</p>
        <p className="text-xs text-muted-foreground">{sector}</p>
      </TableCell>
      <TableCell>{tarifa.data?.tipoTarifaNombre ?? tarifa.error ?? "—"}</TableCell>
      <TableCell><Badge variant={VARIANTE_ESTADO_CONEXION[conexion.estado]}>{ESTADO_CONEXION[conexion.estado]}</Badge></TableCell>
      <TableCell className="text-right tabular-nums">{detalle.data ? lempiras(detalle.data.saldoPendiente) : detalle.error ?? "—"}</TableCell>
      <TableCell><AccionesFila nombre={`la conexión ${conexion.codigo}`} acciones={[{ etiqueta: "Ver ficha de la conexión", icono: EyeIcon, onSelect: ir }]} /></TableCell>
    </TableRow>
  )
}

export default function ConexionesPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const catalogos = useCatalogos()
  const [params] = useSearchParams()
  const puedeVerMora = auth.can("cobros.ver")
  const puedeSuspender = auth.can("cobros.suspender")
  const [busqueda, setBusqueda] = React.useState("")
  // Enlaces como «Ver conexiones a suspender» llegan con ?mora=suspender.
  const moraInicial = params.get("mora")
  const [mora, setMora] = React.useState<Mora>(() => (puedeVerMora && (moraInicial === "mora" || moraInicial === "suspender") ? moraInicial : "todos"))
  const [estado, setEstado] = React.useState("todos")
  const [sector, setSector] = React.useState("todos")
  const [pagina, setPagina] = React.useState(0)
  const [porPagina, setPorPagina] = React.useState(8)
  const [nueva, setNueva] = React.useState({ abierto: false, clave: 0 })
  const [reporte, setReporte] = React.useState({ abierto: false, clave: 0 })
  const [pedido, setPedido] = React.useState<(Pedido & { clave: number }) | null>(null)
  const [pedidoAbierto, setPedidoAbierto] = React.useState(false)
  const search = useDebounced(busqueda.trim(), 300)
  const enMora = puedeVerMora && mora !== "todos"

  const lista = useOperacion("conexiones.ver", enMora ? null : "/conexiones", conexionesListaSchema, {
    search: search || undefined, estado: estado === "todos" ? undefined : estado, sectorId: sector === "todos" ? undefined : Number(sector), limit: porPagina, offset: pagina * porPagina,
  })
  const morosos = useOperacion("cobros.ver", enMora ? "/morosos" : null, morososRespuestaSchema, {
    q: search || undefined, sectorId: sector === "todos" ? undefined : sector, candidataSuspension: mora === "suspender" || undefined, limit: porPagina, offset: pagina * porPagina,
  })
  // Resumen de toda la junta (independiente de los filtros): alimenta la franja de mora.
  const resumen = useOperacion("cobros.ver", "/morosos", morososRespuestaSchema, { limit: 1 }).data?.resumen

  const pedir = (siguiente: Pedido) => { setPedido((p) => ({ ...siguiente, clave: (p?.clave ?? 0) + 1 })); setPedidoAbierto(true) }
  const secundarios = Number(sector !== "todos") + (enMora ? 0 : Number(estado !== "todos"))
  const filtrosActivos = busqueda !== "" || mora !== "todos" || estado !== "todos" || sector !== "todos"
  const limpiar = () => { setBusqueda(""); setMora("todos"); setEstado("todos"); setSector("todos"); setPagina(0) }
  const alTeclado = (evento: React.KeyboardEvent, ir: () => void) => {
    if (evento.target === evento.currentTarget && (evento.key === "Enter" || evento.key === " ")) { evento.preventDefault(); ir() }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3 pt-1">
        <div className="space-y-1">
          <TituloModulo modulo="conexiones">Conexiones</TituloModulo>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Conexiones de agua de la junta, con su abonado, su tarifa y su saldo. Para ver cuáles deben, usa el filtro «En mora».
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setReporte((r) => ({ abierto: true, clave: r.clave + 1 }))}><FileTextIcon /> Reportes</Button>
          {auth.can("conexiones.crear") && <Button onClick={() => setNueva((d) => ({ abierto: true, clave: d.clave + 1 }))}><PlusIcon /> Nueva conexión</Button>}
        </div>
      </div>

      {/* Búsqueda y atajos de mora a la vista; estado y sector en «Más filtros». */}
      <BandaFiltros etiqueta="Filtros de conexiones">
        <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
          <InputGroupAddon><SearchIcon /></InputGroupAddon>
          <InputGroupInput aria-label="Buscar conexión" maxLength={80} placeholder="Código o dirección…" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(0) }} />
        </InputGroup>
        {puedeVerMora && (
          <Tabs value={mora} onValueChange={(v) => { setMora(v as Mora); setPagina(0) }}>
            <TabsList aria-label="Mora">
              {Object.entries(MORA).map(([valor, etiqueta]) => <TabsTrigger key={valor} value={valor}>{etiqueta}</TabsTrigger>)}
            </TabsList>
          </Tabs>
        )}
        <MasFiltros activos={secundarios} onLimpiar={() => { setEstado("todos"); setSector("todos"); setPagina(0) }}>
          {!enMora && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="estado-conexiones" className="text-xs text-muted-foreground">Estado de la conexión</Label>
              <Select value={estado} onValueChange={(v) => { setEstado(v); setPagina(0) }}>
                <SelectTrigger id="estado-conexiones" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {Object.entries(ESTADO_CONEXION).map(([valor, etiqueta]) => <SelectItem key={valor} value={valor}>{etiqueta}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sector-conexiones" className="text-xs text-muted-foreground">Sector</Label>
            <Select value={sector} onValueChange={(v) => { setSector(v); setPagina(0) }}>
              <SelectTrigger id="sector-conexiones" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los sectores</SelectItem>
                {catalogos.sectores.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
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
          <p><Link to={`/suspensiones?junta=${auth.juntaId}`} className="font-medium text-foreground underline-offset-4 hover:underline">Ver historial de suspensiones →</Link></p>
        </FranjaResumen>
      )}

      {enMora ? (
        <EstadoModulo origen={morosos.origen} error={morosos.error} nombre="el reporte de mora" onReintentar={morosos.reload}>
          {morosos.data && (
            <div className="overflow-hidden rounded-xl border bg-card" aria-busy={morosos.actualizando}>
              <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
                {mora === "suspender" ? "Conexiones a suspender" : "Conexiones en mora"} <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{morosos.data.total}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Conexión</TableHead>
                    <TableHead className="hidden md:table-cell">Ubicación</TableHead>
                    <TableHead className="text-right">Meses</TableHead>
                    <TableHead className="text-right">Deuda</TableHead>
                    <TableHead className="text-right"><span className="sr-only">Acciones</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {morosos.data.items.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={5} className="p-0 whitespace-normal">
                        <EstadoVacio icono={SearchXIcon} titulo="Ninguna conexión en mora" descripcion={filtrosActivos ? "Prueba con otra búsqueda o quita los filtros." : "Todas las conexiones están al día."} accion={filtrosActivos ? <Button variant="outline" onClick={limpiar}>Limpiar filtros</Button> : undefined} />
                      </TableCell>
                    </TableRow>
                  )}
                  {morosos.data.items.map((m) => (
                    <TableRow
                      key={m.conexionId} tabIndex={0} onClick={() => navigate(urlFicha(m.codigo, auth.juntaId))} onKeyDown={(e) => alTeclado(e, () => navigate(urlFicha(m.codigo, auth.juntaId)))}
                      className="cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none"
                    >
                      <TableCell>
                        <Link to={urlFicha(m.codigo, auth.juntaId)} onClick={(e) => e.stopPropagation()} className="font-mono text-sm font-semibold underline-offset-4 hover:underline">{m.codigo}</Link>
                        {m.estadoConexion === "suspendida" && <Badge variant="outline" className="ml-2">Suspendida</Badge>}
                        <p className="text-xs text-muted-foreground">{m.nombreCompleto}</p>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <p>{m.calle ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">{m.sector}</p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {m.mesesAdeudados}
                        {m.candidataSuspension && <Badge variant="destructive" className="ml-2">Suspender</Badge>}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">{lempiras(m.deudaTotal)}</TableCell>
                      <TableCell>
                        <AccionesFila nombre={`la conexión ${m.codigo}`} acciones={[
                          { etiqueta: "Ver ficha de la conexión", icono: EyeIcon, onSelect: () => navigate(urlFicha(m.codigo, auth.juntaId)) },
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
        <EstadoModulo origen={lista.origen} error={lista.error} nombre="las conexiones" onReintentar={lista.reload}>
          {lista.data && (
            <div className="overflow-hidden rounded-xl border bg-card" aria-busy={lista.actualizando}>
              <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
                Conexiones <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{lista.data.total}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Conexión</TableHead>
                    <TableHead className="hidden md:table-cell">Ubicación</TableHead>
                    <TableHead>Tarifa</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    <TableHead className="text-right"><span className="sr-only">Acciones</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lista.data.items.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={6} className="p-0 whitespace-normal">
                        {filtrosActivos
                          ? <EstadoVacio icono={SearchXIcon} titulo="Ninguna conexión coincide" descripcion="Prueba con otra búsqueda o quita los filtros." accion={<Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>} />
                          : <EstadoVacio icono={PlugIcon} titulo="Aún no hay conexiones" descripcion="Registra la primera conexión de la junta para empezar a cobrar." />}
                      </TableCell>
                    </TableRow>
                  )}
                  {lista.data.items.map((c) => <FilaConexion key={c.conexionId} conexion={c} />)}
                </TableBody>
              </Table>
              <PiePaginacion total={lista.data.total} pagina={pagina} porPagina={porPagina} nombre="conexiones" onPagina={setPagina} onPorPagina={setPorPagina} />
            </div>
          )}
        </EstadoModulo>
      )}

      {reporte.clave > 0 && (
        <ReporteConexiones key={reporte.clave} open={reporte.abierto} onOpenChange={(abierto) => setReporte((r) => ({ ...r, abierto }))}
          inicial={{ contenido: enMora ? (mora === "suspender" ? "suspender" : "mora") : "todas", busqueda: busqueda.trim(), estado: estado as "todos", sectorId: sector }} />
      )}
      {nueva.clave > 0 && <ConexionDrawer key={nueva.clave} open={nueva.abierto} onOpenChange={(abierto) => setNueva((d) => ({ ...d, abierto }))} />}
      {pedido?.tipo === "suspender" && <SuspenderDrawer key={pedido.clave} open={pedidoAbierto} onOpenChange={setPedidoAbierto} moroso={pedido.moroso} />}
      {pedido?.tipo === "reconectar" && (
        <ReconectarDrawer key={pedido.clave} open={pedidoAbierto} onOpenChange={setPedidoAbierto} conexion={{ conexionId: pedido.conexionId, codigo: pedido.codigo, nombre: pedido.nombre }} />
      )}
    </div>
  )
}
