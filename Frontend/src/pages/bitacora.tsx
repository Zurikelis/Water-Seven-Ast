import * as React from "react"
import { fechaHora12 } from "@/lib/hora-honduras"
import { CalendarIcon, DownloadIcon, EyeIcon, FileTextIcon, Loader2Icon, ScrollTextIcon, SearchIcon, XIcon } from "lucide-react"
import { es } from "date-fns/locale"
import type { DateRange } from "react-day-picker"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { ComboboxFiltro } from "@/components/tabla/combobox-filtro"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useAuth } from "@/components/auth-provider"
import { useApiResource } from "@/hooks/use-api-resource"
import { Input } from "@/components/ui/input"
import { ReporteBitacora } from "@/components/reportes/reporte-bitacora"
import type { ApiEvento } from "@/lib/operaciones-api"
import {
  ACCIONES_POR_CATEGORIA,
  CATEGORIAS,
  MODULOS,
  PERIODOS,
  describir,
  etiquetaAccion,
  etiquetaCampo,
  leerCambios,
  leerCampos,
  rangoPeriodo,
  rolCorto,
  valorLegible,
  type Cambio,
  type CategoriaAccion,
  type Periodo,
} from "@/lib/bitacora-presentacion"
import { TituloModulo } from "@/components/ayuda-tutorial"

type Filtros = {
  /** Fechas del filtro; `periodo` dice si salieron de un atajo (hoy, semana, mes) o de elegirlas a mano. */
  rango: DateRange | undefined
  periodo: Periodo | "personalizado" | null
  persona: string
  modulo: string
  /** Una sola acción o un grupo: «todas», «cat:<categoría>» (todas las de ese tipo) o «acc:<CÓDIGO>». */
  accion: string
}

const FILTROS_INICIALES: Filtros = {
  rango: undefined,
  periodo: null,
  persona: "",
  modulo: "todos",
  accion: "todas",
}

/** Registros por página. */
const PAGINA = 15

const dos = (n: number) => String(n).padStart(2, "0")
const formatoFecha = (d: Date) => `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`
const formatoFechaHora = (d: Date) => fechaHora12(d)

type Persona = { nombre: string; correo: string; roles: string[] }
type Evento = {
  id: string
  fecha: Date
  accion: string
  etiqueta: string
  categoria: CategoriaAccion
  modulo: string
  persona: Persona | null
  junta: string | null
  tabla: string | null
  registro: string | null
  ip: string
  descripcion: string
  cambios: Cambio[]
  campos: string[]
  detalle: Record<string, unknown>
}

function aEvento(r: ApiEvento): Evento {
  const persona = r.usuario ?? null
  const categoria = r.categoria ?? "edicion"
  return {
    id: r.id,
    fecha: new Date(r.fecha.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00")),
    accion: r.accion,
    etiqueta: etiquetaAccion(r.accion),
    categoria,
    modulo: r.modulo ?? "sin_clasificar",
    persona,
    junta: r.junta?.nombre ?? null,
    tabla: r.tabla,
    registro: r.registroId,
    ip: r.ipOrigen ?? "—",
    descripcion: describir({ accion: r.accion, categoria, tabla: r.tabla, registro: r.registroId, detalle: r.detalle, persona: persona?.nombre ?? null }),
    cambios: leerCambios(r.detalle),
    campos: leerCampos(r.detalle),
    detalle: r.detalle,
  }
}

function exportarCsv(registros: Evento[]) {
  const filas = [
    ["Fecha y hora", "Persona", "Correo", "Roles", "Junta", "Acción", "Categoría", "Módulo", "Descripción", "Tabla", "Registro", "IP"],
    ...registros.map((r) => [
      formatoFechaHora(r.fecha),
      r.persona?.nombre ?? "Sistema",
      r.persona?.correo ?? "",
      r.persona?.roles.join(" · ") ?? "",
      r.junta ?? "",
      r.etiqueta,
      CATEGORIAS[r.categoria].etiqueta,
      MODULOS[r.modulo] ?? r.modulo,
      r.descripcion,
      r.tabla ?? "",
      r.registro ?? "",
      r.ip,
    ]),
  ]
  const csv = filas
    .map((f) => f.map((c) => `"${(/^[=+@\-\t\r\n]/.test(c) ? "'" + c : c).replaceAll('"', '""')}"`).join(","))
    .join("\n")
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }))
  const a = document.createElement("a")
  a.href = url
  a.download = "bitacora.csv"
  a.click()
  URL.revokeObjectURL(url)
}

