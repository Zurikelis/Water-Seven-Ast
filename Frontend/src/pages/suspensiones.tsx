import * as React from "react"
import { EyeIcon, FileTextIcon, HistoryIcon, PlugZapIcon, UsersIcon } from "lucide-react"
import { Link } from "react-router"

import { FranjaResumen, PiePaginacion } from "@/components/cobros/bloques"
import { ReconectarDrawer } from "@/components/cobros/suspension-drawers"
import { SuspensionDetalle } from "@/components/cobros/suspension-detalle"
import { AccionesFila } from "@/components/acciones-fila"
import { useAuth } from "@/components/auth-provider"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { ReporteSuspensiones } from "@/components/reportes/reporte-suspensiones"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useModuloJunta } from "@/hooks/use-modulo"
import { filaClicable } from "@/lib/fila-clicable"
import { suspensionesRespuestaSchema, type Suspension } from "@/lib/modulos/contratos"
import { fechaCorta } from "@/lib/modulos/formato"
import { TituloModulo } from "@/components/ayuda-tutorial"

/** Atajos del historial: la API solo distingue «abiertas» (sin reconexión) del total. */
const VISTAS = { todas: "Todas", abiertas: "Suspendidas ahora" } as const
type Vista = keyof typeof VISTAS

/**
 * Historial de suspensiones y reconexiones de la junta. Forma parte de «Abonados y conexiones»: quién debe y a quién
 * suspender se ve en Abonados (filtro «En mora» / «A suspender») y aquí se consultan las suspensiones y se reconecta.
 */
