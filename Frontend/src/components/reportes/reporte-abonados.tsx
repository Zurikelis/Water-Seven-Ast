import { rangoInvertido, MENSAJE_RANGO } from "@/lib/validaciones"
import * as React from "react"
import { createPortal } from "react-dom"
import { DownloadIcon, PrinterIcon, SearchIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { CampoFecha } from "@/components/campo-fecha"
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
import { useOpcionesCatalogo } from "@/hooks/use-opciones-catalogo"
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { fechaHora12 } from "@/lib/hora-honduras"
import { morososRespuestaSchema } from "@/lib/modulos/contratos"
import { abonadosListaSchema } from "@/lib/modulos/contratos-operacion"
import { hoyLocal } from "@/lib/operaciones-api"
import {
  armarReporteAbonados, CIFRAS_MORA, CIFRAS_PADRON, COLUMNAS_MORA, COLUMNAS_PADRON, configInicial, CONTENIDOS, ORDENES_MORA, ORDENES_PADRON,
  type ConfigAbonados, type Contenido,
} from "@/lib/reportes/abonados"
import { aCsv, descargarTexto, totalDeFilas } from "@/lib/reportes/tipos"

/** Grupo de casillas (campos o cifras) con las obligatorias siempre marcadas. */
function Casillas({ leyenda, prefijo, opciones, activas, onCambio }: {
  leyenda: string
  prefijo: string
  opciones: { id: string; titulo: string; obligatoria?: boolean }[]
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

/**
 * Reporte de todo el módulo Abonados: padrón, en mora y a suspender. Las opciones (filtros, fechas, campos, cifras y formato)
 * están a la izquierda y la hoja que se imprime, a la derecha. Imprimir usa el diálogo del navegador (también guarda como PDF).
 */
export function ReporteAbonados({ open, onOpenChange, inicial }: {
  open: boolean
  onOpenChange: (abierto: boolean) => void
  /** Filtros que ya tenía la pantalla de Abonados: el reporte parte de lo que la persona estaba viendo. */
  inicial: Partial<ConfigAbonados>
}) {
  const auth = useAuth()
  const opciones = useOpcionesCatalogo()
  const junta = useJuntaRecibo()
  const version = useVersionSistema(open)
  const puedeMora = auth.can("cobros.ver")
  const [cfg, setCfg] = React.useState<ConfigAbonados>(() => configInicial(inicial))
  const [texto, setTexto] = React.useState(inicial.busqueda ?? "")
  const busqueda = useDebounced(texto.trim(), 300)
  const [imprimiendo, setImprimiendo] = React.useState(false)
  const [panel, setPanel] = React.useState<"opciones" | "vista">("vista")
  const hoy = hoyLocal()
  const cambiar = (parcial: Partial<ConfigAbonados>) => setCfg((c) => ({ ...c, ...parcial }))
  const esMora = cfg.contenido !== "todos"
  const rangoInvalido = cfg.desde !== "" && cfg.hasta !== "" && cfg.desde > cfg.hasta

  // Cambiar de junta cierra el reporte y descarta lo cargado (V14).
  const juntaInicial = React.useRef(auth.juntaId)
  React.useEffect(() => { if (auth.juntaId !== juntaInicial.current) onOpenChange(false) }, [auth.juntaId, onOpenChange])

  const padron = useCargaCompleta({
    permiso: "abonados.ver", sub: esMora ? null : "/abonados", schema: abonadosListaSchema,
    consulta: { search: busqueda || undefined, estado: cfg.estado === "todos" ? undefined : cfg.estado },
  })
  const mora = useCargaCompleta({
    permiso: "cobros.ver", sub: esMora ? "/morosos" : null, schema: morososRespuestaSchema,
    consulta: { q: busqueda || undefined, sectorId: cfg.sectorId === "todos" ? undefined : cfg.sectorId, candidataSuspension: cfg.contenido === "suspender" ? true : undefined },
  })
  const datos = esMora ? mora : padron
  const nombreSector = cfg.sectorId === "todos" ? null : (opciones.sectores.find((s) => String(s.id) === cfg.sectorId)?.nombre ?? null)
  const reporte = React.useMemo(
    () => (datos.estado === "listo" ? armarReporteAbonados({ ...cfg, busqueda }, esMora ? null : padron.filas, esMora ? mora.filas : null, nombreSector) : null),
    // Las filas cambian de referencia solo cuando llega otra carga.
    [datos.estado, cfg, busqueda, esMora, padron.filas, mora.filas, nombreSector],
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

  const descargar = () => { if (reporte) descargarTexto(`abonados-${hoy}.csv`, aCsv(reporte)) }
  const imprimir = () => { setEmitido(fechaHora12(new Date())); setImprimiendo(true) }
  const columnas = esMora ? COLUMNAS_MORA : COLUMNAS_PADRON
  const cifras = esMora ? CIFRAS_MORA : CIFRAS_PADRON
  const clave = esMora ? "mora" : "padron"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* En pantallas pequeñas el reporte ocupa toda la pantalla y las opciones y la vista previa se alternan; desde «lg» van lado a lado. */}
      <DialogContent className="grid max-h-[92dvh] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-full max-sm:rounded-none sm:max-w-6xl">
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle className="text-base">Reporte de abonados</DialogTitle>
          <DialogDescription>Elige qué incluir; la hoja es la que se imprime o se descarga.</DialogDescription>
          <ToggleGroup type="single" variant="outline" size="sm" value={panel} aria-label="Qué ver en pantalla" className="mt-1 w-full lg:hidden"
            onValueChange={(valor) => { if (valor) setPanel(valor as "opciones" | "vista") }}>
            <ToggleGroupItem value="vista" className="flex-1">Vista previa</ToggleGroupItem>
            <ToggleGroupItem value="opciones" className="flex-1">Opciones</ToggleGroupItem>
          </ToggleGroup>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto lg:grid-cols-[21rem_minmax(0,1fr)] lg:overflow-hidden">
          <div className={`flex min-w-0 flex-col gap-5 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0 ${panel === "vista" ? "max-lg:hidden" : ""}`}>
            <Campo id="reporte-contenido" etiqueta="Contenido">
              <ToggleGroup id="reporte-contenido" type="single" variant="outline" size="sm" value={cfg.contenido} aria-label="Contenido del reporte" className="w-full"
                onValueChange={(valor) => { if (valor) cambiar({ contenido: valor as Contenido }) }}>
                {(Object.keys(CONTENIDOS) as Contenido[]).filter((c) => c === "todos" || puedeMora).map((c) => (
                  <ToggleGroupItem key={c} value={c} className="flex-1">{c === "todos" ? "Todos" : CONTENIDOS[c]}</ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Campo>

            <Campo id="reporte-buscar" etiqueta="Buscar">
              <InputGroup>
                <InputGroupAddon><SearchIcon /></InputGroupAddon>
                <InputGroupInput id="reporte-buscar" placeholder="Nombre o DNI…" value={texto} onChange={(e) => setTexto(e.target.value)} />
              </InputGroup>
            </Campo>

            {esMora ? (
              <Campo id="reporte-sector" etiqueta="Sector">
                <Select value={cfg.sectorId} onValueChange={(valor) => cambiar({ sectorId: valor })}>
                  <SelectTrigger id="reporte-sector" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos los sectores</SelectItem>
                    {opciones.sectores.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Campo>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Campo id="reporte-estado" etiqueta="Estado del abonado">
                    <Select value={cfg.estado} onValueChange={(valor) => cambiar({ estado: valor as ConfigAbonados["estado"] })}>
                      <SelectTrigger id="reporte-estado" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todos">Todos</SelectItem>
                        <SelectItem value="activo">Activos</SelectItem>
                        <SelectItem value="inactivo">Inactivos</SelectItem>
                      </SelectContent>
                    </Select>
                  </Campo>
                  <Campo id="reporte-tercera" etiqueta="Tercera edad">
                    <Select value={cfg.terceraEdad} onValueChange={(valor) => cambiar({ terceraEdad: valor as ConfigAbonados["terceraEdad"] })}>
                      <SelectTrigger id="reporte-tercera" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todos">Todos</SelectItem>
                        <SelectItem value="si">Solo tercera edad</SelectItem>
                        <SelectItem value="no">Sin tercera edad</SelectItem>
                      </SelectContent>
                    </Select>
                  </Campo>
                </div>
                <fieldset className="space-y-2">
                  <legend className="mb-1 text-xs font-medium text-muted-foreground">Registrados entre</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Campo id="reporte-desde" etiqueta="Desde"><CampoFecha id="reporte-desde" value={cfg.desde} max={hoy} onChange={(iso) => cambiar({ desde: iso })} /></Campo>
                    <Campo id="reporte-hasta" etiqueta="Hasta"><CampoFecha id="reporte-hasta" value={cfg.hasta} max={hoy} aria-invalid={rangoInvertido(cfg.desde, cfg.hasta)} onChange={(iso) => cambiar({ hasta: iso })} /></Campo>
                    {rangoInvertido(cfg.desde, cfg.hasta) && <p role="alert" className="text-sm text-destructive sm:col-span-2">{MENSAJE_RANGO}</p>}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button type="button" size="sm" variant="outline" onClick={() => cambiar({ desde: `${hoy.slice(0, 8)}01`, hasta: hoy })}>Este mes</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => cambiar({ desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy })}>Este año</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => cambiar({ desde: "", hasta: "" })}>Todo</Button>
                  </div>
                  {rangoInvalido && <p role="alert" className="text-sm text-destructive">La fecha inicial no puede ser posterior a la final.</p>}
                </fieldset>
              </>
            )}

            <Casillas leyenda="Campos a mostrar" prefijo={`campo-${clave}`} opciones={columnas} activas={cfg.columnas[clave]} onCambio={(ids) => cambiar({ columnas: { ...cfg.columnas, [clave]: ids } })} />
            <Casillas leyenda="Cifras del resumen" prefijo={`cifra-${clave}`} opciones={cifras} activas={cfg.cifras[clave]} onCambio={(ids) => cambiar({ cifras: { ...cfg.cifras, [clave]: ids } })} />

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Datos personales</legend>
              {!esMora && (
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="reporte-telefono" className="text-sm font-normal">Mostrar el teléfono completo</Label>
                  <Switch id="reporte-telefono" checked={cfg.telefonoCompleto} onCheckedChange={(valor) => cambiar({ telefonoCompleto: valor })} />
                </div>
              )}
              <p className="text-xs text-muted-foreground">El DNI siempre sale enmascarado: el servidor no lo entrega completo en los listados.</p>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Formato</legend>
              <Campo id="reporte-orden" etiqueta="Ordenar por">
                {esMora ? (
                  <Select value={cfg.ordenMora} onValueChange={(valor) => cambiar({ ordenMora: valor as ConfigAbonados["ordenMora"] })}>
                    <SelectTrigger id="reporte-orden" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(ORDENES_MORA).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Select value={cfg.ordenPadron} onValueChange={(valor) => cambiar({ ordenPadron: valor as ConfigAbonados["ordenPadron"] })}>
                    <SelectTrigger id="reporte-orden" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(ORDENES_PADRON).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}</SelectContent>
                  </Select>
                )}
              </Campo>
              {esMora && (
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="reporte-agrupar" className="text-sm font-normal">Agrupar por sector</Label>
                  <Switch id="reporte-agrupar" checked={cfg.agruparPorSector} onCheckedChange={(valor) => cambiar({ agruparPorSector: valor })} />
                </div>
              )}
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-junta" className="text-sm font-normal">Encabezado con los datos de la junta</Label>
                <Switch id="reporte-junta" checked={cfg.encabezadoJunta} onCheckedChange={(valor) => cambiar({ encabezadoJunta: valor })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-filtros" className="text-sm font-normal">Imprimir los filtros aplicados</Label>
                <Switch id="reporte-filtros" checked={cfg.mostrarFiltros} onCheckedChange={(valor) => cambiar({ mostrarFiltros: valor })} />
              </div>
              <Campo id="reporte-orientacion" etiqueta="Papel (carta)">
                <ToggleGroup id="reporte-orientacion" type="single" variant="outline" size="sm" value={cfg.orientacion} aria-label="Orientación del papel" className="w-full"
                  onValueChange={(valor) => { if (valor) cambiar({ orientacion: valor as ConfigAbonados["orientacion"] }) }}>
                  <ToggleGroupItem value="vertical" className="flex-1">Vertical</ToggleGroupItem>
                  <ToggleGroupItem value="horizontal" className="flex-1">Horizontal</ToggleGroupItem>
                </ToggleGroup>
              </Campo>
            </fieldset>
          </div>

          <div className={`min-h-64 min-w-0 bg-muted p-2 sm:p-4 lg:overflow-auto ${panel === "opciones" ? "max-lg:hidden" : ""}`} aria-busy={datos.estado === "cargando"}>
            {datos.estado === "cargando" && (
              <div role="status" className="mx-auto flex max-w-md flex-col gap-3 py-16 text-center text-sm text-muted-foreground">
                <p>Cargando {datos.total ? `${datos.cargadas} de ${datos.total}` : "los datos"}…</p>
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
            {reporte ? `${totalDeFilas(reporte)} ${esMora ? "conexiones" : "abonados"} en el reporte` : datos.estado === "cargando" ? "Cargando…" : " "}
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
