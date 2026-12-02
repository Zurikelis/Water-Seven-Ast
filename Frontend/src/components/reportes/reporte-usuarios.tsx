import * as React from "react"
import { createPortal } from "react-dom"
import { DownloadIcon, PrinterIcon, SearchIcon } from "lucide-react"
import { format } from "date-fns"

import { useAuth } from "@/components/auth-provider"
import { HojaReporte } from "@/components/reportes/hoja-reporte"
import { useRoles } from "@/components/roles-provider"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useJuntaRecibo } from "@/hooks/use-junta-recibo"
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { aRelojHonduras, fechaHora12 } from "@/lib/hora-honduras"
import {
  armarReporteUsuarios, cargarUsuariosReporte, CIFRAS_USUARIOS, COLUMNAS_USUARIOS, configInicialUsuarios,
  ORDENES_USUARIOS, type ConfigUsuarios, type OrdenUsuarios, type UsuarioReporte,
} from "@/lib/reportes/usuarios"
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
          return <div key={opcion.id} className="flex items-center gap-2">
            <Checkbox id={id} checked={marcada} disabled={opcion.obligatoria} onCheckedChange={(valor) => onCambio(valor === true ? [...activas, opcion.id] : activas.filter((x) => x !== opcion.id))} />
            <Label htmlFor={id} className="text-sm font-normal">{opcion.titulo}</Label>
          </div>
        })}
      </div>
    </fieldset>
  )
}

function Campo({ id, etiqueta, children }: { id: string; etiqueta: string; children: React.ReactNode }) {
  return <div className="flex flex-col gap-1.5">
    <Label htmlFor={id} className="text-xs text-muted-foreground">{etiqueta}</Label>
    {children}
  </div>
}

type Carga = {
  clave: string
  estado: "cargando" | "listo" | "error"
  filas: UsuarioReporte[]
  cargadas: number
  truncado: boolean
  error: string | null
}

