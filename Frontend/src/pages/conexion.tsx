import * as React from "react"
import { ArrowLeftIcon, HandCoinsIcon, PencilIcon } from "lucide-react"
import { Link, useParams, useSearchParams } from "react-router"
import { CambiarEstadoDrawer, ConexionEditarDrawer, type AccionConexion } from "@/components/abonado-drawers"
import { useAuth } from "@/components/auth-provider"
import { useCatalogos } from "@/components/catalogos-provider"
import { EstadoModulo } from "@/components/modulo-estado"
import { ReclamosConexion } from "@/components/reclamos-conexion"
import { ReciboDrawer } from "@/components/cobros/recibo-drawer"
import { PiePaginacion } from "@/components/cobros/bloques"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useConexionPorCodigo, useOperacion } from "@/hooks/use-abonados-api"
import { filaClicable } from "@/lib/fila-clicable"
import { abonadoSchema, historialConexionSchema, ESTADO_CONEXION, type ConexionDetalleApi, type ReconexionApi } from "@/lib/modulos/contratos-operacion"
import { cargosRespuestaSchema, pagosRespuestaSchema, conexionTarifaDetalleSchema } from "@/lib/modulos/contratos"
import { ETIQUETA_ESTADO_CARGO, ETIQUETA_METODO, ETIQUETA_TIPO_CARGO, ETIQUETA_VERIFICACION, VARIANTE_ESTADO_CARGO, VARIANTE_ESTADO_CONEXION, VARIANTE_VERIFICACION } from "@/lib/modulos/etiquetas"
import { fechaCorta, fechaHora, lempiras } from "@/lib/modulos/formato"

const PESTANAS = [
  ["datos", "Datos"], ["cuenta", "Estado de cuenta"], ["pagos", "Pagos"], ["historial", "Historial de estados"],
  ["reclamos", "Reclamos"],
] as const

