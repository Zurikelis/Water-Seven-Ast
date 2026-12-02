import * as React from "react"
import { createPortal } from "react-dom"
import { DownloadIcon, PrinterIcon, SearchIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { ComboboxFiltro } from "@/components/tabla/combobox-filtro"
import { HojaReporte } from "@/components/reportes/hoja-reporte"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useDebounced } from "@/hooks/use-debounced"
import { useJuntaRecibo } from "@/hooks/use-junta-recibo"
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { ACCIONES_POR_CATEGORIA, CATEGORIAS, MODULOS, etiquetaAccion } from "@/lib/bitacora-presentacion"
import { fechaHora12 } from "@/lib/hora-honduras"
import { hoyLocal } from "@/lib/operaciones-api"
import {
  armarReporteBitacora, cargarEventosBitacoraReporte, CIFRAS_BITACORA, COLUMNAS_BITACORA,
  configInicialBitacora, ORDENES_BITACORA, type ConfigBitacora, type FiltrosBitacora,
} from "@/lib/reportes/bitacora"
import { aCsv, descargarTexto, totalDeFilas } from "@/lib/reportes/tipos"

type Carga = {
  clave: string
  estado: "cargando" | "listo" | "error"
  filas: Awaited<ReturnType<typeof cargarEventosBitacoraReporte>>["filas"]
  cargadas: number
  total: number
  totalActores: number
  truncado: boolean
  error: string | null
}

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