/** Insignia de la acción con el color de su categoría. */
function BadgeAccion({ categoria, etiqueta }: { categoria: CategoriaAccion; etiqueta: string }) {
  return (
    <Badge variant="outline" data-categoria={categoria} className={CATEGORIAS[categoria].clase}>
      {etiqueta}
    </Badge>
  )
}

/** Primer rol y cuántos más tiene; al pasar el cursor o enfocar se ven todos. */
function InsigniaRoles({ roles }: { roles: string[] }) {
  if (roles.length <= 1) return <Badge variant="outline">{rolCorto(roles)}</Badge>
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" tabIndex={0} aria-label={`Roles: ${roles.join(", ")}`}>
          {rolCorto(roles)}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <ul className="flex flex-col gap-0.5">{roles.map((rol) => <li key={rol}>{rol}</li>)}</ul>
      </TooltipContent>
    </Tooltip>
  )
}

export default function BitacoraPage() {
  const auth = useAuth()
  return <BitacoraContenido key={`${auth.identityKey}:${auth.juntaId}`} />
}

function BitacoraContenido() {
  const auth = useAuth()
  const [offset, setOffset] = React.useState(0)
  // Los filtros se aplican al elegirlos y se combinan siempre; la búsqueda espera un instante a que se termine de escribir.
  const [filtros, setFiltros] = React.useState<Filtros>(FILTROS_INICIALES)
  const [personaTexto, setPersonaTexto] = React.useState("")
  const [fechasAbiertas, setFechasAbiertas] = React.useState(false)
  const [seleccionadoId, setSeleccionadoId] = React.useState<string | null>(null)
  const [drawerAbierto, setDrawerAbierto] = React.useState(false)
  const [reporteAbierto, setReporteAbierto] = React.useState(false)

  const query = new URLSearchParams({ limit: String(PAGINA), offset: String(offset) })
  if (filtros.persona) query.set("persona", filtros.persona)
  if (filtros.accion.startsWith("cat:")) query.set("categoria", filtros.accion.slice(4))
  if (filtros.accion.startsWith("acc:")) query.set("accion", filtros.accion.slice(4))
  if (filtros.modulo !== "todos") query.set("modulo", filtros.modulo)
  if (filtros.rango?.from) query.set("desde", filtros.rango.from.toISOString())
  const hasta = filtros.rango?.to ?? filtros.rango?.from
  if (hasta) { const fin = new Date(hasta); fin.setHours(23, 59, 59, 999); query.set("hasta", fin.toISOString()) }
  const path = auth.juntaId && auth.can("bitacora.ver") ? `/juntas/${auth.juntaId}/bitacora?${query}` : null
  const resource = useApiResource<ApiEvento[]>(path, auth.identityKey)
  // El total de resultados sale del resumen con los mismos filtros; su dirección no depende de la página, así que no se repite al paginar.
  const filtrosQuery = new URLSearchParams(query)
  filtrosQuery.delete("offset")
  filtrosQuery.set("limit", "1")
  const conteo = useApiResource<{ totalEventos: number }>(path ? `/juntas/${auth.juntaId}/bitacora/resumen?${filtrosQuery}` : null, auth.identityKey)

  const registros: Evento[] = (resource.data ?? []).slice(0, PAGINA).map(aEvento)
  const seleccionado = registros.find((r) => r.id === seleccionadoId) ?? null
  const total = conteo.data?.totalEventos ?? null
  const pagina = Math.floor(offset / PAGINA) + 1
  const paginas = total === null ? null : Math.max(1, Math.ceil(total / PAGINA))
  const hayMas = total !== null ? offset + PAGINA < total : registros.length === PAGINA

  // El texto del botón de fechas dice el atajo elegido («Hoy», «Esta semana»…) o el rango a mano.
  const textoRango = filtros.periodo && filtros.periodo !== "personalizado"
    ? PERIODOS[filtros.periodo]
    : filtros.rango?.from
      ? filtros.rango.to && filtros.rango.to.getTime() !== filtros.rango.from.getTime()
        ? `${formatoFecha(filtros.rango.from)} – ${formatoFecha(filtros.rango.to)}`
        : formatoFecha(filtros.rango.from)
      : "Fechas"
  const hayFiltros = JSON.stringify(filtros) !== JSON.stringify(FILTROS_INICIALES) || personaTexto.trim() !== ""

  // Cada cambio se aplica de inmediato, suma a los demás y vuelve a la primera página.
  const cambiar = (parcial: Partial<Filtros>) => { setFiltros((f) => ({ ...f, ...parcial })); setOffset(0); setDrawerAbierto(false) }
  const elegirPeriodo = (periodo: Periodo) => { cambiar({ periodo, rango: rangoPeriodo(periodo) }); setFechasAbiertas(false) }
  const limpiar = () => { setFiltros(FILTROS_INICIALES); setPersonaTexto(""); setOffset(0); setDrawerAbierto(false) }
  React.useEffect(() => {
    const persona = personaTexto.trim()
    if (persona === filtros.persona) return
    const espera = setTimeout(() => { setFiltros((f) => ({ ...f, persona })); setOffset(0); setDrawerAbierto(false) }, 400)
    return () => clearTimeout(espera)
  }, [personaTexto, filtros.persona])
  const abrirDetalle = (id: string) => { setSeleccionadoId(id); setDrawerAbierto(true) }
  const fechaInput = (fecha: Date | undefined) => fecha
    ? `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`
    : ""

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3 pt-1">
        <div className="space-y-1">
          <TituloModulo modulo="bitacora">Bitácora</TituloModulo>
          <p className="text-sm text-muted-foreground">Eventos registrados en esta junta: quién hizo qué y cuándo.</p>
        </div>
        <Button variant="outline" disabled={!auth.juntaId || !auth.can("bitacora.ver")} onClick={() => setReporteAbierto(true)}>
          <FileTextIcon /> Reportes
        </Button>
      </div>
      {resource.error && (
        <>
          <p role="alert" className="text-destructive">{resource.error}</p>
          <Button variant="outline" onClick={resource.reload}>Reintentar bitácora</Button>
        </>
      )}

      <BandaFiltros etiqueta="Filtrar bitácora">
        <div className="relative w-full sm:min-w-64 sm:flex-1">
          <SearchIcon aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Buscar persona por nombre o correo"
            className="bg-background pl-8"
            maxLength={80}
            value={personaTexto}
            placeholder="Buscar por nombre o correo de la persona"
            onChange={(e) => setPersonaTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") cambiar({ persona: personaTexto.trim() }) }}
          />
        </div>

        <ComboboxFiltro etiqueta="Módulo de bitácora" className="w-44" placeholderBusqueda="Buscar módulo…" valor={filtros.modulo} onChange={(modulo) => cambiar({ modulo })}
          grupos={[{ opciones: [{ valor: "todos", etiqueta: "Todos los módulos" }, ...Object.entries(MODULOS).map(([id, nombre]) => ({ valor: id, etiqueta: nombre }))] }]} />

        {/* Una sola lista de acciones: cada tipo agrupa las suyas y permite elegir todas las del tipo o una en concreto. */}
        <ComboboxFiltro etiqueta="Acción de bitácora" className="w-48" placeholderBusqueda="Buscar acción…" valor={filtros.accion} onChange={(accion) => cambiar({ accion })}
          grupos={[
            { opciones: [{ valor: "todas", etiqueta: "Todas las acciones" }] },
            ...ACCIONES_POR_CATEGORIA.map(({ categoria, acciones }) => ({
              titulo: CATEGORIAS[categoria].etiqueta,
              opciones: [{ valor: `cat:${categoria}`, etiqueta: `${CATEGORIAS[categoria].etiqueta} (todas)` }, ...acciones.map((x) => ({ valor: `acc:${x}`, etiqueta: etiquetaAccion(x) }))],
            })),
          ]} />

        <Popover open={fechasAbiertas} onOpenChange={setFechasAbiertas}>
          <PopoverTrigger asChild>
            <Button variant="outline" aria-label={`Fechas: ${textoRango}`} className="bg-background font-normal">
              <CalendarIcon /> {textoRango}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="end">
            <div role="group" aria-label="Atajos de fechas" className="flex flex-wrap gap-2 border-b p-3">
              {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
                <Button key={p} size="sm" variant={filtros.periodo === p ? "default" : "outline"} aria-pressed={filtros.periodo === p} onClick={() => elegirPeriodo(p)}>{PERIODOS[p]}</Button>
              ))}
              {filtros.rango && (
                <Button size="sm" variant="ghost" onClick={() => { cambiar({ rango: undefined, periodo: null }); setFechasAbiertas(false) }}>Quitar fechas</Button>
              )}
            </div>
            <p className="px-3 pt-3 text-xs text-muted-foreground">Un día o un rango personalizado:</p>
            <Calendar
              mode="range"
              locale={es}
              numberOfMonths={1}
              defaultMonth={filtros.rango?.from}
              selected={filtros.rango}
              onSelect={(rango) => cambiar({ rango, periodo: rango?.from ? "personalizado" : null })}
            />
          </PopoverContent>
        </Popover>

        {/* El espacio solo se ocupa cuando hay algo que quitar. */}
        {hayFiltros && <Button variant="outline" onClick={limpiar}><XIcon /> Limpiar</Button>}
      </BandaFiltros>

      {!resource.loading && !resource.error && registros.length === 0 ? (
        <EstadoVacio icono={ScrollTextIcon} titulo="No hay registros" descripcion="No hay eventos con esos filtros. Prueba con otro rango o quita algún filtro."
          accion={<Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>} />
      ) : (
        <div className="overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b px-4 py-2 text-sm font-medium">
            <span className="flex items-center gap-2">
              Registros <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{total ?? registros.length}</span>
            </span>
            <Button variant="outline" size="sm" onClick={() => exportarCsv(registros)} disabled={registros.length === 0}>
              <DownloadIcon /> Exportar página
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha y hora</TableHead>
                <TableHead>Usuario</TableHead>
                <TableHead>Acción</TableHead>
                <TableHead>Módulo</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead className="w-12"><span className="sr-only">Detalle</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {resource.loading ? (
                // Esqueleto con la forma de las filas reales; el aviso de carga está en el pie de la tabla.
                Array.from({ length: PAGINA }, (_, i) => (
                  <TableRow key={`esqueleto-${i}`} aria-hidden>
                    <TableCell className="align-top"><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col gap-1.5"><Skeleton className="h-4 w-28" /><Skeleton className="h-3 w-36" /><Skeleton className="h-5 w-24 rounded-full" /></div>
                    </TableCell>
                    <TableCell className="align-top"><Skeleton className="h-5 w-28 rounded-full" /></TableCell>
                    <TableCell className="align-top"><Skeleton className="h-4 w-20" /></TableCell>
                    <TableCell className="align-top"><div className="flex flex-col gap-1.5"><Skeleton className="h-4 w-64 max-w-full" /><Skeleton className="h-4 w-40 max-w-full" /></div></TableCell>
                    <TableCell className="align-top"><Skeleton className="size-7 rounded-md" /></TableCell>
                  </TableRow>
                ))
              ) : resource.error ? (
                <TableRow><TableCell colSpan={6}>No se pudo cargar la bitácora.</TableCell></TableRow>
              ) : (
                registros.map((r) => (
                  <TableRow key={r.id} onClick={() => abrirDetalle(r.id)} className="cursor-pointer">
                    <TableCell className="whitespace-nowrap align-top text-sm">{formatoFechaHora(r.fecha)}</TableCell>
                    <TableCell className="align-top">
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="truncate font-medium">{r.persona?.nombre ?? "Sistema"}</span>
                        {r.persona && <span className="truncate text-xs text-muted-foreground">{r.persona.correo}</span>}
                        {r.persona && <span className="flex"><InsigniaRoles roles={r.persona.roles} /></span>}
                      </div>
                    </TableCell>
                    <TableCell className="align-top"><BadgeAccion categoria={r.categoria} etiqueta={r.etiqueta} /></TableCell>
                    <TableCell className="align-top text-sm">
                      {r.junta ? (
                        // La junta no ocupa columna: aparece al pasar el cursor o enfocar el módulo.
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span tabIndex={0} className="cursor-help underline decoration-muted-foreground/40 decoration-dotted underline-offset-4">{MODULOS[r.modulo] ?? r.modulo}</span>
                          </TooltipTrigger>
                          <TooltipContent>Junta: {r.junta}</TooltipContent>
                        </Tooltip>
                      ) : (MODULOS[r.modulo] ?? r.modulo)}
                    </TableCell>
                    <TableCell className="max-w-md whitespace-normal align-top text-sm text-muted-foreground"><span className="line-clamp-2">{r.descripcion}</span></TableCell>
                    <TableCell className="align-top">
                      <Button variant="ghost" size="icon-sm" aria-label="Ver detalle del registro" onClick={(e) => { e.stopPropagation(); abrirDetalle(r.id) }}>
                        <EyeIcon />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span role="status" className="flex items-center gap-2 text-muted-foreground">
          {resource.loading
            ? <><Loader2Icon aria-hidden className="size-4 animate-spin" />Cargando bitácora…</>
            : resource.error ? null
              : total !== null ? `Mostrando ${registros.length} de ${total} resultados` : `Mostrando ${registros.length} resultados`}
        </span>
        <div className="flex items-center gap-3">
          <Button variant="outline" disabled={resource.loading || offset === 0} onClick={() => { setOffset(Math.max(0, offset - PAGINA)); setDrawerAbierto(false) }}>Anterior</Button>
          <span>Página {pagina}{paginas !== null ? ` de ${paginas}` : ""}</span>
          <Button variant="outline" disabled={resource.loading || Boolean(resource.error) || !hayMas} onClick={() => { setOffset(offset + PAGINA); setDrawerAbierto(false) }}>Siguiente</Button>
        </div>
      </div>

      <Drawer open={drawerAbierto} onOpenChange={setDrawerAbierto} direction="right">
        <DrawerContent className="data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:sm:max-w-md">
          <DrawerHeader>
            <DrawerTitle>Detalle del registro</DrawerTitle>
            <DrawerDescription>Qué pasó, quién lo hizo y, si se conoce, qué cambió.</DrawerDescription>
          </DrawerHeader>
          {seleccionado && (
            <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 pb-4 text-sm">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <BadgeAccion categoria={seleccionado.categoria} etiqueta={seleccionado.etiqueta} />
                  <span className="text-muted-foreground">{MODULOS[seleccionado.modulo] ?? seleccionado.modulo}</span>
                </div>
                <p className="text-base">{seleccionado.descripcion}</p>
                <p className="text-xs text-muted-foreground">{formatoFechaHora(seleccionado.fecha)}</p>
              </div>

              <section aria-label="Quién lo hizo" className="flex flex-col gap-1">
                <h3 className="font-medium">Quién lo hizo</h3>
                {seleccionado.persona ? (
                  <>
                    <p>{seleccionado.persona.nombre}</p>
                    <p className="text-muted-foreground">{seleccionado.persona.correo}</p>
                    <p className="text-muted-foreground">{seleccionado.persona.roles.length > 0 ? seleccionado.persona.roles.join(" · ") : "Sin rol activo en esta junta"}</p>
                  </>
                ) : <p className="text-muted-foreground">El sistema (sin una cuenta de persona).</p>}
                {seleccionado.junta && <p className="text-muted-foreground">Junta: {seleccionado.junta}</p>}
              </section>

              <section aria-label="Qué cambió" className="flex flex-col gap-2">
                <h3 className="font-medium">Qué cambió</h3>
                {seleccionado.cambios.length > 0 ? (
                  <ul className="flex flex-col gap-2">
                    {seleccionado.cambios.map((c) => (
                      <li key={c.campo} className="rounded-md border p-3">
                        <p className="font-medium first-letter:uppercase">{etiquetaCampo(c.campo)}</p>
                        <p className="text-muted-foreground">Antes: <span className="text-foreground">{valorLegible(c.campo, c.antes)}</span></p>
                        <p className="text-muted-foreground">Ahora: <span className="text-foreground">{valorLegible(c.campo, c.despues)}</span></p>
                      </li>
                    ))}
                  </ul>
                ) : seleccionado.campos.length > 0 ? (
                  <p>Se modificaron: {seleccionado.campos.map(etiquetaCampo).join(", ")}. Este registro no guardó el valor anterior.</p>
                ) : (
                  <p className="text-muted-foreground">Este registro no guardó el detalle de los cambios.</p>
                )}
              </section>

              <Accordion type="single" collapsible>
                <AccordionItem value="tecnico">
                  <AccordionTrigger>Datos técnicos</AccordionTrigger>
                  <AccordionContent>
                    <dl className="flex flex-col gap-2">
                      {[
                        ["Acción (código)", seleccionado.accion],
                        ["Tabla", seleccionado.tabla ?? "—"],
                        ["Registro", seleccionado.registro ?? "—"],
                        ["IP de origen", seleccionado.ip],
                      ].map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between gap-2">
                          <dt className="text-muted-foreground">{k}</dt>
                          <dd className="text-right font-mono text-xs">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <pre className="mt-3 overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{JSON.stringify(seleccionado.detalle, null, 2)}</pre>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          )}
          <DrawerFooter className="border-t">
            <Button variant="outline" onClick={() => setDrawerAbierto(false)}>Cerrar</Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {reporteAbierto && auth.juntaId && (
        <ReporteBitacora
          open
          onOpenChange={setReporteAbierto}
          juntaId={auth.juntaId}
          inicial={{
            persona: filtros.persona,
            modulo: filtros.modulo,
            accion: filtros.accion,
            desde: fechaInput(filtros.rango?.from),
            hasta: fechaInput(filtros.rango?.to ?? filtros.rango?.from),
          }}
        />
      )}
    </div>
  )
}