/** Bloque de la ficha: título y explicación a la izquierda, contenido a la derecha, separado del siguiente por una línea. */
function Bloque({ id, titulo, texto, children }: { id: string; titulo: string; texto?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-4 py-6 lg:grid-cols-[14rem_1fr] lg:gap-8">
      <div className="space-y-1">
        <h2 id={id} className="text-sm font-semibold">{titulo}</h2>
        {texto && <p className="text-sm text-muted-foreground">{texto}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function Datos({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map(([k, v]) => <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="font-medium">{v}</dd></div>)}
    </dl>
  )
}

/** Encabezado de una lista dentro de una pestaña: título, resumen y las líneas que la enmarcan. */
function CabeceraLista({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b py-3">
      <h2 className="text-sm font-semibold">{titulo}</h2>
      <p className="text-sm text-muted-foreground">{texto}</p>
    </div>
  )
}

function HistorialConexion({ conexionId }: { conexionId: number }) {
  const auth = useAuth()
  const [pagina, setPagina] = React.useState(0)
  const porPagina = 8
  const historial = useOperacion("bitacora.ver", "/bitacora", historialConexionSchema, {
    tabla: "conexiones", registroId: conexionId, limit: porPagina + 1, offset: pagina * porPagina,
  })
  if (!auth.can("bitacora.ver")) {
    return <p role="alert" className="text-muted-foreground">El historial no está disponible para su rol.</p>
  }
  const eventos = historial.data?.slice(0, porPagina) ?? []
  return <EstadoModulo origen={historial.origen} error={historial.error} nombre="el historial" onReintentar={historial.reload}>
    {historial.data && <div>
      <CabeceraLista titulo="Historial de estados" texto="Cada cambio de estado de la conexión, del más reciente al más antiguo." />
      <Table aria-busy={historial.actualizando}>
        <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Acción</TableHead><TableHead>Usuario</TableHead></TableRow></TableHeader>
        <TableBody>
          {eventos.length === 0 && <TableRow><TableCell colSpan={3} className="py-10 text-center text-muted-foreground">Sin cambios registrados.</TableCell></TableRow>}
          {eventos.map(evento => <TableRow key={evento.id}>
            <TableCell>{fechaHora(evento.fecha.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"))}</TableCell>
            <TableCell>{evento.accion}</TableCell>
            <TableCell>{evento.usuarioId === null ? "Sistema" : `Usuario #${evento.usuarioId}`}</TableCell>
          </TableRow>)}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between gap-3 border-t py-3">
        <p role="status" className="text-sm text-muted-foreground">{historial.actualizando ? "Cargando el historial…" : `Página ${pagina + 1}`}</p>
        <div className="flex gap-2">
          <Button variant="outline" disabled={pagina === 0 || historial.actualizando} onClick={() => setPagina(pagina - 1)}>Anterior</Button>
          <Button variant="outline" disabled={historial.data.length <= porPagina || historial.actualizando} onClick={() => setPagina(pagina + 1)}>Siguiente</Button>
        </div>
      </div>
    </div>}
  </EstadoModulo>
}

function CuentaConexion({ conexion }: { conexion: ConexionDetalleApi }) {
  const [pagina, setPagina] = React.useState(0)
  const [porPagina, setPorPagina] = React.useState(8)
  const cargos = useOperacion("cobros.ver", "/cargos", cargosRespuestaSchema, { conexionId: conexion.conexionId, limit: porPagina, offset: pagina * porPagina })
  return <EstadoModulo origen={cargos.origen} error={cargos.error} nombre="los cargos" onReintentar={cargos.reload}>
    {cargos.data && <div>
      <CabeceraLista titulo="Cargos" texto={`${cargos.data.total} cargos · ${conexion.mesesAdeudados} mensualidades adeudadas`} />
      <div aria-busy={cargos.actualizando}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Concepto</TableHead>
              <TableHead>Emisión</TableHead>
              <TableHead>Vence</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="text-right">Saldo</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cargos.data.items.length === 0 && <TableRow>
              <TableCell colSpan={6} className="py-12 text-center text-muted-foreground">Esta conexión todavía no tiene cargos.</TableCell>
            </TableRow>}
            {cargos.data.items.map(c => <TableRow key={c.cargoId}>
              <TableCell className="font-medium">{c.descripcion ?? ETIQUETA_TIPO_CARGO[c.tipo]}</TableCell>
              <TableCell>{fechaCorta(c.fechaEmision)}</TableCell>
              <TableCell>{fechaCorta(c.fechaVencimiento)}</TableCell>
              <TableCell className="text-right tabular-nums">{lempiras(c.monto)}</TableCell>
              <TableCell className="text-right tabular-nums">{lempiras(c.saldo)}</TableCell>
              <TableCell><Badge variant={VARIANTE_ESTADO_CARGO[c.estado]}>{ETIQUETA_ESTADO_CARGO[c.estado]}</Badge></TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      </div>
      <PiePaginacion total={cargos.data.total} pagina={pagina} porPagina={porPagina} nombre="cargos" onPagina={setPagina} onPorPagina={setPorPagina} />
    </div>}
  </EstadoModulo>
}

function PagosConexion({ conexionId, onVer }: { conexionId: number; onVer: (pagoId: number) => void }) {
  const [pagina, setPagina] = React.useState(0)
  const [porPagina, setPorPagina] = React.useState(8)
  const pagos = useOperacion("cobros.ver", "/pagos", pagosRespuestaSchema, { conexionId, limit: porPagina, offset: pagina * porPagina })
  return <EstadoModulo origen={pagos.origen} error={pagos.error} nombre="los pagos" onReintentar={pagos.reload}>
    {pagos.data && <div>
      <CabeceraLista titulo="Pagos" texto={`${pagos.data.total} pagos registrados`} />
      <div aria-busy={pagos.actualizando}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Recibo</TableHead>
              <TableHead>Referencia</TableHead>
              <TableHead>Método</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Verificación</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagos.data.items.length === 0 && <TableRow>
              <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">Esta conexión todavía no tiene pagos.</TableCell>
            </TableRow>}
            {pagos.data.items.map(p => <TableRow key={p.pagoId} {...filaClicable(() => onVer(p.pagoId))}>
              <TableCell>{fechaCorta(p.fechaPago)}</TableCell>
              <TableCell className="font-mono text-sm">{p.numeroRecibo}</TableCell>
              <TableCell>{p.referenciaComprobante ?? "—"}</TableCell>
              <TableCell>{ETIQUETA_METODO[p.metodo]}</TableCell>
              <TableCell className="text-right tabular-nums">{lempiras(p.total)}</TableCell>
              <TableCell><Badge variant={VARIANTE_VERIFICACION[p.estadoVerificacion]}>{ETIQUETA_VERIFICACION[p.estadoVerificacion]}</Badge></TableCell>
              <TableCell><Badge variant={p.estado === "registrado" ? "default" : "destructive"}>{p.estado === "registrado" ? "Registrado" : "Anulado"}</Badge></TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      </div>
      <PiePaginacion total={pagos.data.total} pagina={pagina} porPagina={porPagina} nombre="pagos" onPagina={setPagina} onPorPagina={setPorPagina} />
    </div>}
  </EstadoModulo>
}

export default function ConexionPage() {
  const { codigo = "" } = useParams()
  return <ConexionContenido key={codigo} codigo={codigo} />
}

function ConexionContenido({ codigo }: { codigo: string }) {
  const auth = useAuth()
  const catalogos = useCatalogos()
  const [params, setParams] = useSearchParams()
  const detalle = useConexionPorCodigo(codigo)
  const conexion = detalle.data
  const abonado = useOperacion("abonados.ver", conexion ? `/abonados/${conexion.abonadoId}` : null, abonadoSchema)
  const tarifa = useOperacion("catalogos.ver", conexion ? `/conexiones-tarifa/${conexion.conexionId}` : null, conexionTarifaDetalleSchema)
  const [drawer, setDrawer] = React.useState<AccionConexion | "editar" | null>(null)
  const [abierto, setAbierto] = React.useState(false)
  const [clave, setClave] = React.useState(0)
  const [resultado, setResultado] = React.useState<ReconexionApi | null>(null)
  const [reciboId, setReciboId] = React.useState<number | null>(null)
  const [reciboAbierto, setReciboAbierto] = React.useState(false)
  const pestana = PESTANAS.some(([value]) => value === params.get("tab")) ? params.get("tab")! : "datos"
  function cambiarPestana(tab: string) {
    setParams(prev => { const next = new URLSearchParams(prev); next.set("tab", tab); return next }, { replace: true })
  }
  function abrir(value: AccionConexion | "editar") { setResultado(null); setDrawer(value); setAbierto(true); setClave(k => k + 1) }
  function verRecibo(id: number) { setReciboId(id); setReciboAbierto(true); setClave(k => k + 1) }
  const back = `/conexiones?junta=${auth.juntaId}`
  const nombreAbonado = abonado.data?.nombreCompleto ?? (conexion ? `Abonado #${conexion.abonadoId}` : "")
  const sector = conexion ? (catalogos.sectores.find(s => Number(s.id) === conexion.sectorId)?.nombre ?? `Sector #${conexion.sectorId}`) : ""
  const debe = conexion ? conexion.saldoPendiente !== "0.00" : false
  const puedeCobrar = auth.can("cobros.editar") && conexion !== undefined && conexion !== null && (conexion.estado !== "cancelada" || debe)
  return (
    <div className="flex flex-col gap-6 px-4 lg:px-6">
      <EstadoModulo origen={detalle.origen} error={detalle.error} nombre="la conexión" onReintentar={detalle.reload}>
        {conexion && <>
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <Button variant="ghost" size="icon" asChild>
                <Link to={back}><ArrowLeftIcon /><span className="sr-only">Volver a conexiones</span></Link>
              </Button>
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl font-semibold tracking-tight">Conexión {conexion.codigo}</h1>
                  <Badge variant={VARIANTE_ESTADO_CONEXION[conexion.estado]}>{ESTADO_CONEXION[conexion.estado]}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">{nombreAbonado} · {conexion.direccion} · {sector}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {conexion.estado === "solicitada" && auth.can("conexiones.estado") && <Button variant="outline" onClick={() => abrir("activar")}>Activar</Button>}
              {conexion.estado === "activa" && auth.can("cobros.suspender") && <Button variant="outline" onClick={() => abrir("suspension")}>Suspender</Button>}
              {conexion.estado === "suspendida" && auth.can("cobros.suspender") && <Button variant="outline" onClick={() => abrir("reconexion")}>Reconectar</Button>}
              {conexion.estado !== "cancelada" && auth.can("conexiones.estado") && <Button variant="outline" onClick={() => abrir("cancelar")}>Cancelar conexión</Button>}
              {puedeCobrar && <Button asChild>
                <Link to={`/cobros/caja?q=${encodeURIComponent(conexion.codigo)}&junta=${auth.juntaId}`}><HandCoinsIcon /> Cobrar en Caja</Link>
              </Button>}
            </div>
          </header>

          {/* Cifras de la cuenta: una sola franja, separada por líneas, sin tarjetas. */}
          <dl aria-label="Resumen de la cuenta" className="grid grid-cols-2 divide-x divide-y border-y sm:grid-cols-4 sm:divide-y-0">
            <div className="space-y-1 px-4 py-4 first:pl-0">
              <dt className="flex items-center gap-2 text-sm text-muted-foreground">Saldo pendiente <Badge variant={debe ? "destructive" : "secondary"}>{debe ? "Con saldo" : "Al día"}</Badge></dt>
              <dd className={`text-3xl font-bold tracking-tight tabular-nums ${debe ? "text-destructive" : ""}`}>{lempiras(conexion.saldoPendiente)}</dd>
            </div>
            <div className="space-y-1 px-4 py-4">
              <dt className="text-sm text-muted-foreground">Meses adeudados</dt>
              <dd className="text-2xl font-semibold tabular-nums">{conexion.mesesAdeudados}</dd>
            </div>
            <div className="space-y-1 px-4 py-4">
              <dt className="text-sm text-muted-foreground">Total cargado</dt>
              <dd className="text-2xl font-semibold tabular-nums">{lempiras(conexion.totalCargado)}</dd>
            </div>
            <div className="space-y-1 px-4 py-4">
              <dt className="text-sm text-muted-foreground">Total pagado</dt>
              <dd className="text-2xl font-semibold tabular-nums">{lempiras(conexion.totalPagado)}</dd>
            </div>
          </dl>

          {resultado && <div role="alert" className="border-l-2 border-primary bg-muted/40 px-4 py-3">
            <h2 className="text-sm font-semibold">{resultado.reconectada ? "Conexión reconectada" : "Reconexión pendiente"}</h2>
            <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-4">
              <div><dt className="text-muted-foreground">Mensualidades adeudadas</dt><dd className="font-medium">{resultado.mensualidadesAdeudadas}</dd></div>
              <div><dt className="text-muted-foreground">Deuda de mensualidades</dt><dd className="font-medium">{lempiras(resultado.deudaMensualidades)}</dd></div>
              <div><dt className="text-muted-foreground">Cargo de reconexión</dt><dd className="font-medium">{resultado.cargoReconexionId ?? "Sin cargo"}</dd></div>
              <div><dt className="text-muted-foreground">Saldo de reconexión</dt><dd className="font-medium">{lempiras(resultado.saldoReconexion)}</dd></div>
            </dl>
          </div>}

          <Tabs value={pestana} onValueChange={cambiarPestana} className="gap-4">
            <TabsList className="h-auto flex-wrap justify-start">{PESTANAS.map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}</TabsList>
            <TabsContent value="datos" className="divide-y border-y">
              <Bloque id="sec-identificacion" titulo="Identificación" texto="Quién es el abonado y desde cuándo tiene el servicio.">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <Datos items={[
                    ["Código", conexion.codigo],
                    ["Abonado", <Link key="a" to={`/abonados?ver=${conexion.abonadoId}&junta=${auth.juntaId}`} className="underline-offset-4 hover:underline">{nombreAbonado}</Link>],
                    ["Fecha de alta", conexion.fechaAlta ? fechaCorta(conexion.fechaAlta) : "—"],
                  ]} />
                  {conexion.estado !== "cancelada" && auth.can("conexiones.editar") && <Button variant="outline" size="sm" onClick={() => abrir("editar")}><PencilIcon /> Editar</Button>}
                </div>
              </Bloque>
              <Bloque id="sec-ubicacion" titulo="Ubicación" texto="Dónde está la toma.">
                <Datos items={[
                  ["Dirección", conexion.direccion],
                  ["Calle", catalogos.calles.find(c => Number(c.id) === conexion.calleId)?.nombre ?? "—"],
                  ["Sector", sector],
                  ["Bloque", conexion.bloque ?? "—"],
                  ["Número de casa", conexion.numeroCasa ?? "—"],
                ]} />
              </Bloque>
              <Bloque id="sec-servicio" titulo="Servicio" texto="Tarifa que se le cobra y requisitos del servicio.">
                <EstadoModulo origen={tarifa.origen} error={tarifa.error} nombre="la tarifa aplicada" onReintentar={tarifa.reload}>
                  <Datos items={[
                    ["Tipo de tarifa", tarifa.data?.tipoTarifaNombre ?? "Sin tarifa"],
                    ["Tarifa vigente", tarifa.data?.montoVigente ? `${lempiras(tarifa.data.montoVigente)} / mes` : "—"],
                    ["Cisterna", conexion.tieneCisterna ? "Sí" : "No"],
                    ["Requisitos completos", conexion.requisitosCompletos ? "Sí" : "No"],
                  ]} />
                </EstadoModulo>
              </Bloque>
              <Bloque id="sec-observaciones" titulo="Observaciones">
                <p className="text-sm">{conexion.observaciones || <span className="text-muted-foreground">Sin observaciones.</span>}</p>
              </Bloque>
            </TabsContent>
            <TabsContent value="cuenta"><CuentaConexion conexion={conexion} /></TabsContent>
            <TabsContent value="pagos"><PagosConexion conexionId={conexion.conexionId} onVer={verRecibo} /></TabsContent>
            <TabsContent value="historial"><HistorialConexion key={conexion.conexionId} conexionId={conexion.conexionId} /></TabsContent>
            <TabsContent value="reclamos"><ReclamosConexion conexionId={conexion.conexionId} codigo={conexion.codigo} /></TabsContent>
          </Tabs>
          {drawer === "editar" && <ConexionEditarDrawer key={clave} open={abierto} onOpenChange={setAbierto} conexion={conexion} />}
          {drawer && drawer !== "editar" && <CambiarEstadoDrawer
            key={clave}
            open={abierto}
            onOpenChange={setAbierto}
            conexion={conexion}
            accion={drawer}
            onResultado={setResultado}
          />}
          {reciboId !== null && <ReciboDrawer
            key={`recibo-${clave}`}
            pagoId={reciboId}
            open={reciboAbierto}
            onOpenChange={setReciboAbierto}
          />}
        </>}
      </EstadoModulo>
    </div>
  )
}
