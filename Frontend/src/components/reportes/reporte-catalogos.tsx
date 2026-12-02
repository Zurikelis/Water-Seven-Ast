import * as React from "react"
import { createPortal } from "react-dom"
import { DownloadIcon, PrinterIcon, SearchIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { useCatalogos } from "@/components/catalogos-provider"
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
import { useJuntaRecibo } from "@/hooks/use-junta-recibo"
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { SIN_SECTOR } from "@/lib/catalogos"
import { fechaHora12 } from "@/lib/hora-honduras"
import { hoyLocal } from "@/lib/operaciones-api"
import {
  armarReporteCatalogo, CIFRAS_CATALOGO, COLUMNAS_CATALOGO, configInicialCatalogo, ETIQUETA_ESTADO_TARIFA, ORDENES_CATALOGO, TEXTOS_CATALOGO,
  type ConfigCatalogo, type TipoCatalogo,
} from "@/lib/reportes/catalogos"
import { aCsv, descargarTexto, totalDeFilas } from "@/lib/reportes/tipos"

/**
 * Reporte de un catálogo de la junta (Sectores, Calles, Tipos de tarifa o Tarifas). Misma estructura que el resto de los
 * reportes: opciones a la izquierda y la hoja que se imprime a la derecha. Los catálogos ya están completos en el navegador.
 */
export function ReporteCatalogos({ open, onOpenChange, tipo, inicial }: {
  open: boolean
  onOpenChange: (abierto: boolean) => void
  tipo: TipoCatalogo
  /** Filtros que ya tenía la pantalla: el reporte parte de lo que la persona estaba viendo. */
  inicial: Partial<ConfigCatalogo>
}) {
  const auth = useAuth()
  const { sectores, calles, tipos, tarifas, loading, error, reload } = useCatalogos()
  const junta = useJuntaRecibo()
  const version = useVersionSistema(open)
  const [cfg, setCfg] = React.useState<ConfigCatalogo>(() => configInicialCatalogo(inicial))
  const [imprimiendo, setImprimiendo] = React.useState(false)
  const [panel, setPanel] = React.useState<"opciones" | "vista">("vista")
  const [emitido, setEmitido] = React.useState(() => fechaHora12(new Date()))
  const [hoy] = React.useState(hoyLocal)
  const textos = TEXTOS_CATALOGO[tipo]
  const juntaNombre = auth.juntas.find((j) => j.id === auth.juntaId)?.name ?? ""
  const cambiar = (parcial: Partial<ConfigCatalogo>) => setCfg((c) => ({ ...c, ...parcial }))

  // Cambiar de junta cierra el reporte y descarta lo cargado (V14).
  const juntaInicial = React.useRef(auth.juntaId)
  React.useEffect(() => { if (auth.juntaId !== juntaInicial.current) onOpenChange(false) }, [auth.juntaId, onOpenChange])
  React.useEffect(() => { if (open && !auth.can("catalogos.ver")) onOpenChange(false) }, [open, auth, onOpenChange])

  const reporte = React.useMemo(
    () => (loading || error ? null : armarReporteCatalogo(tipo, cfg, { sectores, calles, tipos, tarifas }, juntaNombre, hoy)),
    [loading, error, tipo, cfg, sectores, calles, tipos, tarifas, juntaNombre, hoy],
  )
  const listo = reporte !== null

  React.useEffect(() => {
    if (!imprimiendo) return
    const terminar = () => setImprimiendo(false)
    window.addEventListener("afterprint", terminar, { once: true })
    // Dos cuadros: la copia de impresión ya está en el documento cuando se abre el diálogo del navegador.
    const cuadro = requestAnimationFrame(() => requestAnimationFrame(() => window.print()))
    return () => { cancelAnimationFrame(cuadro); window.removeEventListener("afterprint", terminar) }
  }, [imprimiendo])

  const descargar = () => { if (reporte) descargarTexto(`${textos.archivo}-${hoy}.csv`, aCsv(reporte)) }
  const imprimir = () => { if (!listo) return; setEmitido(fechaHora12(new Date())); setImprimiendo(true) }
  const conEstadoActivo = tipo !== "tarifas"
  const agrupable = tipo === "calles" || tipo === "tarifas"
  const claveAgrupar = tipo === "calles" ? "calles" : "tarifas"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid max-h-[92dvh] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-full max-sm:rounded-none sm:max-w-6xl">
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle className="text-base">Reporte de {textos.plural}</DialogTitle>
          <DialogDescription>Elige qué incluir; la hoja es la que se imprime o se descarga.</DialogDescription>
          <ToggleGroup type="single" variant="outline" size="sm" value={panel} aria-label="Qué ver en pantalla" className="mt-1 w-full lg:hidden"
            onValueChange={(valor) => { if (valor) setPanel(valor as "opciones" | "vista") }}>
            <ToggleGroupItem value="vista" className="flex-1">Vista previa</ToggleGroupItem>
            <ToggleGroupItem value="opciones" className="flex-1">Opciones</ToggleGroupItem>
          </ToggleGroup>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto lg:grid-cols-[21rem_minmax(0,1fr)] lg:overflow-hidden">
          <div className={`flex min-w-0 flex-col gap-5 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0 ${panel === "vista" ? "max-lg:hidden" : ""}`}>
            <Campo id="reporte-cat-buscar" etiqueta="Buscar">
              <InputGroup>
                <InputGroupAddon><SearchIcon /></InputGroupAddon>
                <InputGroupInput id="reporte-cat-buscar" maxLength={100} placeholder={textos.buscar} value={cfg.busqueda} onChange={(e) => cambiar({ busqueda: e.target.value })} />
              </InputGroup>
            </Campo>

            <div className="grid gap-3 sm:grid-cols-2">
              {conEstadoActivo && (
                <Campo id="reporte-cat-estado" etiqueta="Estado">
                  <Select value={cfg.estado} onValueChange={(valor) => cambiar({ estado: valor as ConfigCatalogo["estado"] })}>
                    <SelectTrigger id="reporte-cat-estado" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="todos">Todos</SelectItem><SelectItem value="activos">Activos</SelectItem><SelectItem value="inactivos">Inactivos</SelectItem></SelectContent>
                  </Select>
                </Campo>
              )}
              {tipo === "calles" && (
                <Campo id="reporte-cat-sector" etiqueta="Sector">
                  <Select value={cfg.sectorId} onValueChange={(valor) => cambiar({ sectorId: valor })}>
                    <SelectTrigger id="reporte-cat-sector" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos los sectores</SelectItem>
                      <SelectItem value={SIN_SECTOR}>Sin sector</SelectItem>
                      {sectores.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Campo>
              )}
              {tipo === "tarifas" && (
                <>
                  <Campo id="reporte-cat-tipo" etiqueta="Tipo de tarifa">
                    <Select value={cfg.tipoId} onValueChange={(valor) => cambiar({ tipoId: valor })}>
                      <SelectTrigger id="reporte-cat-tipo" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todos">Todos los tipos</SelectItem>
                        {tipos.map((t) => <SelectItem key={t.id} value={t.id}>{t.nombre}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Campo>
                  <Campo id="reporte-cat-vigencia" etiqueta="Estado de la tarifa">
                    <Select value={cfg.vigencia} onValueChange={(valor) => cambiar({ vigencia: valor as ConfigCatalogo["vigencia"] })}>
                      <SelectTrigger id="reporte-cat-vigencia" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todas">Todas</SelectItem>
                        {Object.entries(ETIQUETA_ESTADO_TARIFA).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Campo>
                </>
              )}
            </div>

            <Casillas leyenda="Campos a mostrar" prefijo={`campo-${tipo}`} opciones={COLUMNAS_CATALOGO[tipo]} activas={cfg.columnas[tipo]} onCambio={(ids) => cambiar({ columnas: { ...cfg.columnas, [tipo]: ids } })} />
            <Casillas leyenda="Cifras del resumen" prefijo={`cifra-${tipo}`} opciones={CIFRAS_CATALOGO[tipo]} activas={cfg.cifras[tipo]} onCambio={(ids) => cambiar({ cifras: { ...cfg.cifras, [tipo]: ids } })} />

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Formato</legend>
              <Campo id="reporte-cat-orden" etiqueta="Ordenar por">
                <Select value={cfg.orden[tipo]} onValueChange={(valor) => cambiar({ orden: { ...cfg.orden, [tipo]: valor } })}>
                  <SelectTrigger id="reporte-cat-orden" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(ORDENES_CATALOGO[tipo]).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}</SelectContent>
                </Select>
              </Campo>
              {agrupable && (
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="reporte-cat-agrupar" className="text-sm font-normal">{tipo === "calles" ? "Agrupar por sector" : "Agrupar por tipo de tarifa"}</Label>
                  <Switch id="reporte-cat-agrupar" checked={cfg.agrupar[claveAgrupar]} onCheckedChange={(valor) => cambiar({ agrupar: { ...cfg.agrupar, [claveAgrupar]: valor } })} />
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-cat-junta" className="text-sm font-normal">Encabezado con los datos de la junta</Label>
                <Switch id="reporte-cat-junta" checked={cfg.encabezadoJunta} onCheckedChange={(valor) => cambiar({ encabezadoJunta: valor })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-cat-filtros" className="text-sm font-normal">Imprimir los filtros aplicados</Label>
                <Switch id="reporte-cat-filtros" checked={cfg.mostrarFiltros} onCheckedChange={(valor) => cambiar({ mostrarFiltros: valor })} />
              </div>
              <Campo id="reporte-cat-orientacion" etiqueta="Papel (carta)">
                <ToggleGroup id="reporte-cat-orientacion" type="single" variant="outline" size="sm" value={cfg.orientacion} aria-label="Orientación del papel" className="w-full"
                  onValueChange={(valor) => { if (valor) cambiar({ orientacion: valor as ConfigCatalogo["orientacion"] }) }}>
                  <ToggleGroupItem value="vertical" className="flex-1">Vertical</ToggleGroupItem>
                  <ToggleGroupItem value="horizontal" className="flex-1">Horizontal</ToggleGroupItem>
                </ToggleGroup>
              </Campo>
            </fieldset>
          </div>

          <div className={`min-h-64 min-w-0 bg-muted p-2 sm:p-4 lg:overflow-auto ${panel === "opciones" ? "max-lg:hidden" : ""}`} aria-busy={loading}>
            {loading && (
              <div role="status" className="mx-auto flex max-w-md flex-col gap-3 py-16 text-center text-sm text-muted-foreground">
                <p>Cargando los catálogos…</p>
                <Progress value={undefined} aria-label="Avance de la carga" />
              </div>
            )}
            {error && (
              <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center text-sm">
                <p>{error}</p>
                <Button variant="outline" onClick={reload}>Reintentar</Button>
              </div>
            )}
            {reporte && (
              <div className="mx-auto w-full" style={{ maxWidth: cfg.orientacion === "horizontal" ? "11in" : "8.5in" }}>
                <HojaReporte reporte={reporte} junta={cfg.encabezadoJunta ? junta : null} emitido={emitido} version={version} maxFilas={30} />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p role="status" className="text-xs text-muted-foreground">
            {reporte ? `${totalDeFilas(reporte)} ${textos.plural} en el reporte` : loading ? "Cargando…" : " "}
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
          <HojaReporte reporte={reporte} junta={cfg.encabezadoJunta ? junta : null} emitido={emitido} version={version} />
        </div>,
        document.body,
      )}
    </Dialog>
  )
}
