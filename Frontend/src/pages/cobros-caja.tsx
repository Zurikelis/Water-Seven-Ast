import * as React from "react"
import { useSearchParams } from "react-router"
import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable } from "@/lib/fila-clicable"
import { EyeIcon, HandCoinsIcon, SearchIcon, SearchXIcon } from "lucide-react"

import { MasFiltros, PiePaginacion } from "@/components/cobros/bloques"
import { BuscadorConexion } from "@/components/cobros/buscador-conexion"
import { CobroDrawer } from "@/components/cobros/cobro-drawer"
import { ControlSello } from "@/components/cobros/control-sello"
import { ReciboDrawer } from "@/components/cobros/recibo-drawer"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { useAuth } from "@/components/auth-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useDebounced } from "@/hooks/use-debounced"
import { useModuloJunta } from "@/hooks/use-modulo"
import { pagosRespuestaSchema, type ConexionCobro, type MetodoPago } from "@/lib/modulos/contratos"
import { ETIQUETA_METODO, ETIQUETA_VERIFICACION, VARIANTE_VERIFICACION } from "@/lib/modulos/etiquetas"
import { fechaCorta, lempiras } from "@/lib/modulos/formato"
import { TituloModulo } from "@/components/ayuda-tutorial"

const METODOS = Object.keys(ETIQUETA_METODO) as MetodoPago[]
/** Estados de recibo para los atajos; el plural no se deriva de la etiqueta. */
const ESTADOS_RECIBO = { todos: "Todos", registrado: "Registrados", anulado: "Anulados" } as const

