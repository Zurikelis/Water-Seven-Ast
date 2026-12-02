import { rangoInvertido, MENSAJE_RANGO } from "@/lib/validaciones"
import * as React from "react"
import { createPortal } from "react-dom"
import { DownloadIcon, PrinterIcon, SearchIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { CampoFecha } from "@/components/campo-fecha"
import { Campo, Casillas } from "@/components/reportes/opciones-reporte"
import { HojaReporte } from "@/components/reportes/hoja-reporte"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useCargaCompleta } from "@/hooks/use-carga-completa"
import { useJuntaRecibo } from "@/hooks/use-junta-recibo"
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { fechaHora12 } from "@/lib/hora-honduras"
import { suspensionesRespuestaSchema } from "@/lib/modulos/contratos"
import { hoyLocal } from "@/lib/operaciones-api"
import {
  armarReporteSuspensiones, CIFRAS_SUSPENSIONES, COLUMNAS_SUSPENSIONES, configInicialSuspensiones, ORDENES_SUSPENSIONES, VISTAS_SUSPENSIONES,
  type ConfigSuspensiones, type VistaSuspensiones,
} from "@/lib/reportes/suspensiones"
import { aCsv, descargarTexto, totalDeFilas } from "@/lib/reportes/tipos"

/**
 * Reporte del historial de suspensiones y reconexiones. Las opciones están a la izquierda y la hoja que se imprime, a la
 * derecha. Imprimir usa el diálogo del navegador (también guarda como PDF).
 */
