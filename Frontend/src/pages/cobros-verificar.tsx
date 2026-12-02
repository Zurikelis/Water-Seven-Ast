import { rangoInvertido, MENSAJE_RANGO } from "@/lib/validaciones"
import { CampoFecha } from "@/components/campo-fecha"
import * as React from "react"
import { BanknoteIcon, ClipboardCheckIcon, EyeIcon, LandmarkIcon, ReceiptTextIcon, SearchIcon, SearchXIcon } from "lucide-react"

import { Indicador, PiePaginacion } from "@/components/cobros/bloques"
import { ReciboDrawer } from "@/components/cobros/recibo-drawer"
import { useAuth } from "@/components/auth-provider"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { Badge } from "@/components/ui/badge"
import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable } from "@/lib/fila-clicable"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { api } from "@/lib/api"
import { pagosPorVerificarRespuestaSchema, type PagosPorVerificarRespuesta } from "@/lib/modulos/contratos"
import { moduloAusente, useRevisionModulos } from "@/lib/modulos/fuente"
import { ETIQUETA_METODO } from "@/lib/modulos/etiquetas"
import { fechaCorta, lempiras } from "@/lib/modulos/formato"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TituloModulo } from "@/components/ayuda-tutorial"

type Pestana = "todos" | "deposito" | "transferencia"

/** Una consulta paginada; indicadores calculados por el servidor. */
function usePagosPorVerificar(query: string) {
  const auth = useAuth()
  const revision = useRevisionModulos()
  const [version, setVersion] = React.useState(0)
  const puedeVer = auth.can("cobros.ver")
  const key = `${auth.identityKey}:${auth.juntaId}:${revision}:${version}:${puedeVer}:${query}`
  type Resultado = { key: string; origen: "api" | "error" | "no-disponible"; data: PagosPorVerificarRespuesta | null; error: string | null }
  const [resultado, setResultado] = React.useState<Resultado | null>(null)
  React.useEffect(() => {
    if (!auth.juntaId || !puedeVer) return
    const controller = new AbortController()
    async function cargar() {
      const data=pagosPorVerificarRespuestaSchema.parse(await api(`/juntas/${auth.juntaId}/pagos/por-verificar?${query}`,{signal:controller.signal}))
      if (!controller.signal.aborted) setResultado({key,origen:"api",data,error:null})
    }
    void cargar().catch((error: unknown) => {
      if (!controller.signal.aborted) setResultado({ key, origen: moduloAusente(error) ? "no-disponible" : "error", data: null, error: error instanceof Error ? error.message : "Error inesperado" })
    })
    return () => controller.abort()
  }, [auth.juntaId, puedeVer, key, query])
  const vigente = resultado?.key === key ? resultado : null
  return {
    origen: !auth.juntaId || !puedeVer ? "sin-acceso" as const : vigente?.origen ?? "cargando" as const,
    data: vigente?.data ?? null,
    error: vigente?.error ?? null,
    actualizando: false,
    reload: () => setVersion(v => v + 1),
  }
}