function RecibosEmitidos({ onVer }: { onVer: (id: number) => void }) {
  const [busqueda, setBusqueda] = React.useState("")
  const [metodo, setMetodo] = React.useState("todos")
  const [estado, setEstado] = React.useState<keyof typeof ESTADOS_RECIBO>("todos")
  const [porPagina, setPorPagina] = React.useState(8)
  const [pagina, setPagina] = React.useState(0)
  const texto = useDebounced(busqueda.trim(), 300)
  const pagos = useModuloJunta({
    permiso: "cobros.ver", sub: "/pagos",
    consulta: {
      q: texto || undefined, metodo: metodo === "todos" ? undefined : metodo, estado: estado === "todos" ? undefined : estado,
      limit: porPagina, offset: pagina * porPagina,
    },
    schema: pagosRespuestaSchema,
  })
  const datos = pagos.data
  const filtrosActivos = busqueda !== "" || metodo !== "todos" || estado !== "todos"
  const limpiar = () => { setBusqueda(""); setMetodo("todos"); setEstado("todos"); setPagina(0) }
  return (
    <div className="flex flex-col gap-4">
      {/* Búsqueda y atajos de estado a la vista; el método en «Más filtros». */}
      <BandaFiltros etiqueta="Filtros de recibos">
        <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
          <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput aria-label="Buscar recibo" maxLength={80} placeholder="Recibo, conexión, abonado o referencia…" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(0) }} />
        </InputGroup>
        <Tabs value={estado} onValueChange={(v) => { setEstado(v as keyof typeof ESTADOS_RECIBO); setPagina(0) }}>
          <TabsList aria-label="Estado del recibo">
            {Object.entries(ESTADOS_RECIBO).map(([valor, etiqueta]) => <TabsTrigger key={valor} value={valor}>{etiqueta}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <MasFiltros activos={Number(metodo !== "todos")} onLimpiar={() => { setMetodo("todos"); setPagina(0) }}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="metodo-recibos" className="text-xs text-muted-foreground">Método</Label>
            <Select value={metodo} onValueChange={(v) => { setMetodo(v); setPagina(0) }}>
              <SelectTrigger id="metodo-recibos" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {METODOS.map((m) => <SelectItem key={m} value={m}>{ETIQUETA_METODO[m]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </MasFiltros>
        {filtrosActivos && <Button variant="ghost" onClick={limpiar}>Limpiar</Button>}
        <ControlSello />
      </BandaFiltros>
      <EstadoModulo origen={pagos.origen} error={pagos.error} nombre="los recibos" onReintentar={pagos.reload}>
        {datos && (
          <div className="overflow-hidden rounded-xl border bg-card" aria-busy={pagos.actualizando}>
            <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
              Recibos <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{datos.total}</span>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Recibo</TableHead>
                  <TableHead>Abonado y conexión</TableHead>
                  <TableHead className="hidden md:table-cell">Método</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="w-10"><span className="sr-only">Ver recibo</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {datos.items.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="p-0 whitespace-normal">
                      {filtrosActivos
                        ? <EstadoVacio icono={SearchXIcon} titulo="Ningún recibo coincide" descripcion="Prueba con otra búsqueda o cambia los filtros." accion={<Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>} />
                        : <EstadoVacio icono={HandCoinsIcon} titulo="Aún no hay recibos" descripcion="Los pagos que se registren en la pestaña «Cobrar» aparecerán aquí." />}
                    </TableCell>
                  </TableRow>
                )}
                {datos.items.map((p) => (
                  <TableRow key={p.pagoId} {...filaClicable(() => onVer(p.pagoId))} className={`${filaClicable(() => undefined).className} ${p.estado === "anulado" ? "text-muted-foreground" : ""}`}>
                    <TableCell>
                      <p className="font-mono text-sm">{p.numeroRecibo}</p>
                      <p className="text-xs text-muted-foreground">{fechaCorta(p.fechaPago)}</p>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{p.abonadoNombre}</p>
                      <p className="font-mono text-xs text-muted-foreground">{p.conexionCodigo}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{ETIQUETA_METODO[p.metodo]}</TableCell>
                    <TableCell className="text-right tabular-nums">{lempiras(p.total)}</TableCell>
                    <TableCell>
                      {p.estado === "anulado" ? <Badge variant="destructive">Anulado</Badge> : <Badge variant={VARIANTE_VERIFICACION[p.estadoVerificacion]}>{ETIQUETA_VERIFICACION[p.estadoVerificacion]}</Badge>}
                    </TableCell>
                    <TableCell className="text-right">
                      <AccionesFila nombre={`el recibo ${p.numeroRecibo}`} acciones={[{ etiqueta: "Ver recibo", icono: EyeIcon, onSelect: () => onVer(p.pagoId) }]} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <PiePaginacion total={datos.total} pagina={pagina} porPagina={porPagina} nombre="recibos" onPagina={setPagina} onPorPagina={setPorPagina} />
          </div>
        )}
      </EstadoModulo>
    </div>
  )
}

export default function CobrosCajaPage() {
  const auth = useAuth()
  const [params] = useSearchParams()
  // Elegir una conexión abre el cobro de inmediato; `clave` reinicia el drawer aunque se elija la misma otra vez.
  const [cobro, setCobro] = React.useState<{ conexion: ConexionCobro; clave: number } | null>(null)
  const [cobroAbierto, setCobroAbierto] = React.useState(false)
  const [reinicios, setReinicios] = React.useState(0)
  const elegir = (conexion: ConexionCobro) => { setCobro((c) => ({ conexion, clave: (c?.clave ?? 0) + 1 })); setCobroAbierto(true) }
  /** «Cobrar a otra conexión»: cierra el drawer y deja el buscador limpio y con el foco. */
  const otraConexion = () => { setCobroAbierto(false); setCobro(null); setReinicios((n) => n + 1) }
  const [recibo, setRecibo] = React.useState<{ id: number; clave: number } | null>(null)
  const [abierto, setAbierto] = React.useState(false)
  const verRecibo = (id: number) => { setRecibo((r) => ({ id, clave: (r?.clave ?? 0) + 1 })); setAbierto(true) }
  const puedeCobrar = auth.can("cobros.editar")

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="space-y-1 pt-1">
        <TituloModulo modulo="caja">Caja</TituloModulo>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Recepción de pagos en ventanilla: el monto se aplica a los cargos pendientes del más antiguo al más nuevo y se emite el recibo.
        </p>
      </div>
      <Tabs defaultValue="cobrar" className="gap-4">
        <TabsList>
          <TabsTrigger value="cobrar">Cobrar</TabsTrigger>
          <TabsTrigger value="recibos">Recibos emitidos</TabsTrigger>
        </TabsList>
        <TabsContent value="cobrar" className="flex flex-col gap-6">
          {!puedeCobrar ? (
            <p role="status" className="text-muted-foreground">Tu cuenta puede consultar los recibos, pero no registrar pagos.</p>
          ) : (
            <>
              <section aria-label="Elegir la conexión" className="flex flex-col gap-3">
                <div>
                  <h2 className="text-sm font-medium">¿A quién se le cobra?</h2>
                  <p className="text-xs text-muted-foreground">Busca por código de conexión, nombre o DNI del abonado y elígela para registrar el pago.</p>
                </div>
                <BuscadorConexion key={reinicios} inicial={reinicios === 0 ? (params.get("q") ?? "") : ""} elegirUnica={reinicios === 0 && Boolean(params.get("q"))} elegida={cobro?.conexion ?? null} onElegir={elegir} enfocar={reinicios > 0} />
              </section>
            </>
          )}
        </TabsContent>
        <TabsContent value="recibos"><RecibosEmitidos onVer={verRecibo} /></TabsContent>
      </Tabs>
      {cobro && <CobroDrawer key={cobro.clave} conexion={cobro.conexion} open={cobroAbierto} onOpenChange={setCobroAbierto} onOtraConexion={otraConexion} />}
      {recibo && <ReciboDrawer key={recibo.clave} pagoId={recibo.id} open={abierto} onOpenChange={setAbierto} />}
    </div>
  )
}