export function ReporteBitacora({ open, onOpenChange, inicial, juntaId }: {
  open: boolean
  onOpenChange: (abierto: boolean) => void
  inicial: Partial<ConfigBitacora>
  juntaId: number
}) {
  const auth = useAuth()
  const junta = useJuntaRecibo()
  const version = useVersionSistema(open)
  const [cfg, setCfg] = React.useState<ConfigBitacora>(() => configInicialBitacora(inicial))
  const [texto, setTexto] = React.useState(inicial.persona ?? "")
  const [intento, setIntento] = React.useState(0)
  const [carga, setCarga] = React.useState<Carga | null>(null)
  const [imprimiendo, setImprimiendo] = React.useState(false)
  const [panel, setPanel] = React.useState<"opciones" | "vista">("vista")
  const [emitido, setEmitido] = React.useState(() => fechaHora12(new Date()))
  const busqueda = useDebounced(texto.trim(), 300)
  const juntaInicial = React.useRef(juntaId)
  const autorizado = auth.can("bitacora.ver") && auth.juntaId === juntaId
  const filtrosCarga = React.useMemo<FiltrosBitacora>(() => ({
    persona: busqueda,
    modulo: cfg.modulo,
    accion: cfg.accion,
    desde: cfg.desde,
    hasta: cfg.hasta,
  }), [busqueda, cfg.modulo, cfg.accion, cfg.desde, cfg.hasta])
  const clave = `${auth.identityKey}:${juntaId}:${JSON.stringify(filtrosCarga)}:${intento}`
  const datos = carga?.clave === clave
    ? carga
    : { clave, estado: "cargando" as const, filas: [], cargadas: 0, total: 0, totalActores: 0, truncado: false, error: null }
  const reporte = React.useMemo(
    () => datos.estado === "listo"
      ? armarReporteBitacora({ ...cfg, persona: busqueda }, datos.filas, junta.nombre, datos.totalActores)
      : null,
    [datos.estado, datos.filas, datos.totalActores, cfg, busqueda, junta.nombre],
  )
  const listo = reporte !== null
  const hoy = hoyLocal()

  React.useEffect(() => {
    if (!open || !autorizado) return
    const control = new AbortController()
    void cargarEventosBitacoraReporte(juntaId, filtrosCarga, control.signal, (cargadas, total) => {
      if (!control.signal.aborted) setCarga((actual) => actual?.clave === clave
        ? { ...actual, cargadas, total }
        : { clave, estado: "cargando", filas: [], cargadas, total, totalActores: 0, truncado: false, error: null })
    }).then(({ filas, total, totalActores, truncado }) => {
      if (!control.signal.aborted) setCarga({ clave, estado: "listo", filas, cargadas: filas.length, total, totalActores, truncado, error: null })
    }).catch((error: unknown) => {
      if (control.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return
      setCarga({ clave, estado: "error", filas: [], cargadas: 0, total: 0, totalActores: 0, truncado: false, error: error instanceof Error ? error.message : "No se pudo cargar la bitácora" })
    })
    return () => control.abort()
  }, [open, autorizado, juntaId, filtrosCarga, clave])

  React.useEffect(() => {
    if (juntaId !== juntaInicial.current) onOpenChange(false)
  }, [juntaId, onOpenChange])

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

  const cambiar = (parcial: Partial<ConfigBitacora>) => setCfg((actual) => ({ ...actual, ...parcial }))
  const imprimir = () => { if (!listo) return; setEmitido(fechaHora12(new Date())); setImprimiendo(true) }
  const descargar = () => {
    if (reporte) descargarTexto(`bitacora-${hoy}.csv`, aCsv(reporte))
  }
  const reintentar = () => setIntento((actual) => actual + 1)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid max-h-[92dvh] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-full max-sm:rounded-none sm:max-w-6xl">
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle className="text-base">Reporte de Bitácora</DialogTitle>
          <DialogDescription>Incluye los eventos que coinciden con los filtros de la junta seleccionada.</DialogDescription>
          <ToggleGroup type="single" variant="outline" size="sm" value={panel} aria-label="Qué ver en pantalla" className="mt-1 w-full lg:hidden"
            onValueChange={(valor) => { if (valor) setPanel(valor as "opciones" | "vista") }}>
            <ToggleGroupItem value="vista" className="flex-1">Vista previa</ToggleGroupItem>
            <ToggleGroupItem value="opciones" className="flex-1">Opciones</ToggleGroupItem>
          </ToggleGroup>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto lg:grid-cols-[21rem_minmax(0,1fr)] lg:overflow-hidden">
          <div className={`flex min-w-0 flex-col gap-5 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0 ${panel === "vista" ? "max-lg:hidden" : ""}`}>
            <Campo id="reporte-bitacora-persona" etiqueta="Persona">
              <InputGroup>
                <InputGroupAddon><SearchIcon /></InputGroupAddon>
                <InputGroupInput id="reporte-bitacora-persona" maxLength={80} placeholder="Nombre o correo…" value={texto} onChange={(evento) => setTexto(evento.target.value)} />
              </InputGroup>
            </Campo>

            <ComboboxFiltro
              etiqueta="Módulo del reporte"
              valor={cfg.modulo}
              onChange={(modulo) => cambiar({ modulo })}
              className="w-full"
              grupos={[{ opciones: [{ valor: "todos", etiqueta: "Todos los módulos" }, ...Object.entries(MODULOS).map(([valor, etiqueta]) => ({ valor, etiqueta }))] }]}
            />
            <ComboboxFiltro
              etiqueta="Acción del reporte"
              valor={cfg.accion}
              onChange={(accion) => cambiar({ accion })}
              className="w-full"
              grupos={[
                { opciones: [{ valor: "todas", etiqueta: "Todas las acciones" }] },
                ...ACCIONES_POR_CATEGORIA.map(({ categoria, acciones }) => ({
                  titulo: CATEGORIAS[categoria].etiqueta,
                  opciones: [{ valor: `cat:${categoria}`, etiqueta: `${CATEGORIAS[categoria].etiqueta} (todas)` }, ...acciones.map((accion) => ({ valor: `acc:${accion}`, etiqueta: etiquetaAccion(accion) }))],
                })),
              ]}
            />

            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Rango de fechas</legend>
              <div className="grid grid-cols-2 gap-3">
                <Campo id="reporte-bitacora-desde" etiqueta="Desde">
                  <Input id="reporte-bitacora-desde" type="date" value={cfg.desde} max={cfg.hasta || undefined} onChange={(evento) => cambiar({ desde: evento.target.value })} />
                </Campo>
                <Campo id="reporte-bitacora-hasta" etiqueta="Hasta">
                  <Input id="reporte-bitacora-hasta" type="date" value={cfg.hasta} min={cfg.desde || undefined} onChange={(evento) => cambiar({ hasta: evento.target.value })} />
                </Campo>
              </div>
            </fieldset>

            <Casillas leyenda="Campos a mostrar" prefijo="campo-bitacora" opciones={COLUMNAS_BITACORA} activas={cfg.columnas} onCambio={(columnas) => cambiar({ columnas })} />
            <Casillas leyenda="Cifras del resumen" prefijo="cifra-bitacora" opciones={CIFRAS_BITACORA} activas={cfg.cifras} onCambio={(cifras) => cambiar({ cifras })} />

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Formato</legend>
              <Campo id="reporte-bitacora-orden" etiqueta="Ordenar por">
                <Select value={cfg.orden} onValueChange={(valor) => cambiar({ orden: valor as ConfigBitacora["orden"] })}>
                  <SelectTrigger id="reporte-bitacora-orden" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(ORDENES_BITACORA).map(([valor, etiqueta]) => <SelectItem key={valor} value={valor}>{etiqueta}</SelectItem>)}</SelectContent>
                </Select>
              </Campo>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-bitacora-junta" className="text-sm font-normal">Encabezado con los datos de la junta</Label>
                <Switch id="reporte-bitacora-junta" checked={cfg.encabezadoJunta} onCheckedChange={(encabezadoJunta) => cambiar({ encabezadoJunta })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-bitacora-filtros" className="text-sm font-normal">Mostrar filtros en la hoja</Label>
                <Switch id="reporte-bitacora-filtros" checked={cfg.mostrarFiltros} onCheckedChange={(mostrarFiltros) => cambiar({ mostrarFiltros })} />
              </div>
              <p className="text-xs text-muted-foreground">El API no expone DNI ni teléfono. Correo, tabla, ID e IP están desactivados por defecto.</p>
              <Campo id="reporte-bitacora-orientacion" etiqueta="Papel (carta)">
                <ToggleGroup id="reporte-bitacora-orientacion" type="single" variant="outline" size="sm" value={cfg.orientacion} aria-label="Orientación del papel" className="w-full"
                  onValueChange={(valor) => { if (valor) cambiar({ orientacion: valor as ConfigBitacora["orientacion"] }) }}>
                  <ToggleGroupItem value="vertical" className="flex-1">Vertical</ToggleGroupItem>
                  <ToggleGroupItem value="horizontal" className="flex-1">Horizontal</ToggleGroupItem>
                </ToggleGroup>
              </Campo>
            </fieldset>
          </div>

          <div className={`min-h-64 min-w-0 bg-muted p-2 sm:p-4 lg:overflow-auto ${panel === "opciones" ? "max-lg:hidden" : ""}`} aria-busy={datos.estado === "cargando"}>
            {datos.estado === "cargando" && (
              <div role="status" className="mx-auto flex max-w-md flex-col gap-3 py-16 text-center text-sm text-muted-foreground">
                <p>{datos.total ? `Cargando ${datos.cargadas} de ${datos.total} eventos` : "Cargando los eventos de la bitácora"}…</p>
                <Progress value={datos.total ? Math.min(100, Math.round((datos.cargadas / datos.total) * 100)) : undefined} aria-label="Avance de la carga" />
              </div>
            )}
            {datos.estado === "error" && (
              <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center text-sm">
                <p>{datos.error}</p>
                <Button variant="outline" onClick={reintentar}>Reintentar</Button>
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
            {reporte ? `${totalDeFilas(reporte)} eventos incluidos${datos.truncado ? ` de ${datos.total}` : ""}` : datos.estado === "cargando" ? "Cargando…" : " "}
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