export default function CobrosVerificarPage(){
  const auth=useAuth()
  return <VerificarPage key={`${auth.identityKey}:${auth.juntaId}`}/>
}
function VerificarPage() {
  const [pestana, setPestana] = React.useState<Pestana>("todos")
  const [busqueda, setBusqueda] = React.useState("")
  const [porPagina, setPorPagina] = React.useState(8)
  const [pagina, setPagina] = React.useState(0)
  const [seleccion, setSeleccion] = React.useState<{ id: number; clave: number } | null>(null)
  const [abierto, setAbierto] = React.useState(false)

  const [desde,setDesde]=React.useState("")
  const [hasta,setHasta]=React.useState("")
  const query=new URLSearchParams({limit:String(porPagina),offset:String(pagina*porPagina),...(pestana==="todos"?{}:{metodo:pestana}),...(busqueda.trim()?{q:busqueda.trim()}:{}),...(desde?{desde}:{}),...(hasta?{hasta}:{})}).toString()
  const lista=usePagosPorVerificar(query)
  const items=lista.data?.items??[]
  const subtotal=lista.data?.resumen
  const resumen={total:lempiras(subtotal?.total??"0.00"),depositos:lempiras(subtotal?.depositos.total??"0.00"),nDepositos:subtotal?.depositos.cantidad??0,transferencias:lempiras(subtotal?.transferencias.total??"0.00"),nTransferencias:subtotal?.transferencias.cantidad??0}
  const visibles=items
  const filtrosActivos=pestana!=="todos"||busqueda.trim()!==""||desde!==""||hasta!==""
  const abrir = (id: number) => { setSeleccion((s) => ({ id, clave: (s?.clave ?? 0) + 1 })); setAbierto(true) }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="space-y-1 pt-1">
        <TituloModulo modulo="pagos-por-verificar">Pagos por verificar</TituloModulo>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Depósitos y transferencias registrados que esperan comprobación antes de darse por cobrados.
        </p>
      </div>

      {/* Banda de filtrado con rayado, igual que en Administración. */}
      <BandaFiltros etiqueta="Filtros de pagos por verificar">
        <Tabs value={pestana} onValueChange={(v) => { setPestana(v as Pestana); setPagina(0) }}>
          <TabsList>
            <TabsTrigger value="todos">Todos <Badge variant="secondary">{subtotal?.cantidad??0}</Badge></TabsTrigger>
            <TabsTrigger value="deposito">Depósitos <Badge variant="secondary">{resumen.nDepositos}</Badge></TabsTrigger>
            <TabsTrigger value="transferencia">Transferencias <Badge variant="secondary">{resumen.nTransferencias}</Badge></TabsTrigger>
          </TabsList>
        </Tabs>
        <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
          <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput aria-label="Buscar pago" maxLength={80} placeholder="Recibo, conexión o referencia…" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(0) }} />
        </InputGroup>
        <label htmlFor="pagos-desde" className="text-xs text-muted-foreground">Desde</label>
        <CampoFecha id="pagos-desde" className="w-44 bg-background" value={desde} onChange={fecha=>{setDesde(fecha);setPagina(0)}}/>
        <label htmlFor="pagos-hasta" className="text-xs text-muted-foreground">Hasta</label>
        <CampoFecha id="pagos-hasta" className="w-44 bg-background" min={desde||undefined} aria-invalid={rangoInvertido(desde,hasta)} value={hasta} onChange={fecha=>{setHasta(fecha);setPagina(0)}}/>
        {rangoInvertido(desde,hasta)&&<p role="alert" className="w-full text-sm text-destructive">{MENSAJE_RANGO}</p>}
      </BandaFiltros>

      <EstadoModulo origen={lista.origen} error={lista.error} nombre="los pagos por verificar" onReintentar={lista.reload}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Indicador titulo="Total pendiente" valor={resumen.total} detalle={`${subtotal?.cantidad??0} operaciones en espera`} icono={ClipboardCheckIcon} />
          <Indicador titulo="Depósitos" valor={resumen.depositos} detalle={`${resumen.nDepositos} pagos`} icono={LandmarkIcon} />
          <Indicador titulo="Transferencias" valor={resumen.transferencias} detalle={`${resumen.nTransferencias} pagos`} icono={BanknoteIcon} />
        </div>

        <div className="overflow-hidden rounded-xl border bg-card" aria-busy={lista.actualizando}>
          <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
            Pagos en espera <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{lista.data?.total??0}</span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Recibo</TableHead><TableHead>Fecha</TableHead><TableHead>Conexión</TableHead><TableHead>Método</TableHead>
                <TableHead>Referencia</TableHead><TableHead className="text-right">Monto</TableHead><TableHead>Espera</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {/* El vacío va dentro de la tabla: la pantalla siempre muestra la tabla, también sin pagos. */}
              {visibles.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={8} className="p-0 whitespace-normal">
                    {filtrosActivos
                      ? <EstadoVacio icono={SearchXIcon} titulo="Ningún pago coincide con los filtros." descripcion="Prueba con otra búsqueda, otro método o cambia las fechas." />
                      : <EstadoVacio icono={ClipboardCheckIcon} titulo="No hay pagos pendientes de verificar." descripcion="Los depósitos y transferencias que se registren en Caja aparecerán aquí." />}
                  </TableCell>
                </TableRow>
              )}
              {visibles.map((p) => (
                <TableRow key={p.pagoId} {...filaClicable(() => abrir(p.pagoId))}>
                  <TableCell className="font-mono text-sm">{p.numeroRecibo}</TableCell>
                  <TableCell>{fechaCorta(p.fechaPago)}</TableCell>
                  <TableCell className="font-mono text-sm">{p.conexion}</TableCell>
                  <TableCell><Badge variant="outline">{ETIQUETA_METODO[p.metodo]}</Badge></TableCell>
                  <TableCell className="font-mono text-sm">{p.referenciaComprobante ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{lempiras(p.total)}</TableCell>
                  <TableCell><Badge variant={p.diasPendiente >= 3 ? "destructive" : "secondary"}>{p.diasPendiente === 0 ? "Hoy" : `${p.diasPendiente} d`}</Badge></TableCell>
                  <TableCell className="text-right">
                    <AccionesFila nombre={`el recibo ${p.numeroRecibo}`} acciones={[{ etiqueta: "Revisar pago", icono: EyeIcon, onSelect: () => abrir(p.pagoId) }]} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <PiePaginacion total={lista.data?.total??0} pagina={pagina} porPagina={porPagina} nombre="pagos" onPagina={setPagina} onPorPagina={setPorPagina} />
        </div>
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><ReceiptTextIcon className="size-4" aria-hidden="true" /> Aprobar deja el pago verificado; rechazarlo lo marca como rechazado. Cada decisión queda en la bitácora.</p>
      </EstadoModulo>

      {seleccion && <ReciboDrawer key={seleccion.clave} pagoId={seleccion.id} open={abierto} onOpenChange={setAbierto} />}
    </div>
  )
}
