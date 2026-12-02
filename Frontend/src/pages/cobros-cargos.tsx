import * as React from "react"
import { EyeIcon, LinkIcon, ReceiptTextIcon, RotateCcwIcon, SearchIcon, SearchXIcon } from "lucide-react"
import { Link, useNavigate } from "react-router"

import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable } from "@/lib/fila-clicable"

import { FranjaResumen, MasFiltros, PiePaginacion } from "@/components/cobros/bloques"
import { useAuth } from "@/components/auth-provider"
import { CargoDrawer } from "@/components/cobros/cargo-drawer"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useDebounced } from "@/hooks/use-debounced"
import { useModuloJunta } from "@/hooks/use-modulo"
import { cargosRespuestaSchema } from "@/lib/modulos/contratos"
import { ETIQUETA_ESTADO_CARGO, ETIQUETA_TIPO_CARGO, VARIANTE_ESTADO_CARGO } from "@/lib/modulos/etiquetas"
import { fechaCorta, lempiras, periodoCorto, ultimosPeriodos } from "@/lib/modulos/formato"
import { hoyLocal } from "@/lib/operaciones-api"
import { TituloModulo } from "@/components/ayuda-tutorial"

/** Atajos de estado: el plural no se deriva de la etiqueta singular. */
const PLURAL_ESTADO_CARGO = { pendiente: "Pendientes", parcial: "Parciales", pagado: "Pagados", anulado: "Anulados" } as const