export function ReporteUsuarios({ open, onOpenChange, inicial }: {
  open: boolean
  onOpenChange: (abierto: boolean) => void
  inicial: Partial<ConfigUsuarios>
}) {
  const auth = useAuth()
  const rolesContext = useRoles()
  const junta = useJuntaRecibo()
  const version = useVersionSistema(open)
  const [cfg, setCfg] = React.useState<ConfigUsuarios>(() => configInicialUsuarios(inicial))
  const [texto, setTexto] = React.useState(inicial.busqueda ?? "")
  const [intento, setIntento] = React.useState(0)
  const [carga, setCarga] = React.useState<Carga | null>(null)
  const [imprimiendo, setImprimiendo] = React.useState(false)
  const [panel, setPanel] = React.useState<"opciones" | "vista">("vista")
  const [emitido, setEmitido] = React.useState(() => fechaHora12(new Date()))
  const juntaInicial = React.useRef(auth.juntaId)
  const autorizado = auth.can("usuarios.ver") && Boolean(auth.juntaId)
  const cambiar = (parcial: Partial<ConfigUsuarios>) => setCfg((actual) => ({ ...actual, ...parcial }))
  const clave = `${auth.identityKey}:${auth.juntaId}:${intento}`
  const datos = carga?.clave === clave ? carga : { clave, estado: "cargando" as const, filas: [], cargadas: 0, truncado: false, error: null }
  const roles = React.useMemo(
    () => new Map<number, string>(rolesContext.roles.filter((rol) => rol.juntaId === auth.juntaId).map((rol) => [rol.id, rol.name] as const)),
    [rolesContext.roles, auth.juntaId],
  )
  const nombreRol = React.useCallback((id: number) => roles.get(id) ?? `Rol #${id}`, [roles])
  const reporte = React.useMemo(
    () => datos.estado === "listo" ? armarReporteUsuarios({ ...cfg, busqueda: texto }, datos.filas, nombreRol, datos.truncado) : null,
    [datos.estado, datos.filas, datos.truncado, cfg, texto, nombreRol],
  )
  React.useEffect(() => {
    if (!open || !autorizado || !auth.juntaId) return
    const control = new AbortController()
    void cargarUsuariosReporte(auth.juntaId, control.signal, (cargadas) => {
      if (!control.signal.aborted) setCarga((actual) => actual?.clave === clave
        ? { ...actual, cargadas }
        : { clave, estado: "cargando", filas: [], cargadas, truncado: false, error: null })
    }).then(({ filas, truncado }) => {
      if (!control.signal.aborted) setCarga({ clave, estado: "listo", filas, cargadas: filas.length, truncado, error: null })
    }).catch((error: unknown) => {
      if (control.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return
      setCarga({ clave, estado: "error", filas: [], cargadas: 0, truncado: false, error: error instanceof Error ? error.message : "No se pudieron cargar los datos del reporte" })
    })
    return () => control.abort()
  }, [open, autorizado, auth.juntaId, clave])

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

  const listo = reporte !== null
  const imprimir = () => { setEmitido(fechaHora12(new Date())); setImprimiendo(true) }
  const descargar = () => {
    if (reporte) descargarTexto(`usuarios-${format(aRelojHonduras(new Date()), "yyyy-MM-dd")}.csv`, aCsv(reporte))
  }
  const reiniciar = () => setIntento((actual) => actual + 1)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid max-h-[92dvh] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-full max-sm:rounded-none sm:max-w-6xl">
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle className="text-base">Reporte de miembros</DialogTitle>
          <DialogDescription>Elige qué incluir; la hoja es la que se imprime o se descarga.</DialogDescription>
          <ToggleGroup type="single" variant="outline" size="sm" value={panel} aria-label="Qué ver en pantalla" className="mt-1 w-full lg:hidden"
            onValueChange={(valor) => { if (valor) setPanel(valor as "opciones" | "vista") }}>
            <ToggleGroupItem value="vista" className="flex-1">Vista previa</ToggleGroupItem>
            <ToggleGroupItem value="opciones" className="flex-1">Opciones</ToggleGroupItem>
          </ToggleGroup>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto lg:grid-cols-[21rem_minmax(0,1fr)] lg:overflow-hidden">
          <div className={`flex min-w-0 flex-col gap-5 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0 ${panel === "vista" ? "max-lg:hidden" : ""}`}>
            <Campo id="reporte-usuarios-buscar" etiqueta="Buscar">
              <InputGroup>
                <InputGroupAddon><SearchIcon /></InputGroupAddon>
                <InputGroupInput id="reporte-usuarios-buscar" placeholder="Nombre, usuario o correo…" value={texto} onChange={(evento) => setTexto(evento.target.value)} />
              </InputGroup>
            </Campo>

            <div className="grid gap-3 sm:grid-cols-2">
              <Campo id="reporte-usuarios-estado" etiqueta="Estado">
                <Select value={cfg.estado} onValueChange={(valor) => cambiar({ estado: valor as ConfigUsuarios["estado"] })}>
                  <SelectTrigger id="reporte-usuarios-estado" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="activos">Activos</SelectItem>
                    <SelectItem value="inactivos">Inactivos</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
              <Campo id="reporte-usuarios-rol" etiqueta="Rol">
                <Select value={cfg.rolId} onValueChange={(valor) => cambiar({ rolId: valor })}>
                  <SelectTrigger id="reporte-usuarios-rol" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos los roles</SelectItem>
                    {[...roles].map(([id, nombre]) => <SelectItem key={id} value={String(id)}>{nombre}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Campo>
            </div>

            <Casillas leyenda="Campos a mostrar" prefijo="campo-usuario" opciones={COLUMNAS_USUARIOS} activas={cfg.columnas} onCambio={(columnas) => cambiar({ columnas })} />
            <Casillas leyenda="Cifras del resumen" prefijo="cifra-usuario" opciones={CIFRAS_USUARIOS} activas={cfg.cifras} onCambio={(cifras) => cambiar({ cifras })} />

            <fieldset className="space-y-2">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Datos personales</legend>
              <p className="text-xs text-muted-foreground">El DNI siempre aparece enmascarado. El correo está oculto por defecto; no se incluyen teléfonos en este listado.</p>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Formato</legend>
              <Campo id="reporte-usuarios-orden" etiqueta="Ordenar por">
                <Select value={cfg.orden} onValueChange={(valor) => cambiar({ orden: valor as OrdenUsuarios })}>
                  <SelectTrigger id="reporte-usuarios-orden" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(ORDENES_USUARIOS).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}</SelectContent>
                </Select>
              </Campo>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-usuarios-junta" className="text-sm font-normal">Encabezado con los datos de la junta</Label>
                <Switch id="reporte-usuarios-junta" checked={cfg.encabezadoJunta} onCheckedChange={(encabezadoJunta) => cambiar({ encabezadoJunta })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-usuarios-filtros" className="text-sm font-normal">Mostrar filtros en la hoja</Label>
                <Switch id="reporte-usuarios-filtros" checked={cfg.mostrarFiltros} onCheckedChange={(mostrarFiltros) => cambiar({ mostrarFiltros })} />
              </div>
              <p className="text-xs text-muted-foreground">La búsqueda, el estado y el rol filtran automáticamente el reporte. Esta opción solo muestra u oculta ese resumen en la hoja.</p>
              <Campo id="reporte-usuarios-orientacion" etiqueta="Papel (carta)">
                <ToggleGroup id="reporte-usuarios-orientacion" type="single" variant="outline" size="sm" value={cfg.orientacion} aria-label="Orientación del papel" className="w-full"
                  onValueChange={(valor) => { if (valor) cambiar({ orientacion: valor as ConfigUsuarios["orientacion"] }) }}>
                  <ToggleGroupItem value="vertical" className="flex-1">Vertical</ToggleGroupItem>
                  <ToggleGroupItem value="horizontal" className="flex-1">Horizontal</ToggleGroupItem>
                </ToggleGroup>
              </Campo>
            </fieldset>
          </div>

          <div className={`min-h-64 min-w-0 bg-muted p-2 sm:p-4 lg:overflow-auto ${panel === "opciones" ? "max-lg:hidden" : ""}`} aria-busy={datos.estado === "cargando"}>
            {datos.estado === "cargando" && <div role="status" className="mx-auto flex max-w-md flex-col gap-3 py-16 text-center text-sm text-muted-foreground">
              <p>Cargando {datos.cargadas ? `${datos.cargadas} usuarios` : "los usuarios"}…</p>
              <Progress aria-label="Avance de la carga" />
            </div>}
            {datos.estado === "error" && <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center text-sm">
              <p>{datos.error}</p>
              <Button variant="outline" onClick={reiniciar}>Reintentar</Button>
            </div>}
            {reporte && <div
              className="mx-auto w-full"
              style={{
                width: cfg.orientacion === "horizontal" ? "100%" : "80%",
                maxWidth: cfg.orientacion === "horizontal" ? "11in" : "8.5in",
              }}
            >
              <HojaReporte reporte={reporte} junta={cfg.encabezadoJunta ? junta : null} emitido={emitido} version={version} maxFilas={30} />
            </div>}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p role="status" className="text-xs text-muted-foreground">
            {reporte ? `${totalDeFilas(reporte)} usuarios en el reporte${datos.truncado ? ` (límite de ${datos.filas.length} filas)` : ""}` : datos.estado === "cargando" ? "Cargando…" : " "}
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
          <HojaReporte reporte={reporte} junta={cfg.encabezadoJunta ? junta : null} emitido={emitido} version={version} />
        </div>,
        document.body,
      )}
    </Dialog>
  )
}