export default function SuspensionesPage() {
  const auth = useAuth()
  const puedeSuspender = auth.can("cobros.suspender")
  const [vista, setVista] = React.useState<Vista>("todas")
  const [porPagina, setPorPagina] = React.useState(8)
  const [pagina, setPagina] = React.useState(0)
  const [reconexion, setReconexion] = React.useState<{ clave: number; conexionId: number; codigo: string; nombre: string } | null>(null)
  const [abierta, setAbierta] = React.useState(false)
  const [reporte, setReporte] = React.useState({ abierto: false, clave: 0 })
  const [detalle, setDetalle] = React.useState<{ clave: number; suspension: Suspension } | null>(null)
  const [detalleAbierto, setDetalleAbierto] = React.useState(false)
  const verDetalle = (suspension: Suspension) => { setDetalle((d) => ({ clave: (d?.clave ?? 0) + 1, suspension })); setDetalleAbierto(true) }
  const reconectar = (s: Suspension) => { setReconexion((r) => ({ clave: (r?.clave ?? 0) + 1, conexionId: s.conexionId, codigo: s.conexionCodigo, nombre: `Suspendida desde el ${fechaCorta(s.fechaSuspension)}` })); setAbierta(true) }

  const lista = useModuloJunta({
    permiso: "cobros.ver", sub: "/suspensiones", schema: suspensionesRespuestaSchema,
    consulta: { abiertas: vista === "abiertas" || undefined, limit: porPagina, offset: pagina * porPagina },
  })
  // Totales de toda la junta para la franja (independientes de la vista elegida).
  const abiertas = useModuloJunta({ permiso: "cobros.ver", sub: "/suspensiones", schema: suspensionesRespuestaSchema, consulta: { abiertas: true, limit: 1 } }).data?.total
  const historial = useModuloJunta({ permiso: "cobros.ver", sub: "/suspensiones", schema: suspensionesRespuestaSchema, consulta: { limit: 1 } }).data?.total
  const datos = lista.data

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3 pt-1">
        <div className="space-y-1">
          <TituloModulo modulo="suspensiones">Suspensiones</TituloModulo>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Historial de suspensiones del servicio y de sus reconexiones. Para ver a quién corresponde suspender, usa el filtro «A suspender» en Abonados.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setReporte((r) => ({ abierto: true, clave: r.clave + 1 }))}><FileTextIcon /> Reportes</Button>
          <Button asChild variant="outline">
            <Link to={`/abonados?mora=suspender&junta=${auth.juntaId}`}><UsersIcon /> Ver abonados a suspender</Link>
          </Button>
        </div>
      </div>

      <BandaFiltros etiqueta="Filtros de suspensiones">
        <Tabs value={vista} onValueChange={(v) => { setVista(v as Vista); setPagina(0) }}>
          <TabsList aria-label="Vista de suspensiones">
            {Object.entries(VISTAS).map(([valor, etiqueta]) => <TabsTrigger key={valor} value={valor}>{etiqueta}</TabsTrigger>)}
          </TabsList>
        </Tabs>
      </BandaFiltros>

      {abiertas !== undefined && historial !== undefined && (
        <FranjaResumen
          etiqueta="Resumen de suspensiones"
          cifras={[
            { titulo: "Suspendidas ahora", valor: String(abiertas), alerta: abiertas > 0, detalle: "Sin reconexión todavía" },
            { titulo: "Reconectadas", valor: String(historial - abiertas), detalle: "Ya recuperaron el servicio" },
          ]}
        >
          <p>{historial} {historial === 1 ? "registro" : "registros"} en el historial</p>
        </FranjaResumen>
      )}

      <EstadoModulo origen={lista.origen} error={lista.error} nombre="las suspensiones" onReintentar={lista.reload}>
        {datos && (
          <div className="overflow-hidden rounded-xl border bg-card" aria-busy={lista.actualizando}>
            <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
              {vista === "abiertas" ? "Suspendidas ahora" : "Suspensiones"} <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{datos.total}</span>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Conexión</TableHead>
                  <TableHead>Suspendida el</TableHead>
                  <TableHead className="hidden md:table-cell">Motivo</TableHead>
                  <TableHead className="hidden sm:table-cell">Meses</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right"><span className="sr-only">Acciones</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {datos.items.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="p-0 whitespace-normal">
                      <EstadoVacio
                        icono={HistoryIcon}
                        titulo={vista === "abiertas" ? "No hay conexiones suspendidas." : "Todavía no hay suspensiones registradas."}
                        descripcion={vista === "abiertas" ? "Todas las conexiones tienen el servicio activo." : "Las suspensiones y reconexiones de la junta quedarán en este historial."}
                      />
                    </TableCell>
                  </TableRow>
                )}
                {datos.items.map((s) => (
                  <TableRow key={s.suspensionId} {...filaClicable(() => verDetalle(s))}>
                    <TableCell>
                      <Link
                        to={`/abonados/conexiones/${encodeURIComponent(s.conexionCodigo)}?junta=${auth.juntaId}`}
                        onClick={(e) => e.stopPropagation()} className="font-mono text-sm underline-offset-4 hover:underline"
                      >{s.conexionCodigo}</Link>
                    </TableCell>
                    <TableCell>{fechaCorta(s.fechaSuspension)}</TableCell>
                    <TableCell className="hidden md:table-cell">{s.motivo}</TableCell>
                    <TableCell className="hidden tabular-nums sm:table-cell">{s.mesesAdeudados ?? "—"}</TableCell>
                    <TableCell>
                      {s.fechaReconexion ? <Badge variant="outline">Reconectada el {fechaCorta(s.fechaReconexion)}</Badge> : <Badge variant="destructive">Suspendida</Badge>}
                    </TableCell>
                    <TableCell>
                      <AccionesFila nombre={`la suspensión de ${s.conexionCodigo}`} acciones={[
                        { etiqueta: "Ver detalle", icono: EyeIcon, onSelect: () => verDetalle(s) },
                        puedeSuspender && !s.fechaReconexion && { etiqueta: "Reconectar conexión", icono: PlugZapIcon, separada: true, onSelect: () => reconectar(s) },
                      ]} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <PiePaginacion total={datos.total} pagina={pagina} porPagina={porPagina} nombre="suspensiones" onPagina={setPagina} onPorPagina={setPorPagina} />
          </div>
        )}
      </EstadoModulo>

      {reporte.clave > 0 && (
        <ReporteSuspensiones key={reporte.clave} open={reporte.abierto} onOpenChange={(abierto) => setReporte((r) => ({ ...r, abierto }))} inicial={{ vista }} />
      )}
      {detalle && <SuspensionDetalle key={detalle.clave} open={detalleAbierto} onOpenChange={setDetalleAbierto} suspension={detalle.suspension} onReconectar={(s) => { setDetalleAbierto(false); reconectar(s) }} />}
      {reconexion && (
        <ReconectarDrawer
          key={reconexion.clave} open={abierta} onOpenChange={setAbierta}
          conexion={{ conexionId: reconexion.conexionId, codigo: reconexion.codigo, nombre: reconexion.nombre }}
        />
      )}
    </div>
  )
}
