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
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { fechaHora12 } from "@/lib/hora-honduras"
import { hoyLocal } from "@/lib/operaciones-api"
import type { ApiRole } from "@/lib/api"
import {
  armarReporteRoles, CIFRAS_ROLES, COLUMNAS_ROLES, configInicialRoles,
  ORDENES_ROLES, SIN_PERMISOS_ROLES, type ConfigRoles, type OrdenRoles,
} from "@/lib/reportes/roles"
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

export function ReporteRoles({ open, onOpenChange, inicial, juntaId, juntaNombre, roles, cargando, error, onReintentar }: {
  open: boolean
  onOpenChange: (abierto: boolean) => void
  inicial: Partial<ConfigRoles>
  juntaId: number
  juntaNombre: string
  roles: ApiRole[]
  cargando: boolean
  error: string | null
  onReintentar: () => void
}) {
  const auth = useAuth()
  const version = useVersionSistema(open)
  const [cfg, setCfg] = React.useState<ConfigRoles>(() => configInicialRoles(inicial))
  const [texto, setTexto] = React.useState(inicial.busqueda ?? "")
  const [imprimiendo, setImprimiendo] = React.useState(false)
  const [panel, setPanel] = React.useState<"opciones" | "vista">("vista")
  const [emitido, setEmitido] = React.useState(() => fechaHora12(new Date()))
  const juntaInicial = React.useRef(juntaId)
  const autorizado = Boolean(auth.session?.user.superadmin && auth.can("roles.ver") && juntaId)
  const reporte = React.useMemo(
    () => !cargando && !error ? armarReporteRoles({ ...cfg, busqueda: texto }, roles, juntaNombre) : null,
    [cargando, error, cfg, texto, roles, juntaNombre],
  )
  const listo = reporte !== null
  const hoy = hoyLocal()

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

  const cambiar = (parcial: Partial<ConfigRoles>) => setCfg((actual) => ({ ...actual, ...parcial }))
  const imprimir = () => { if (!listo) return; setEmitido(fechaHora12(new Date())); setImprimiendo(true) }
  const descargar = () => {
    if (reporte) descargarTexto(`roles-y-permisos-${hoy}.csv`, aCsv(reporte))
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid max-h-[92dvh] w-[calc(100%-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-full max-sm:max-w-full max-sm:rounded-none sm:max-w-6xl">
        <DialogHeader className="border-b px-4 py-3 pr-12">
          <DialogTitle className="text-base">Reporte de roles y permisos</DialogTitle>
          <DialogDescription>El reporte muestra los roles de la junta seleccionada y las capacidades asignadas.</DialogDescription>
          <ToggleGroup type="single" variant="outline" size="sm" value={panel} aria-label="Qué ver en pantalla" className="mt-1 w-full lg:hidden"
            onValueChange={(valor) => { if (valor) setPanel(valor as "opciones" | "vista") }}>
            <ToggleGroupItem value="vista" className="flex-1">Vista previa</ToggleGroupItem>
            <ToggleGroupItem value="opciones" className="flex-1">Opciones</ToggleGroupItem>
          </ToggleGroup>
        </DialogHeader>

        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-y-auto lg:grid-cols-[21rem_minmax(0,1fr)] lg:overflow-hidden">
          <div className={`flex min-w-0 flex-col gap-5 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0 ${panel === "vista" ? "max-lg:hidden" : ""}`}>
            <Campo id="reporte-roles-buscar" etiqueta="Buscar">
              <InputGroup>
                <InputGroupAddon><SearchIcon /></InputGroupAddon>
                <InputGroupInput id="reporte-roles-buscar" maxLength={200} placeholder="Nombre o descripción del rol…" value={texto} onChange={(evento) => setTexto(evento.target.value)} />
              </InputGroup>
            </Campo>

            <div className="grid gap-3 sm:grid-cols-2">
              <Campo id="reporte-roles-estado" etiqueta="Estado">
                <Select value={cfg.estado} onValueChange={(valor) => cambiar({ estado: valor as ConfigRoles["estado"] })}>
                  <SelectTrigger id="reporte-roles-estado" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    <SelectItem value="activos">Activos</SelectItem>
                    <SelectItem value="inactivos">Inactivos</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
              <Campo id="reporte-roles-capacidad" etiqueta="Capacidades">
                <Select value={cfg.capacidad} onValueChange={(valor) => cambiar({ capacidad: valor as ConfigRoles["capacidad"] })}>
                  <SelectTrigger id="reporte-roles-capacidad" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas</SelectItem>
                    <SelectItem value="con">Con administración</SelectItem>
                    <SelectItem value="sin">{SIN_PERMISOS_ROLES}</SelectItem>
                  </SelectContent>
                </Select>
              </Campo>
            </div>

            <Casillas leyenda="Campos a mostrar" prefijo="campo-rol" opciones={COLUMNAS_ROLES} activas={cfg.columnas} onCambio={(columnas) => cambiar({ columnas })} />
            <Casillas leyenda="Cifras del resumen" prefijo="cifra-rol" opciones={CIFRAS_ROLES} activas={cfg.cifras} onCambio={(cifras) => cambiar({ cifras })} />

            <fieldset className="space-y-3">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Formato</legend>
              <Campo id="reporte-roles-orden" etiqueta="Ordenar por">
                <Select value={cfg.orden} onValueChange={(valor) => cambiar({ orden: valor as OrdenRoles })}>
                  <SelectTrigger id="reporte-roles-orden" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{Object.entries(ORDENES_ROLES).map(([valor, nombre]) => <SelectItem key={valor} value={valor}>{nombre}</SelectItem>)}</SelectContent>
                </Select>
              </Campo>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-roles-junta" className="text-sm font-normal">Encabezado con la junta seleccionada</Label>
                <Switch id="reporte-roles-junta" checked={cfg.encabezadoJunta} onCheckedChange={(encabezadoJunta) => cambiar({ encabezadoJunta })} />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="reporte-roles-filtros" className="text-sm font-normal">Mostrar filtros en la hoja</Label>
                <Switch id="reporte-roles-filtros" checked={cfg.mostrarFiltros} onCheckedChange={(mostrarFiltros) => cambiar({ mostrarFiltros })} />
              </div>
              <p className="text-xs text-muted-foreground">No se incluye el código técnico del rol. Los permisos completos son opcionales.</p>
              <Campo id="reporte-roles-orientacion" etiqueta="Papel (carta)">
                <ToggleGroup id="reporte-roles-orientacion" type="single" variant="outline" size="sm" value={cfg.orientacion} aria-label="Orientación del papel" className="w-full"
                  onValueChange={(valor) => { if (valor) cambiar({ orientacion: valor as ConfigRoles["orientacion"] }) }}>
                  <ToggleGroupItem value="vertical" className="flex-1">Vertical</ToggleGroupItem>
                  <ToggleGroupItem value="horizontal" className="flex-1">Horizontal</ToggleGroupItem>
                </ToggleGroup>
              </Campo>
            </fieldset>
          </div>

          <div className={`min-h-64 min-w-0 bg-muted p-2 sm:p-4 lg:overflow-auto ${panel === "opciones" ? "max-lg:hidden" : ""}`} aria-busy={cargando}>
            {cargando && (
              <div role="status" className="mx-auto flex max-w-md flex-col gap-3 py-16 text-center text-sm text-muted-foreground">
                <p>Cargando los roles…</p>
                <Progress value={undefined} aria-label="Avance de la carga" />
              </div>
            )}
            {error && (
              <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center text-sm">
                <p>{error}</p>
                <Button variant="outline" onClick={onReintentar}>Reintentar</Button>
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
                  junta={cfg.encabezadoJunta ? { nombre: juntaNombre } : null}
                  emitido={emitido}
                  version={version}
                  maxFilas={30}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t bg-muted/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p role="status" className="text-xs text-muted-foreground">
            {reporte ? `${totalDeFilas(reporte)} roles en el reporte` : cargando ? "Cargando…" : " "}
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
          <HojaReporte reporte={reporte} junta={cfg.encabezadoJunta ? { nombre: juntaNombre } : null} emitido={emitido} version={version} />
        </div>,
        document.body,
      )}
    </Dialog>
  )
}
