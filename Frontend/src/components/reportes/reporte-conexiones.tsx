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
import { useCargaCompleta } from "@/hooks/use-carga-completa"
import { useDebounced } from "@/hooks/use-debounced"
import { useJuntaRecibo } from "@/hooks/use-junta-recibo"
import { useNombreDeTarifa } from "@/hooks/use-nombre-tarifa"
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { fechaHora12 } from "@/lib/hora-honduras"
import { conexionesTarifaRespuestaSchema, morososRespuestaSchema } from "@/lib/modulos/contratos"
import { conexionesListaSchema } from "@/lib/modulos/contratos-operacion"
import { ETIQUETA_ESTADO_CONEXION } from "@/lib/modulos/etiquetas"
import { hoyLocal } from "@/lib/operaciones-api"
import {
  armarReporteConexiones, CIFRAS_MORA_CONEXIONES, CIFRAS_TODAS, COLUMNAS_MORA_CONEXIONES, COLUMNAS_TODAS, configInicialConexiones, CONTENIDOS_CONEXIONES,
  ORDENES_MORA_CONEXIONES, ORDENES_TODAS, type ConfigConexiones, type ContenidoConexiones, type ContextoConexiones,
} from "@/lib/reportes/conexiones"
import { aCsv, descargarTexto, totalDeFilas } from "@/lib/reportes/tipos"

/**
 * Reporte de todo el módulo Conexiones: todas las conexiones, las que están en mora y las que se deben suspender.
 * Las opciones están a la izquierda y la hoja que se imprime, a la derecha. Imprimir usa el diálogo del navegador (también guarda como PDF).
 */