export function ReporteSuspensiones({ open, onOpenChange, inicial }: {
  open: boolean
  onOpenChange: (abierto: boolean) => void
  /** Vista que ya tenía la pantalla de Suspensiones: el reporte parte de lo que la persona estaba viendo. */
  inicial: Partial<ConfigSuspensiones>
}) {
  const auth = useAuth()
  const junta = useJuntaRecibo()
  const version = useVersionSistema(open)
  const [cfg, setCfg] = React.useState<ConfigSuspensiones>(() => configInicialSuspensiones(inicial))
  const [imprimiendo, setImprimiendo] = React.useState(false)
  const [panel, setPanel] = React.useState<"opciones" | "vista">("vista")
  const hoy = hoyLocal()
  const cambiar = (parcial: Partial<ConfigSuspensiones>) => setCfg((c) => ({ ...c, ...parcial }))
  const rangoInvalido = cfg.desde !== "" && cfg.hasta !== "" && cfg.desde > cfg.hasta

  // Cambiar de junta cierra el reporte y descarta lo cargado (V14).
  const juntaInicial = React.useRef(auth.juntaId)
  React.useEffect(() => { if (auth.juntaId !== juntaInicial.current) onOpenChange(false) }, [auth.juntaId, onOpenChange])

  // La API solo filtra «abiertas»; la búsqueda, el rango de fechas y el orden se aplican sobre lo cargado.
  const datos = useCargaCompleta({
    permiso: "cobros.ver", sub: "/suspensiones", schema: suspensionesRespuestaSchema,
    consulta: { abiertas: cfg.vista === "abiertas" ? true : undefined },
  })
  const reporte = React.useMemo(
    () => (datos.estado === "listo" ? armarReporteSuspensiones(cfg, datos.filas, hoy) : null),
    [datos.estado, datos.filas, cfg, hoy],
  )
  const [emitido, setEmitido] = React.useState(() => fechaHora12(new Date()))
  const listo = reporte !== null && !rangoInvalido
  const hayMasEnLaJunta = datos.truncado ? datos.total : undefined

  React.useEffect(() => {
    if (!imprimiendo) return
    const terminar = () => setImprimiendo(false)
    window.addEventListener("afterprint", terminar, { once: true })
    // Dos cuadros: la copia de impresión ya está en el documento cuando se abre el diálogo del navegador.
    const cuadro = requestAnimationFrame(() => requestAnimationFrame(() => window.print()))
    return () => { cancelAnimationFrame(cuadro); window.removeEventListener("afterprint", terminar) }
  }, [imprimiendo])

  const descargar = () => { if (reporte && listo) descargarTexto(`suspensiones-${hoy}.csv`, aCsv(reporte)) }
  const imprimir = () => { if (!listo) return; setEmitido(fechaHora12(new Date())); setImprimiendo(true) }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid max-h-[92dvh] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-full max-sm:rounded-none sm:max-w-6xl">
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle className="text-base">Reporte de suspensiones</DialogTitle>
          <DialogDescription>Elige qué incluir; la hoja es la que se imprime o se descarga.</DialogDescription>
          <ToggleGroup type="single" variant="outline" size="sm" value={panel} aria-label="Qué ver en pantalla" className="mt-1 w-full lg:hidden"
            onValueChange={(valor) => { if (valor) setPanel(valor as "opciones" | "vista") }}>
            <ToggleGroupItem value="vista" className="flex-1">Vista previa</ToggleGroupItem>
            <ToggleGroupItem value="opciones" className="flex-1">Opciones</ToggleGroupItem>
          </ToggleGroup>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto lg:grid-cols-[21rem_minmax(0,1fr)] lg:overflow-hidden">
          <div className={`flex min-w-0 flex-col gap-5 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0 ${panel === "vista" ? "max-lg:hidden" : ""}`}>
            <Campo id="reporte-sus-vista" etiqueta="Contenido">
              <ToggleGroup id="reporte-sus-vista" type="single" variant="outline" size="sm" value={cfg.vista} aria-label="Contenido del reporte" className="w-full"
                onValueChange={(valor) => { if (valor) cambiar({ vista: valor as VistaSuspensiones }) }}>
                {(Object.keys(VISTAS_SUSPENSIONES) as VistaSuspensiones[]).map((v) => <ToggleGroupItem key={v} value={v} className="flex-1">{VISTAS_SUSPENSIONES[v]}</ToggleGroupItem>)}
              </ToggleGroup>
            </Campo>

            <Campo id="reporte-sus-buscar" etiqueta="Buscar">
              <InputGroup>
                <InputGroupAddon><SearchIcon /></InputGroupAddon>
                <InputGroupInput id="reporte-sus-buscar" maxLength={100} placeholder="Código o motivo…" value={cfg.busqueda} onChange={(e) => cambiar({ busqueda: e.target.value })} />
              </InputGroup>
            </Campo>

            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Suspendidas entre</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo id="reporte-sus-desde" etiqueta="Desde"><CampoFecha id="reporte-sus-desde" value={cfg.desde} max={hoy} onChange={(iso) => cambiar({ desde: iso })} /></Campo>
                <Campo id="reporte-sus-hasta" etiqueta="Hasta"><CampoFecha id="reporte-sus-hasta" value={cfg.hasta} max={hoy} aria-invalid={rangoInvertido(cfg.desde, cfg.hasta)} onChange={(iso) => cambiar({ hasta: iso })} /></Campo>
                {rangoInvertido(cfg.desde, cfg.hasta) && <p role="alert" className="text-sm text-destructive sm:col-span-2">{MENSAJE_RANGO}</p>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button type="button" size="sm" variant="outline" onClick={() => cambiar({ desde: `${hoy.slice(0, 8)}01`, hasta: hoy })}>Este mes</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => cambiar({ desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy })}>Este año</Button>
                <Button type="button" size="sm" variant="outline" onClick={() => cambiar({ desde: "", hasta: "" })}>Todo</Button>
              </div>
              {rangoInvalido && <p role="alert" className="text-sm text-destructive">La fecha inicial no puede ser posterior a la final.</p>}
            </fieldset>

            <Casillas leyenda="Campos a mostrar" prefijo="campo-sus" opciones={COLUMNAS_SUSPENSIONES} activas={cfg.columnas} onCambio={(columnas) => cambiar({ columnas })} />
            <Casillas leyenda="Cifras del resumen" prefijo="cifra-sus" opciones={CIFRAS_SUSPENSIONES} activas={cfg.cifras} onCambio={(cifras) => cambiar({ cifras })} />

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Formato</legend>
              <Campo id="reporte-sus-orden" etiqueta="Ordenar por">
                <Select value={cfg.orden} onValueChange={(valor) => cambiar({ orden: valor as ConfigSuspensiones["orden"] })}>
                  <SelectTrigger id="reporte-sus-orden" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(ORDENES_SUSPENSIONES).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}</SelectContent>
                </Select>
              </Campo>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-sus-junta" className="text-sm font-normal">Encabezado con los datos de la junta</Label>
                <Switch id="reporte-sus-junta" checked={cfg.encabezadoJunta} onCheckedChange={(valor) => cambiar({ encabezadoJunta: valor })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-sus-filtros" className="text-sm font-normal">Imprimir los filtros aplicados</Label>
                <Switch id="reporte-sus-filtros" checked={cfg.mostrarFiltros} onCheckedChange={(valor) => cambiar({ mostrarFiltros: valor })} />
              </div>
              <Campo id="reporte-sus-orientacion" etiqueta="Papel (carta)">
                <ToggleGroup id="reporte-sus-orientacion" type="single" variant="outline" size="sm" value={cfg.orientacion} aria-label="Orientación del papel" className="w-full"
                  onValueChange={(valor) => { if (valor) cambiar({ orientacion: valor as ConfigSuspensiones["orientacion"] }) }}>
                  <ToggleGroupItem value="vertical" className="flex-1">Vertical</ToggleGroupItem>
                  <ToggleGroupItem value="horizontal" className="flex-1">Horizontal</ToggleGroupItem>
                </ToggleGroup>
              </Campo>
            </fieldset>
          </div>

          <div className={`min-h-64 min-w-0 bg-muted p-2 sm:p-4 lg:overflow-auto ${panel === "opciones" ? "max-lg:hidden" : ""}`} aria-busy={datos.estado === "cargando"}>
            {datos.estado === "cargando" && (
              <div role="status" className="mx-auto flex max-w-md flex-col gap-3 py-16 text-center text-sm text-muted-foreground">
                <p>Cargando {datos.total ? `${datos.cargadas} de ${datos.total}` : "las suspensiones"}…</p>
                <Progress value={datos.total ? Math.round((datos.cargadas / datos.total) * 100) : undefined} aria-label="Avance de la carga" />
              </div>
            )}
            {datos.estado === "error" && (
              <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center text-sm">
                <p>{datos.error}</p>
                <Button variant="outline" onClick={datos.recargar}>Reintentar</Button>
              </div>
            )}
            {reporte && (
              <div className="mx-auto w-full" style={{ maxWidth: cfg.orientacion === "horizontal" ? "11in" : "8.5in" }}>
                <HojaReporte reporte={reporte} junta={cfg.encabezadoJunta ? junta : null} emitido={emitido} version={version} maxFilas={30} truncadoDe={hayMasEnLaJunta} />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p role="status" className="text-xs text-muted-foreground">
            {reporte ? `${totalDeFilas(reporte)} suspensiones en el reporte` : datos.estado === "cargando" ? "Cargando…" : " "}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button variant="outline" className="order-3 col-span-2 sm:order-0 sm:col-span-1" onClick={() => onOpenChange(false)}>Cerrar</Button>
            <Button variant="outline" className="order-2 sm:order-0" onClick={descargar} disabled={!listo}><DownloadIcon /> Descargar CSV</Button>
            <Button className="order-1 sm:order-0" onClick={imprimir} disabled={!listo || imprimiendo}><PrinterIcon /> Imprimir</Button>
          </div>
        </div>
      </DialogContent>

      {/* Copia para el papel: solo existe mientras se imprime y ocupa el documento entero (ver «@media print» en index.css). */}
      {imprimiendo && reporte && createPortal(
        <div data-reporte-impresion className="hidden print:block">
          <style>{`@page { size: letter ${cfg.orientacion === "horizontal" ? "landscape" : "portrait"}; margin: 14mm; @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 9pt sans-serif; color: #555; } }`}</style>
          <HojaReporte reporte={reporte} junta={cfg.encabezadoJunta ? junta : null} emitido={emitido} version={version} truncadoDe={hayMasEnLaJunta} />
        </div>,
        document.body,
      )}
    </Dialog>
  )
}
