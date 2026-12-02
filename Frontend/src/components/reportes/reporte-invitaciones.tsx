import * as React from "react"
import { createPortal } from "react-dom"
import { DownloadIcon, PrinterIcon, SearchIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { HojaReporte } from "@/components/reportes/hoja-reporte"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useCargaCompleta } from "@/hooks/use-carga-completa"
import { useDebounced } from "@/hooks/use-debounced"
import { useJuntaRecibo } from "@/hooks/use-junta-recibo"
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { fechaHora12 } from "@/lib/hora-honduras"
import { hoyLocal } from "@/lib/operaciones-api"
import { invitacionesRespuestaSchema, type InvitacionApi } from "@/lib/modulos/contratos-invitaciones"
import {
  armarReporteInvitaciones, CIFRAS_INVITACIONES, COLUMNAS_INVITACIONES, configInicialInvitaciones,
  ESTADOS_INVITACION, ORDENES_INVITACIONES, type ConfigInvitaciones, type OrdenInvitaciones,
} from "@/lib/reportes/invitaciones"
import { aCsv, descargarTexto, totalDeFilas } from "@/lib/reportes/tipos"

function Casillas({ leyenda, prefijo, opciones, activas, onCambio }: {
  leyenda: string
  prefijo: string
  opciones: readonly { id: string; titulo: string; obligatoria?: boolean }[]
  activas: string[]
  onCambio: (ids: string[]) => void
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs font-medium text-muted-foreground">{leyenda}</legend>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
        {opciones.map((opcion) => {
          const marcada = opcion.obligatoria || activas.includes(opcion.id)
          const id = `${prefijo}-${opcion.id}`
          return (
            <div key={opcion.id} className="flex items-center gap-2">
              <Checkbox id={id} checked={marcada} disabled={opcion.obligatoria} onCheckedChange={(valor) => onCambio(valor === true ? [...activas, opcion.id] : activas.filter((x) => x !== opcion.id))} />
              <Label htmlFor={id} className="text-sm font-normal">{opcion.titulo}</Label>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

function Campo({ id, etiqueta, children }: { id: string; etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">{etiqueta}</Label>
      {children}
    </div>
  )
}

export function ReporteInvitaciones({ open, onOpenChange, inicial, nombreRol }: {
  open: boolean
  onOpenChange: (abierto: boolean) => void
  inicial: Partial<ConfigInvitaciones>
  nombreRol: (id: number) => string
}) {
  const auth = useAuth()
  const junta = useJuntaRecibo()
  const version = useVersionSistema(open)
  const [cfg, setCfg] = React.useState<ConfigInvitaciones>(() => configInicialInvitaciones(inicial))
  const [texto, setTexto] = React.useState(inicial.busqueda ?? "")
  const busqueda = useDebounced(texto.trim(), 300)
  const [imprimiendo, setImprimiendo] = React.useState(false)
  const [panel, setPanel] = React.useState<"opciones" | "vista">("vista")
  const [emitido, setEmitido] = React.useState(() => fechaHora12(new Date()))
  const juntaInicial = React.useRef(auth.juntaId)
  const autorizado = auth.can("invitaciones.ver") && Boolean(auth.juntaId)
  const consulta = {
    q: busqueda || undefined,
    estado: cfg.estado === "todas" ? undefined : cfg.estado,
  }
  const datos = useCargaCompleta<InvitacionApi>({
    permiso: "invitaciones.ver",
    sub: "/invitaciones",
    consulta,
    schema: invitacionesRespuestaSchema,
  })
  const cambiar = (parcial: Partial<ConfigInvitaciones>) => setCfg((actual) => ({ ...actual, ...parcial }))
  const reporte = React.useMemo(
    () => datos.estado === "listo"
      ? armarReporteInvitaciones({ ...cfg, busqueda }, datos.filas, nombreRol, datos.truncado)
      : null,
    [datos.estado, datos.filas, datos.truncado, cfg, busqueda, nombreRol],
  )
  const listo = reporte !== null
  const hoy = hoyLocal()

  React.useEffect(() => {
    if (auth.juntaId !== juntaInicial.current) onOpenChange(false)
  }, [auth.juntaId, onOpenChange])

  React.useEffect(() => {
    if (open && !autorizado) onOpenChange(false)
  }, [open, autorizado, onOpenChange])

  React.useEffect(() => {
    if (!imprimiendo) return
    const terminar = () => setImprimiendo(false)
    window.addEventListener("afterprint", terminar, { once: true })
    const cuadro = requestAnimationFrame(() => requestAnimationFrame(() => window.print()))
    return () => { cancelAnimationFrame(cuadro); window.removeEventListener("afterprint", terminar) }
  }, [imprimiendo])

  const imprimir = () => { if (!listo) return; setEmitido(fechaHora12(new Date())); setImprimiendo(true) }
  const descargar = () => {
    if (reporte) descargarTexto(`invitaciones-${hoy}.csv`, aCsv(reporte))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid max-h-[92dvh] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-full max-sm:rounded-none sm:max-w-6xl">
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle className="text-base">Reporte de invitaciones</DialogTitle>
          <DialogDescription>Los filtros actualizan el reporte y el CSV; la hoja es la que se imprime o se descarga.</DialogDescription>
          <ToggleGroup type="single" variant="outline" size="sm" value={panel} aria-label="Qué ver en pantalla" className="mt-1 w-full lg:hidden"
            onValueChange={(valor) => { if (valor) setPanel(valor as "opciones" | "vista") }}>
            <ToggleGroupItem value="vista" className="flex-1">Vista previa</ToggleGroupItem>
            <ToggleGroupItem value="opciones" className="flex-1">Opciones</ToggleGroupItem>
          </ToggleGroup>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto lg:grid-cols-[21rem_minmax(0,1fr)] lg:overflow-hidden">
          <div className={`flex min-w-0 flex-col gap-5 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0 ${panel === "vista" ? "max-lg:hidden" : ""}`}>
            <Campo id="reporte-invitaciones-buscar" etiqueta="Buscar por correo">
              <InputGroup>
                <InputGroupAddon><SearchIcon /></InputGroupAddon>
                <InputGroupInput id="reporte-invitaciones-buscar" maxLength={120} placeholder="Correo de la persona…" value={texto} onChange={(evento) => setTexto(evento.target.value)} />
              </InputGroup>
            </Campo>

            <Campo id="reporte-invitaciones-estado" etiqueta="Estado">
              <Select value={cfg.estado} onValueChange={(valor) => cambiar({ estado: valor as ConfigInvitaciones["estado"] })}>
                <SelectTrigger id="reporte-invitaciones-estado" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todos</SelectItem>
                  {Object.entries(ESTADOS_INVITACION).map(([valor, titulo]) => <SelectItem key={valor} value={valor}>{titulo}</SelectItem>)}
                </SelectContent>
              </Select>
            </Campo>

            <Casillas leyenda="Campos a mostrar" prefijo="campo-invitacion" opciones={COLUMNAS_INVITACIONES} activas={cfg.columnas} onCambio={(columnas) => cambiar({ columnas })} />
            <Casillas leyenda="Cifras del resumen" prefijo="cifra-invitacion" opciones={CIFRAS_INVITACIONES} activas={cfg.cifras} onCambio={(cifras) => cambiar({ cifras })} />

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Formato</legend>
              <Campo id="reporte-invitaciones-orden" etiqueta="Ordenar por">
                <Select value={cfg.orden} onValueChange={(valor) => cambiar({ orden: valor as OrdenInvitaciones })}>
                  <SelectTrigger id="reporte-invitaciones-orden" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(ORDENES_INVITACIONES).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}</SelectContent>
                </Select>
              </Campo>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-invitaciones-junta" className="text-sm font-normal">Encabezado con los datos de la junta</Label>
                <Switch id="reporte-invitaciones-junta" checked={cfg.encabezadoJunta} onCheckedChange={(encabezadoJunta) => cambiar({ encabezadoJunta })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-invitaciones-filtros" className="text-sm font-normal">Mostrar filtros en la hoja</Label>
                <Switch id="reporte-invitaciones-filtros" checked={cfg.mostrarFiltros} onCheckedChange={(mostrarFiltros) => cambiar({ mostrarFiltros })} />
              </div>
              <p className="text-xs text-muted-foreground">No se incluyen mensajes personalizados ni enlaces de invitación.</p>
              <Campo id="reporte-invitaciones-orientacion" etiqueta="Papel (carta)">
                <ToggleGroup id="reporte-invitaciones-orientacion" type="single" variant="outline" size="sm" value={cfg.orientacion} aria-label="Orientación del papel" className="w-full"
                  onValueChange={(valor) => { if (valor) cambiar({ orientacion: valor as ConfigInvitaciones["orientacion"] }) }}>
                  <ToggleGroupItem value="vertical" className="flex-1">Vertical</ToggleGroupItem>
                  <ToggleGroupItem value="horizontal" className="flex-1">Horizontal</ToggleGroupItem>
                </ToggleGroup>
              </Campo>
            </fieldset>
          </div>

          <div className={`min-h-64 min-w-0 bg-muted p-2 sm:p-4 lg:overflow-auto ${panel === "opciones" ? "max-lg:hidden" : ""}`} aria-busy={datos.estado === "cargando"}>
            {datos.estado === "cargando" && (
              <div role="status" className="mx-auto flex max-w-md flex-col gap-3 py-16 text-center text-sm text-muted-foreground">
                <p>Cargando {datos.total ? `${datos.cargadas} de ${datos.total} invitaciones` : "las invitaciones"}…</p>
                <Progress value={datos.total ? Math.min(100, Math.round((datos.cargadas / datos.total) * 100)) : undefined} aria-label="Avance de la carga" />
              </div>
            )}
            {datos.estado === "error" && (
              <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center text-sm">
                <p>{datos.error}</p>
                <Button variant="outline" onClick={datos.recargar}>Reintentar</Button>
              </div>
            )}
            {reporte && (
              <div
                className="mx-auto w-full"
                style={{
                  width: cfg.orientacion === "horizontal" ? "100%" : "80%",
                  maxWidth: cfg.orientacion === "horizontal" ? "11in" : "8.5in",
                }}
              >
                <HojaReporte
                  reporte={reporte}
                  junta={cfg.encabezadoJunta ? junta : null}
                  emitido={emitido}
                  version={version}
                  maxFilas={30}
                  truncadoDe={datos.truncado ? datos.total : undefined}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p role="status" className="text-xs text-muted-foreground">
            {reporte ? `${totalDeFilas(reporte)} invitaciones en el reporte${datos.truncado ? ` (límite de ${datos.filas.length} filas)` : ""}` : datos.estado === "cargando" ? "Cargando…" : " "}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button variant="outline" className="order-3 col-span-2 sm:order-0 sm:col-span-1" onClick={() => onOpenChange(false)}>Cerrar</Button>
            <Button variant="outline" className="order-2 sm:order-0" onClick={descargar} disabled={!listo}><DownloadIcon /> Descargar CSV</Button>
            <Button className="order-1 sm:order-0" onClick={imprimir} disabled={!listo || imprimiendo}><PrinterIcon /> Imprimir</Button>
          </div>
        </div>
      </DialogContent>

      {imprimiendo && reporte && createPortal(
        <div data-reporte-impresion className="hidden print:block">
          <style>{`@page { size: letter ${cfg.orientacion === "horizontal" ? "landscape" : "portrait"}; margin: 0 14mm 14mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 9pt sans-serif; color: #555; } } [data-reporte-impresion] { padding-top: 14mm; -webkit-box-decoration-break: clone; box-decoration-break: clone; }`}</style>
          <HojaReporte reporte={reporte} junta={cfg.encabezadoJunta ? junta : null} emitido={emitido} version={version} truncadoDe={datos.truncado ? datos.total : undefined} />
        </div>,
        document.body,
      )}
    </Dialog>
  )
}