export default function CobrosCargosPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [hoy] = React.useState(hoyLocal)
  const periodos = React.useMemo(() => ultimosPeriodos(hoy, 12), [hoy])
  const [busqueda, setBusqueda] = React.useState("")
  const [tipo, setTipo] = React.useState("todos")
  const [estado, setEstado] = React.useState("todos")
  const [periodo, setPeriodo] = React.useState("todos")
  const [porPagina, setPorPagina] = React.useState(8)
  const [pagina, setPagina] = React.useState(0)
  const [seleccion, setSeleccion] = React.useState<{ id: number; clave: number } | null>(null)
  const [abierto, setAbierto] = React.useState(false)
  const texto = useDebounced(busqueda.trim(), 300)

  const cargos = useModuloJunta({
    permiso: "cobros.ver",
    sub: "/cargos",
    consulta: {
      q: texto || undefined,
      tipo: tipo === "todos" ? undefined : tipo,
      estado: estado === "todos" ? undefined : estado,
      periodo: periodo === "todos" ? undefined : periodo,
      limit: porPagina,
      offset: pagina * porPagina,
    },
    schema: cargosRespuestaSchema,
  })
  const datos = cargos.data
  const filtrosActivos = busqueda !== "" || tipo !== "todos" || estado !== "todos" || periodo !== "todos"
  const alElegir = (poner: (valor: string) => void) => (valor: string) => { poner(valor); setPagina(0) }
  const limpiar = () => { setBusqueda(""); setTipo("todos"); setEstado("todos"); setPeriodo("todos"); setPagina(0) }
  const abrir = (id: number) => { setSeleccion((s) => ({ id, clave: (s?.clave ?? 0) + 1 })); setAbierto(true) }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="space-y-1 pt-1">
        <TituloModulo modulo="cargos">Cargos</TituloModulo>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Registro y control de los rubros exigibles a los abonados: mensualidades, pegues, reconexiones y multas.
        </p>
      </div>

      {/* Filtros: búsqueda y atajos de estado a la vista; tipo y período en «Más filtros». */}
      <BandaFiltros etiqueta="Filtros de cargos">
        <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
          <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput aria-label="Buscar cargo" maxLength={100} placeholder="Buscar por conexión, abonado o descripción…" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(0) }} />
        </InputGroup>
        <Tabs value={estado} onValueChange={alElegir(setEstado)}>
          <TabsList aria-label="Estado del cargo">
            <TabsTrigger value="todos">Todos</TabsTrigger>
            {Object.entries(PLURAL_ESTADO_CARGO).map(([valor, etiqueta]) => <TabsTrigger key={valor} value={valor}>{etiqueta}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <MasFiltros activos={Number(tipo !== "todos") + Number(periodo !== "todos")} onLimpiar={() => { setTipo("todos"); setPeriodo("todos"); setPagina(0) }}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tipo-cargos" className="text-xs text-muted-foreground">Tipo</Label>
            <Select value={tipo} onValueChange={alElegir(setTipo)}>
              <SelectTrigger id="tipo-cargos" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los tipos</SelectItem>
                {Object.entries(ETIQUETA_TIPO_CARGO).map(([valor, etiqueta]) => <SelectItem key={valor} value={valor}>{etiqueta}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="periodo-cargos" className="text-xs text-muted-foreground">Período</Label>
            <Select value={periodo} onValueChange={alElegir(setPeriodo)}>
              <SelectTrigger id="periodo-cargos" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                {periodos.map((p) => <SelectItem key={p} value={p}>{periodoCorto(p)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </MasFiltros>
        {filtrosActivos && <Button variant="ghost" onClick={limpiar}><RotateCcwIcon /> Limpiar</Button>}
      </BandaFiltros>

      <EstadoModulo origen={cargos.origen} error={cargos.error} nombre="los cargos" onReintentar={cargos.reload}>
        {datos && (
          <>
            <FranjaResumen
              etiqueta="Resumen de cargos"
              cifras={[
                { titulo: "Pendiente de cobro", valor: lempiras(datos.resumen.pendiente), detalle: "Saldo de los cargos vigentes" },
                { titulo: "Vencidos en mora", valor: lempiras(datos.resumen.vencidos.monto), alerta: datos.resumen.vencidos.cantidad > 0, detalle: `${datos.resumen.vencidos.cantidad} cargos con saldo vencido` },
              ]}
            >
              <p>Cobrado {lempiras(datos.resumen.cobrado)} · {datos.resumen.anulados.cantidad} cargos anulados ({lempiras(datos.resumen.anulados.monto)})</p>
            </FranjaResumen>

            <div className="overflow-hidden rounded-xl border bg-card" aria-busy={cargos.actualizando}>
              <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
                Cargos <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{datos.total}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Abonado y conexión</TableHead>
                    <TableHead className="hidden md:table-cell">Cargo</TableHead>
                    <TableHead className="hidden text-right md:table-cell">Monto</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    <TableHead>Vence</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="w-10"><span className="sr-only">Ver detalle</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {/* El vacío va dentro de la tabla: la pantalla siempre muestra la tabla, también sin cargos. */}
                  {datos.items.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={7} className="p-0 whitespace-normal">
                        {filtrosActivos
                          ? <EstadoVacio icono={SearchXIcon} titulo="Ningún cargo coincide" descripcion="Prueba con otra búsqueda o quita los filtros." accion={<Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>} />
                          : <EstadoVacio icono={ReceiptTextIcon} titulo="Aún no hay cargos" descripcion="Todavía no hay cargos registrados en esta junta. Cuando se emitan, aparecerán aquí." accion={<Button asChild variant="outline"><Link to="/cobros/emision">Ir a Emisión masiva</Link></Button>} />}
                      </TableCell>
                    </TableRow>
                  )}
                  {datos.items.map((c) => {
                    const vencido = c.estado !== "anulado" && c.saldo !== "0.00" && c.fechaVencimiento < hoy
                    const conSaldo = c.estado !== "anulado" && c.saldo !== "0.00"
                    return (
                      <TableRow key={c.cargoId} {...filaClicable(() => abrir(c.cargoId))} className={`${filaClicable(() => undefined).className} ${c.estado === "anulado" ? "text-muted-foreground" : ""}`}>
                        <TableCell>
                          <p className="font-medium">{c.abonadoNombre}</p>
                          <p className="text-xs text-muted-foreground md:hidden">{ETIQUETA_TIPO_CARGO[c.tipo]}{c.periodo ? ` · ${periodoCorto(c.periodo)}` : ""} · {lempiras(c.monto)}</p>
                          <Link
                            to={`/abonados/conexiones/${encodeURIComponent(c.conexionCodigo)}?junta=${auth.juntaId}`}
                            onClick={(e) => e.stopPropagation()}
                            className="font-mono text-xs text-muted-foreground underline-offset-4 hover:underline"
                          >{c.conexionCodigo}</Link>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">{ETIQUETA_TIPO_CARGO[c.tipo]}{c.periodo ? ` · ${periodoCorto(c.periodo)}` : ""}</TableCell>
                        <TableCell className="hidden text-right tabular-nums md:table-cell">{lempiras(c.monto)}</TableCell>
                        <TableCell className={`text-right tabular-nums ${conSaldo ? "font-medium" : ""}`}>{lempiras(c.saldo)}</TableCell>
                        <TableCell className={vencido ? "font-medium text-destructive" : ""}>
                          {fechaCorta(c.fechaVencimiento)}{vencido && <span className="sr-only"> (vencido)</span>}
                        </TableCell>
                        <TableCell><Badge variant={VARIANTE_ESTADO_CARGO[c.estado]}>{ETIQUETA_ESTADO_CARGO[c.estado]}</Badge></TableCell>
                        <TableCell className="text-right">
                          <AccionesFila nombre={`el cargo ${c.cargoId} de ${c.abonadoNombre}`} acciones={[
                            { etiqueta: "Ver cargo", icono: EyeIcon, onSelect: () => abrir(c.cargoId) },
                            { etiqueta: "Ver ficha de la conexión", icono: LinkIcon, onSelect: () => navigate(`/abonados/conexiones/${encodeURIComponent(c.conexionCodigo)}?junta=${auth.juntaId}`) },
                          ]} />
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
              <PiePaginacion total={datos.total} pagina={pagina} porPagina={porPagina} nombre="cargos" onPagina={setPagina} onPorPagina={setPorPagina} />
            </div>
          </>
        )}
      </EstadoModulo>

      {seleccion && <CargoDrawer key={seleccion.clave} cargoId={seleccion.id} open={abierto} onOpenChange={setAbierto} />}
    </div>
  )
}
