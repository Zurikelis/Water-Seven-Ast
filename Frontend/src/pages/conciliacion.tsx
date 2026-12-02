import { rangoInvertido, MENSAJE_RANGO } from "@/lib/validaciones"
import * as React from "react"
import { EyeIcon, PlusIcon, SearchXIcon } from "lucide-react"
import { Link, useNavigate, useSearchParams } from "react-router"
import { useAuth } from "@/components/auth-provider"
import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable } from "@/lib/fila-clicable"
import { FranjaResumen } from "@/components/cobros/bloques"
import { ReportesConciliacion } from "@/components/conciliacion/reportes"
import { EstadoVacio } from "@/components/estado-vacio"
import { EstadoModulo } from "@/components/modulo-estado"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useModuloJunta } from "@/hooks/use-modulo"
import { fechaCorta } from "@/lib/catalogos"
import { cuentaTexto, dineroConciliacion as dinero, etiquetaEstado, varianteEstado } from "@/lib/conciliaciones"
import { historialConciliacionesRespuestaSchema, type EstadoConciliacion } from "@/lib/modulos/contratos-conciliaciones"
import { TituloModulo } from "@/components/ayuda-tutorial"

export default function ConciliacionPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const vista = params.get("vista") === "reportes" ? "reportes" : "historial"
  const [estado, setEstado] = React.useState<EstadoConciliacion | "todas">("todas")
  const [desde, setDesde] = React.useState("")
  const [hasta, setHasta] = React.useState("")
  const [offset, setOffset] = React.useState(0)
  const recurso = useModuloJunta({ permiso: "finanzas.ver", sub: "/conciliaciones", consulta: {
    estado: estado === "todas" ? undefined : estado, desde: desde || undefined, hasta: hasta || undefined, limit: 20, offset,
  }, schema: historialConciliacionesRespuestaSchema })
  const resumen = recurso.data?.resumen
  const crear = auth.can("finanzas.editar") && !auth.session?.user.superadmin
  return <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><TituloModulo modulo="conciliacion">Conciliación</TituloModulo><p className="max-w-2xl text-sm text-muted-foreground">Compara el libro con el dinero real y conserva cada cierre. Una nueva versión reemplaza la anterior sin borrarla.</p></div>
      {crear && <Button asChild><Link to="/finanzas/conciliacion/nueva"><PlusIcon /> Nueva conciliación</Link></Button>}
    </div>
    <Tabs value={vista} onValueChange={v => setParams(previous => { if (v === "reportes") previous.set("vista", v); else previous.delete("vista"); return previous })}>
      <TabsList><TabsTrigger value="historial">Historial</TabsTrigger><TabsTrigger value="reportes">Reportes</TabsTrigger></TabsList>
    </Tabs>
    {vista === "reportes" ? <ReportesConciliacion /> : <>
      {resumen && <FranjaResumen etiqueta="Estado de las conciliaciones" cifras={[
        { titulo: "Último cierre", valor: resumen.ultimoCierre ? fechaCorta(resumen.ultimoCierre) : "Sin cierres" },
        { titulo: "Meses conciliados", valor: String(resumen.mesesConciliados), detalle: resumen.mesesConHuecos.length ? `Meses sin cierre: ${resumen.mesesConHuecos.join(", ")}` : "Sin huecos entre los meses registrados" },
        { titulo: "Diferencias acumuladas", valor: dinero(resumen.diferenciaAcumulada) },
        { titulo: "Por revisar", valor: String(resumen.porRevisar), alerta: resumen.porRevisar > 0 },
      ]} />}
      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-48"><FieldLabel htmlFor="estado-conciliacion">Estado</FieldLabel><Select value={estado} onValueChange={v => { setEstado(v as EstadoConciliacion | "todas"); setOffset(0) }}><SelectTrigger id="estado-conciliacion"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas</SelectItem>{Object.entries(etiquetaEstado).map(([v,t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent></Select></Field>
        <Field className="w-40"><FieldLabel htmlFor="conc-desde">Desde</FieldLabel><Input id="conc-desde" type="date" aria-invalid={rangoInvertido(desde, hasta)} value={desde} onChange={e => { setDesde(e.target.value); setOffset(0) }} /></Field>
        <Field className="w-40"><FieldLabel htmlFor="conc-hasta">Hasta</FieldLabel><Input id="conc-hasta" type="date" aria-invalid={rangoInvertido(desde, hasta)} value={hasta} onChange={e => { setHasta(e.target.value); setOffset(0) }} /></Field>
        {rangoInvertido(desde, hasta) && <p role="alert" className="w-full text-sm text-destructive">{MENSAJE_RANGO}</p>}
      </div>
      <EstadoModulo origen={recurso.origen} error={recurso.error} nombre="las conciliaciones" onReintentar={recurso.reload}>
        {recurso.actualizando && <p role="status">Actualizando conciliaciones…</p>}
        {!recurso.data?.items.length ? <EstadoVacio icono={SearchXIcon} titulo="Sin conciliaciones" descripcion="Todavía no hay cierres para esta consulta." /> : <div className="overflow-hidden rounded-xl border bg-card"><Table>
          <TableHeader><TableRow><TableHead>Periodo</TableHead><TableHead>Cuentas</TableHead><TableHead className="text-right">Debe</TableHead><TableHead className="text-right">Haber</TableHead><TableHead className="text-right">Saldo final</TableHead><TableHead>Diferencia</TableHead><TableHead>Estado</TableHead><TableHead>Generada por</TableHead><TableHead><span className="sr-only">Acciones</span></TableHead></TableRow></TableHeader>
          <TableBody>{recurso.data.items.map(c => {
            const periodo = `${fechaCorta(c.desde)} al ${fechaCorta(c.hasta)}`
            const abrir = () => navigate(`/finanzas/conciliacion/${c.conciliacionId}`)
            return <TableRow key={c.conciliacionId} {...filaClicable(abrir)}><TableCell className="font-medium">{periodo}</TableCell><TableCell>{c.cuentas.map(a => cuentaTexto(a)).join(", ")}</TableCell><TableCell className="text-right tabular-nums">{dinero(c.totalDebe)}</TableCell><TableCell className="text-right tabular-nums">{dinero(c.totalHaber)}</TableCell><TableCell className="text-right tabular-nums">{dinero(c.saldoFinal)}</TableCell><TableCell>{dinero(c.diferencia)}</TableCell><TableCell><Badge variant={varianteEstado[c.estado]}>{etiquetaEstado[c.estado]}</Badge></TableCell><TableCell>{c.generadoPor.primerNombre} {c.generadoPor.primerApellido}</TableCell><TableCell><AccionesFila nombre={`la conciliación ${c.conciliacionId}`} acciones={[{ etiqueta: "Ver conciliación", icono: EyeIcon, onSelect: abrir }]} /></TableCell></TableRow>
          })}</TableBody>
        </Table></div>}
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-muted-foreground">{recurso.data?.total ?? 0} resultados</span><div className="flex gap-2"><Button variant="outline" disabled={offset === 0 || recurso.actualizando} onClick={() => setOffset(Math.max(0, offset - 20))}>Anterior</Button><Button variant="outline" disabled={offset + 20 >= (recurso.data?.total ?? 0) || recurso.actualizando} onClick={() => setOffset(offset + 20)}>Siguiente</Button></div></div>
      </EstadoModulo>
    </>}
  </div>
}
