import * as React from "react"
import { CalendarPlusIcon, SearchIcon, SearchXIcon, ZapIcon } from "lucide-react"

import { FranjaResumen, MasFiltros, PiePaginacion } from "@/components/cobros/bloques"
import { AnticiposDrawer, ConfirmarEmisionDrawer } from "@/components/cobros/emision-drawers"
import { useAuth } from "@/components/auth-provider"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useDebounced } from "@/hooks/use-debounced"
import { useModuloJunta } from "@/hooks/use-modulo"
import { useNombreDeTarifa } from "@/hooks/use-nombre-tarifa"
import { previaRespuestaSchema } from "@/lib/modulos/contratos"
import { usePeriodosEmision } from "@/hooks/use-periodos-emision"
import { lempiras, periodoCorto } from "@/lib/modulos/formato"
import { hoyLocal } from "@/lib/operaciones-api"
import { TituloModulo } from "@/components/ayuda-tutorial"

const ETIQUETA_VALIDACION = { lista: "Lista para emitir", ya_emitida: "Ya emitida", sin_tarifa: "Sin tarifa" } as const
const VARIANTE_VALIDACION = { lista: "default", ya_emitida: "secondary", sin_tarifa: "destructive" } as const

export default function CobrosEmisionPage() {
  const auth = useAuth()
  const [hoy] = React.useState(hoyLocal)
  const nombreTarifa = useNombreDeTarifa()
  const periodos = usePeriodosEmision(hoy)
  const [periodo, setPeriodo] = React.useState(`${hoy.slice(0, 7)}-01`)
  const [busqueda, setBusqueda] = React.useState("")
  const [validacion, setValidacion] = React.useState("todas")
  const [porPagina, setPorPagina] = React.useState(8)
  const [pagina, setPagina] = React.useState(0)
  const [confirmando, setConfirmando] = React.useState(false)
  const [anticipos, setAnticipos] = React.useState<{ clave: number; abierto: boolean }>({ clave: 0, abierto: false })
  const texto = useDebounced(busqueda.trim(), 300)

  const previa = useModuloJunta({
    permiso: "cobros.ver",
    sub: "/mensualidades/previa",
    consulta: { periodo, q: texto || undefined, validacion: validacion === "todas" ? undefined : validacion, limit: porPagina, offset: pagina * porPagina },
    schema: previaRespuestaSchema,
  })
  const datos = previa.data
  const puedeEmitir = auth.can("cobros.editar")

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-col gap-3 pt-1 md:flex-row md:items-start md:justify-between">
        <div className="max-w-2xl space-y-1">
          <TituloModulo modulo="generar-mensualidades">Generar mensualidades</TituloModulo>
          <p className="text-sm text-muted-foreground">
            Genera la mensualidad de un período para todas las conexiones activas. Antes de confirmar se muestra qué se generará y qué se omite.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {puedeEmitir && (
            <Button variant="outline" onClick={() => setAnticipos((a) => ({ clave: a.clave + 1, abierto: true }))}>
              <CalendarPlusIcon /> Cargos anticipados
            </Button>
          )}
          <Button disabled={!puedeEmitir || !datos || datos.resumen.porCrear === 0} onClick={() => setConfirmando(true)}>
            <ZapIcon /> Generar mensualidades ({datos?.resumen.porCrear ?? 0})
          </Button>
        </div>
      </div>

      {/* Filtros: período y búsqueda a la vista; el resto en «Más filtros». El período queda visible aunque la consulta falle. */}
      <BandaFiltros etiqueta="Filtros del padrón para generar mensualidades">
        <label htmlFor="periodo-emision" className="text-xs text-muted-foreground">Período a generar</label>
        <Select value={periodo} onValueChange={(v) => { setPeriodo(v); setPagina(0) }}>
          <SelectTrigger id="periodo-emision" className="w-64 bg-background"><SelectValue /></SelectTrigger>
          <SelectContent>{periodos.map(({ periodo: p, emitidas }) => (
            <SelectItem key={p} value={p}>{periodoCorto(p)}{emitidas !== null && <span className="text-muted-foreground"> · {emitidas > 0 ? `${emitidas} ${emitidas === 1 ? "emitida" : "emitidas"}` : "sin emitir"}</span>}</SelectItem>
          ))}</SelectContent>
        </Select>
        <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
          <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
          <InputGroupInput aria-label="Buscar en el padrón" maxLength={100} placeholder="Buscar por código o abonado…" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(0) }} />
        </InputGroup>
        <MasFiltros activos={validacion === "todas" ? 0 : 1} onLimpiar={() => { setValidacion("todas"); setPagina(0) }}>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="validacion-emision" className="text-xs text-muted-foreground">Validación</Label>
            <Select value={validacion} onValueChange={(v) => { setValidacion(v); setPagina(0) }}>
              <SelectTrigger id="validacion-emision" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas</SelectItem>
                {Object.entries(ETIQUETA_VALIDACION).map(([valor, etiqueta]) => <SelectItem key={valor} value={valor}>{etiqueta}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </MasFiltros>
      </BandaFiltros>

      <EstadoModulo origen={previa.origen} error={previa.error} nombre="la generación de mensualidades" onReintentar={previa.reload}>
        {datos && (
          <>
            <FranjaResumen
              etiqueta="Resumen de la generación"
              cifras={[
                { titulo: "Por generar", valor: String(datos.resumen.porCrear), detalle: `Estimado ${lempiras(datos.resumen.montoEstimado)}` },
                { titulo: "Sin tarifa", valor: String(datos.resumen.sinTarifa), alerta: datos.resumen.sinTarifa > 0, detalle: "No se emiten hasta tener tarifa" },
              ]}
            >
              {datos.resumen.porCrear === 0 && <p>No hay mensualidades pendientes de generar para {periodoCorto(datos.resumen.periodo)}.</p>}
              <p className="text-xs">{datos.resumen.conexionesActivas} conexiones activas · {datos.resumen.yaExistentes} ya emitidas (se omiten, no se duplican)</p>
            </FranjaResumen>

            <div className="overflow-hidden rounded-xl border bg-card" aria-busy={previa.actualizando}>
              <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
                Padrón de {periodoCorto(datos.resumen.periodo)} <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{datos.total}</span>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Conexión y abonado</TableHead>
                    <TableHead className="hidden md:table-cell">Tarifa</TableHead>
                    <TableHead className="text-right">Monto a generar</TableHead>
                    <TableHead>Validación previa</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {/* El vacío va dentro de la tabla: la pantalla siempre muestra la tabla, también sin conexiones. */}
                  {datos.items.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={4} className="p-0 whitespace-normal">
                        <EstadoVacio icono={SearchXIcon} titulo="Ninguna conexión coincide" descripcion="Prueba con otra búsqueda, otra validación u otro período." />
                      </TableCell>
                    </TableRow>
                  )}
                  {datos.items.map((f) => (
                    <TableRow key={f.conexionId}>
                      <TableCell>
                        <p className="font-medium"><span className="mr-2 font-mono text-sm font-normal text-muted-foreground">{f.codigo}</span>{f.abonado}</p>
                        <p className="text-xs text-muted-foreground">{f.ubicacion}</p>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">{f.tarifa ? <Badge variant="outline">{nombreTarifa(f.tarifa)}</Badge> : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{f.monto ? lempiras(f.monto) : "—"}</TableCell>
                      <TableCell><Badge variant={VARIANTE_VALIDACION[f.validacion]}>{ETIQUETA_VALIDACION[f.validacion]}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PiePaginacion total={datos.total} pagina={pagina} porPagina={porPagina} nombre="conexiones" onPagina={setPagina} onPorPagina={setPorPagina} />
            </div>

            {!puedeEmitir && <p className="text-sm text-muted-foreground">Tu cuenta puede consultar el resumen, pero no generar mensualidades.</p>}

            <ConfirmarEmisionDrawer open={confirmando} onOpenChange={setConfirmando} resumen={datos.resumen} />
          </>
        )}
      </EstadoModulo>

      <AnticiposDrawer key={anticipos.clave} open={anticipos.abierto} onOpenChange={(abierto) => setAnticipos((a) => ({ ...a, abierto }))} />
    </div>
  )
}