export function ReporteConexiones({ open, onOpenChange, inicial }: {
  open: boolean
  onOpenChange: (abierto: boolean) => void
  /** Filtros que ya tenía la pantalla de Conexiones: el reporte parte de lo que la persona estaba viendo. */
  inicial: Partial<ConfigConexiones>
}) {
  const auth = useAuth()
  const { sectores, calles } = useCatalogos()
  const junta = useJuntaRecibo()
  const version = useVersionSistema(open)
  const puedeMora = auth.can("cobros.ver")
  const [cfg, setCfg] = React.useState<ConfigConexiones>(() => configInicialConexiones(inicial))
  const [texto, setTexto] = React.useState(inicial.busqueda ?? "")
  const busqueda = useDebounced(texto.trim(), 300)
  const [imprimiendo, setImprimiendo] = React.useState(false)
  const [panel, setPanel] = React.useState<"opciones" | "vista">("vista")
  const hoy = hoyLocal()
  const cambiar = (parcial: Partial<ConfigConexiones>) => setCfg((c) => ({ ...c, ...parcial }))
  const esMora = cfg.contenido !== "todas"

  // Cambiar de junta cierra el reporte y descarta lo cargado (V14).
  const juntaInicial = React.useRef(auth.juntaId)
  React.useEffect(() => { if (auth.juntaId !== juntaInicial.current) onOpenChange(false) }, [auth.juntaId, onOpenChange])

  const conexiones = useCargaCompleta({
    permiso: "conexiones.ver", sub: esMora ? null : "/conexiones", schema: conexionesListaSchema,
    consulta: { search: busqueda || undefined, estado: cfg.estado === "todos" ? undefined : cfg.estado, sectorId: cfg.sectorId === "todos" ? undefined : Number(cfg.sectorId) },
  })
  // La tarifa por conexión aporta el nombre del abonado, la tarifa y el monto; sin `catalogos.ver` el reporte sale sin esas columnas.
  const tarifas = useCargaCompleta({ permiso: "catalogos.ver", sub: esMora ? null : "/conexiones-tarifa", schema: conexionesTarifaRespuestaSchema, consulta: {} })
  const nombreTarifa = useNombreDeTarifa()
  const mora = useCargaCompleta({
    permiso: "cobros.ver", sub: esMora ? "/morosos" : null, schema: morososRespuestaSchema,
    consulta: { q: busqueda || undefined, sectorId: cfg.sectorId === "todos" ? undefined : cfg.sectorId, candidataSuspension: cfg.contenido === "suspender" ? true : undefined },
  })

  const contexto = React.useMemo<ContextoConexiones>(() => ({
    sector: (id) => sectores.find((s) => Number(s.id) === id)?.nombre ?? `Sector #${id}`,
    calle: (id) => (id === null ? "—" : (calles.find((c) => Number(c.id) === id)?.nombre ?? "—")),
    tarifas: tarifas.estado === "listo" ? new Map(tarifas.filas.map((t) => [t.conexionId, { ...t, tarifa: nombreTarifa(t.tarifa, t.tipoTarifaId) }])) : null,
  }), [sectores, calles, tarifas.estado, tarifas.filas, nombreTarifa])

  const estadoTodas = conexiones.estado === "error" || tarifas.estado === "error" ? "error"
    : conexiones.estado === "cargando" || tarifas.estado === "cargando" ? "cargando" : "listo"
  const datos = esMora
    ? { estado: mora.estado, cargadas: mora.cargadas, total: mora.total, truncado: mora.truncado, error: mora.error, recargar: mora.recargar }
    : { estado: estadoTodas, cargadas: conexiones.cargadas, total: conexiones.total, truncado: conexiones.truncado, error: conexiones.error ?? tarifas.error, recargar: () => { conexiones.recargar(); tarifas.recargar() } }
  const nombreSector = cfg.sectorId === "todos" ? null : (sectores.find((s) => s.id === cfg.sectorId)?.nombre ?? null)
  const reporte = React.useMemo(
    () => (datos.estado !== "listo" ? null
      : armarReporteConexiones({ ...cfg, busqueda }, esMora ? null : { filas: conexiones.filas, contexto }, esMora ? mora.filas : null, nombreSector)),
    // Las filas cambian de referencia solo cuando llega otra carga.
    [datos.estado, cfg, busqueda, esMora, conexiones.filas, mora.filas, contexto, nombreSector],
  )
  const [emitido, setEmitido] = React.useState(() => fechaHora12(new Date()))
  const listo = reporte !== null
  const hayMasEnLaJunta = datos.truncado ? datos.total : undefined

  React.useEffect(() => {
    if (!imprimiendo) return
    const terminar = () => setImprimiendo(false)
    window.addEventListener("afterprint", terminar, { once: true })
    // Dos cuadros: la copia de impresión ya está en el documento cuando se abre el diálogo del navegador.
    const cuadro = requestAnimationFrame(() => requestAnimationFrame(() => window.print()))
    return () => { cancelAnimationFrame(cuadro); window.removeEventListener("afterprint", terminar) }
  }, [imprimiendo])

  const descargar = () => { if (reporte) descargarTexto(`conexiones-${hoy}.csv`, aCsv(reporte)) }
  const imprimir = () => { if (!listo) return; setEmitido(fechaHora12(new Date())); setImprimiendo(true) }
  const clave = esMora ? "mora" : "todas"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid max-h-[92dvh] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-full max-sm:rounded-none sm:max-w-6xl">
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle className="text-base">Reporte de conexiones</DialogTitle>
          <DialogDescription>Elige qué incluir; la hoja es la que se imprime o se descarga.</DialogDescription>
          <ToggleGroup type="single" variant="outline" size="sm" value={panel} aria-label="Qué ver en pantalla" className="mt-1 w-full lg:hidden"
            onValueChange={(valor) => { if (valor) setPanel(valor as "opciones" | "vista") }}>
            <ToggleGroupItem value="vista" className="flex-1">Vista previa</ToggleGroupItem>
            <ToggleGroupItem value="opciones" className="flex-1">Opciones</ToggleGroupItem>
          </ToggleGroup>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto lg:grid-cols-[21rem_minmax(0,1fr)] lg:overflow-hidden">
          <div className={`flex min-w-0 flex-col gap-5 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0 ${panel === "vista" ? "max-lg:hidden" : ""}`}>
            <Campo id="reporte-con-contenido" etiqueta="Contenido">
              <ToggleGroup id="reporte-con-contenido" type="single" variant="outline" size="sm" value={cfg.contenido} aria-label="Contenido del reporte" className="w-full"
                onValueChange={(valor) => { if (valor) cambiar({ contenido: valor as ContenidoConexiones }) }}>
                {(Object.keys(CONTENIDOS_CONEXIONES) as ContenidoConexiones[]).filter((c) => c === "todas" || puedeMora).map((c) => (
                  <ToggleGroupItem key={c} value={c} className="flex-1">{c === "todas" ? "Todas" : CONTENIDOS_CONEXIONES[c]}</ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Campo>

            <Campo id="reporte-con-buscar" etiqueta="Buscar">
              <InputGroup>
                <InputGroupAddon><SearchIcon /></InputGroupAddon>
                <InputGroupInput id="reporte-con-buscar" placeholder={esMora ? "Nombre, código o DNI…" : "Código o dirección…"} value={texto} onChange={(e) => setTexto(e.target.value)} />
              </InputGroup>
            </Campo>

            <div className="grid gap-3 sm:grid-cols-2">
              {!esMora && (
                <Campo id="reporte-con-estado" etiqueta="Estado de la conexión">
                  <Select value={cfg.estado} onValueChange={(valor) => cambiar({ estado: valor as ConfigConexiones["estado"] })}>
                    <SelectTrigger id="reporte-con-estado" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos</SelectItem>
                      {Object.entries(ETIQUETA_ESTADO_CONEXION).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Campo>
              )}
              <Campo id="reporte-con-sector" etiqueta="Sector">
                <Select value={cfg.sectorId} onValueChange={(valor) => cambiar({ sectorId: valor })}>
                  <SelectTrigger id="reporte-con-sector" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos los sectores</SelectItem>
                    {sectores.map((s) => <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Campo>
            </div>

            <Casillas leyenda="Campos a mostrar" prefijo={`campo-con-${clave}`} opciones={esMora ? COLUMNAS_MORA_CONEXIONES : COLUMNAS_TODAS} activas={cfg.columnas[clave]} onCambio={(ids) => cambiar({ columnas: { ...cfg.columnas, [clave]: ids } })} />
            <Casillas leyenda="Cifras del resumen" prefijo={`cifra-con-${clave}`} opciones={esMora ? CIFRAS_MORA_CONEXIONES : CIFRAS_TODAS} activas={cfg.cifras[clave]} onCambio={(ids) => cambiar({ cifras: { ...cfg.cifras, [clave]: ids } })} />
            {esMora && <p className="text-xs text-muted-foreground">El DNI sale enmascarado: el servidor no lo entrega completo en los listados.</p>}

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Formato</legend>
              <Campo id="reporte-con-orden" etiqueta="Ordenar por">
                {esMora ? (
                  <Select value={cfg.ordenMora} onValueChange={(valor) => cambiar({ ordenMora: valor as ConfigConexiones["ordenMora"] })}>
                    <SelectTrigger id="reporte-con-orden" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(ORDENES_MORA_CONEXIONES).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Select value={cfg.ordenTodas} onValueChange={(valor) => cambiar({ ordenTodas: valor as ConfigConexiones["ordenTodas"] })}>
                    <SelectTrigger id="reporte-con-orden" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(ORDENES_TODAS).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}</SelectContent>
                  </Select>
                )}
              </Campo>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-con-agrupar" className="text-sm font-normal">Agrupar por sector</Label>
                <Switch id="reporte-con-agrupar" checked={cfg.agruparPorSector} onCheckedChange={(valor) => cambiar({ agruparPorSector: valor })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-con-junta" className="text-sm font-normal">Encabezado con los datos de la junta</Label>
                <Switch id="reporte-con-junta" checked={cfg.encabezadoJunta} onCheckedChange={(valor) => cambiar({ encabezadoJunta: valor })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-con-filtros" className="text-sm font-normal">Imprimir los filtros aplicados</Label>
                <Switch id="reporte-con-filtros" checked={cfg.mostrarFiltros} onCheckedChange={(valor) => cambiar({ mostrarFiltros: valor })} />
              </div>
              <Campo id="reporte-con-orientacion" etiqueta="Papel (carta)">
                <ToggleGroup id="reporte-con-orientacion" type="single" variant="outline" size="sm" value={cfg.orientacion} aria-label="Orientación del papel" className="w-full"
                  onValueChange={(valor) => { if (valor) cambiar({ orientacion: valor as ConfigConexiones["orientacion"] }) }}>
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
            {reporte ? `${totalDeFilas(reporte)} conexiones en el reporte` : datos.estado === "cargando" ? "Cargando…" : " "}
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
