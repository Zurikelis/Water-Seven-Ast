import * as React from "react"
import { EyeIcon, PlugZapIcon, RotateCcwIcon, SearchIcon, SearchXIcon } from "lucide-react"

import { FranjaResumen, PiePaginacion } from "@/components/cobros/bloques"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable } from "@/lib/fila-clicable"
import { TarifaConexionDrawer } from "@/components/tarifas/tarifa-conexion-drawer"
import { TextoConPopover } from "@/components/texto-con-popover"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useDebounced } from "@/hooks/use-debounced"
import { useModuloJunta } from "@/hooks/use-modulo"
import { useNombreDeTarifa } from "@/hooks/use-nombre-tarifa"
import { useOpcionesCatalogo } from "@/hooks/use-opciones-catalogo"
import { conexionesTarifaRespuestaSchema } from "@/lib/modulos/contratos"
import { aCentavos, porcentajeDinero, fechaCorta, lempiras } from "@/lib/modulos/formato"
import { TituloModulo } from "@/components/ayuda-tutorial"

export default function TarifasConexionesPage() {
  const [busqueda, setBusqueda] = React.useState("")
  const [tarifa, setTarifa] = React.useState("todas")
  const [excepcion, setExcepcion] = React.useState("todas")
  const [perfil, setPerfil] = React.useState("todos")
  const [sector, setSector] = React.useState("todos")
  const [porPagina, setPorPagina] = React.useState(8)
  const [pagina, setPagina] = React.useState(0)
  const [seleccion, setSeleccion] = React.useState<{ id: number; clave: number } | null>(null)
  const [abierto, setAbierto] = React.useState(false)
  const texto = useDebounced(busqueda.trim(), 300)

  const conexiones = useModuloJunta({
    permiso: "catalogos.ver",
    sub: "/conexiones-tarifa",
    consulta: {
      q: texto || undefined, tipoTarifaId: tarifa === "todas" ? undefined : tarifa, excepcion: excepcion === "todas" ? undefined : excepcion === "con",
      terceraEdad: perfil === "tercera" ? true : undefined, cisterna: perfil === "cisterna" ? true : undefined,
      sectorId: sector === "todos" ? undefined : sector, limit: porPagina, offset: pagina * porPagina,
    },
    schema: conexionesTarifaRespuestaSchema,
  })
  const opciones = useOpcionesCatalogo()
  const nombreTarifa = useNombreDeTarifa()
  const datos = conexiones.data
  const filtrosActivos = busqueda !== "" || tarifa !== "todas" || excepcion !== "todas" || perfil !== "todos" || sector !== "todos"
  const alElegir = (poner: (valor: string) => void) => (valor: string) => { poner(valor); setPagina(0) }
  const limpiar = () => { setBusqueda(""); setTarifa("todas"); setExcepcion("todas"); setPerfil("todos"); setSector("todos"); setPagina(0) }
  const abrir = (id: number) => { setSeleccion((s) => ({ id, clave: (s?.clave ?? 0) + 1 })); setAbierto(true) }
  const proyeccion = datos ? aCentavos(datos.resumen.proyeccionMensual) : 0n

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="space-y-1 pt-1">
        <TituloModulo modulo="tarifa-conexion">Tarifa por conexión</TituloModulo>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Tarifa que se aplica a cada conexión según la edad del abonado, la cisterna y las excepciones autorizadas. Las tarifas en sí se administran en Catálogos.
        </p>
      </div>

      <EstadoModulo origen={conexiones.origen} error={conexiones.error} nombre="la tarifa por conexión" onReintentar={conexiones.reload}>
        {datos && (
          <>
            <FranjaResumen
              etiqueta="Resumen de tarifas por conexión"
              cifras={[
                { titulo: "Conexiones facturables", valor: String(datos.resumen.conexiones), detalle: "Conexiones activas" },
                { titulo: "Proyección mensual", valor: lempiras(datos.resumen.proyeccionMensual), detalle: "Si todas pagan su mensualidad" },
                { titulo: "Con excepción", valor: String(datos.resumen.conExcepcion), detalle: "Tarifa propia de la conexión" },
                { titulo: "Tercera edad · Cisterna", valor: `${datos.resumen.terceraEdad} · ${datos.resumen.conCisterna}`, detalle: "Conexiones con ese perfil" },
              ]}
            />

            {/* Banda de filtrado con rayado, igual que en Administración. */}
            <BandaFiltros etiqueta="Filtros de tarifa por conexión">
              <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
                <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput aria-label="Buscar conexión" maxLength={100} placeholder="Buscar por código o abonado…" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(0) }} />
              </InputGroup>
              <label htmlFor="tarifa-conexiones" className="text-xs text-muted-foreground">Tarifa</label>
              <Select value={tarifa} onValueChange={alElegir(setTarifa)}>
                <SelectTrigger id="tarifa-conexiones" className="w-44 bg-background"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas las tarifas</SelectItem>
                  {opciones.tipos.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
              <label htmlFor="excepcion-conexiones" className="text-xs text-muted-foreground">Excepción</label>
              <Select value={excepcion} onValueChange={alElegir(setExcepcion)}>
                <SelectTrigger id="excepcion-conexiones" className="w-40 bg-background"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas</SelectItem><SelectItem value="con">Con excepción</SelectItem><SelectItem value="sin">Sin excepción</SelectItem>
                </SelectContent>
              </Select>
              <label htmlFor="perfil-conexiones" className="text-xs text-muted-foreground">Perfil</label>
              <Select value={perfil} onValueChange={alElegir(setPerfil)}>
                <SelectTrigger id="perfil-conexiones" className="w-40 bg-background"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem><SelectItem value="tercera">Tercera edad</SelectItem><SelectItem value="cisterna">Con cisterna</SelectItem>
                </SelectContent>
              </Select>
              <label htmlFor="sector-conexiones" className="text-xs text-muted-foreground">Sector</label>
              <Select value={sector} onValueChange={alElegir(setSector)}>
                <SelectTrigger id="sector-conexiones" className="w-44 bg-background"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos los sectores</SelectItem>
                  {opciones.sectores.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button variant="outline" className="bg-background" onClick={limpiar} disabled={!filtrosActivos}><RotateCcwIcon /> Limpiar</Button>
            </BandaFiltros>

            <div className="grid flex-1 gap-6 @5xl/main:grid-cols-[minmax(0,1fr)_20rem]">
              <div className="flex min-w-0 flex-col gap-4">
                {datos.items.length === 0 ? (
                  filtrosActivos
                    ? <EstadoVacio icono={SearchXIcon} titulo="Ninguna conexión coincide" descripcion="Prueba con otra búsqueda o quita los filtros." accion={<Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>} />
                    : <EstadoVacio icono={PlugZapIcon} titulo="Aún no hay conexiones" descripcion="Todavía no hay conexiones en esta junta. Cuando se registren, aparecerán aquí con su tarifa." />
                ) : (
                  <section aria-label="Conexiones" aria-busy={conexiones.actualizando}>
                    <div className="flex items-center gap-2 pb-2 text-sm font-medium">
                      Conexiones <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{datos.total}</span>
                    </div>
                    <Separator />
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Conexión</TableHead><TableHead>Abonado</TableHead>
                          <TableHead className="hidden @6xl/main:table-cell">Nacimiento</TableHead><TableHead className="hidden @6xl/main:table-cell">Edad</TableHead>
                          <TableHead className="hidden @3xl/main:table-cell">Perfil</TableHead><TableHead>Tarifa</TableHead><TableHead className="text-right">Monto</TableHead>
                          <TableHead className="text-right"><span className="sr-only @xl/main:not-sr-only">Acciones</span></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {datos.items.map((c) => (
                          <TableRow key={c.conexionId} {...filaClicable(() => abrir(c.conexionId))}>
                            <TableCell className="font-mono text-sm">{c.codigo}</TableCell>
                            <TableCell className="w-full max-w-0 font-medium"><TextoConPopover texto={c.abonado} /></TableCell>
                            <TableCell className="hidden tabular-nums @6xl/main:table-cell">{c.fechaNacimiento ? fechaCorta(c.fechaNacimiento) : "—"}</TableCell>
                            <TableCell className="hidden tabular-nums @6xl/main:table-cell">{c.edad ?? "—"}</TableCell>
                            <TableCell className="hidden @3xl/main:table-cell">
                              <div className="flex flex-wrap gap-1">
                                {c.esTerceraEdad && <Badge variant="secondary">Tercera edad</Badge>}
                                {c.tieneCisterna && <Badge variant="secondary">Cisterna</Badge>}
                                {!c.esTerceraEdad && !c.tieneCisterna && <span className="text-muted-foreground">—</span>}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1">
                                {c.tarifa ? <Badge variant="outline"><TextoConPopover texto={nombreTarifa(c.tarifa, c.tipoTarifaId) ?? c.tarifa} className="max-w-32" /></Badge> : <Badge variant="destructive">Sin tarifa</Badge>}
                                {c.tieneExcepcion && <Badge>Excepción</Badge>}
                              </div>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{c.montoVigente ? lempiras(c.montoVigente) : "—"}</TableCell>
                            <TableCell className="text-right">
                              <AccionesFila nombre={`la conexión ${c.codigo}`} acciones={[{ etiqueta: "Ver tarifa", icono: EyeIcon, onSelect: () => abrir(c.conexionId) }]} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <PiePaginacion total={datos.total} pagina={pagina} porPagina={porPagina} nombre="conexiones" onPagina={setPagina} onPorPagina={setPorPagina} />
                  </section>
                )}
              </div>

              <aside aria-label="Resumen tarifario" className="flex h-fit flex-col gap-4 border-t pt-4 @5xl/main:border-t-0 @5xl/main:border-l @5xl/main:pt-0 @5xl/main:pl-6">
                <div>
                  <h2 className="text-sm font-medium">Resumen tarifario</h2>
                  <p className="text-xs text-muted-foreground">Proyección mensual de las conexiones activas.</p>
                </div>
                <Separator />
                <p className="text-3xl font-semibold tabular-nums">{lempiras(datos.resumen.proyeccionMensual)}</p>
                <ul className="flex flex-col gap-3" aria-label="Proyección por tarifa">
                  {datos.resumen.porTarifa.map((t) => {
                    const parte = proyeccion > 0 ? Number(porcentajeDinero(aCentavos(t.montoTotal), proyeccion)) : 0
                    return (
                      <li key={t.tarifa} className="flex flex-col gap-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="min-w-0 font-medium"><TextoConPopover texto={nombreTarifa(t.tarifa) ?? t.tarifa} /></span>
                          <span className="shrink-0 tabular-nums">{lempiras(t.montoTotal)}</span>
                        </div>
                        <Progress value={parte} aria-label={`${nombreTarifa(t.tarifa) ?? t.tarifa}: ${parte}% de la proyección`} />
                        <p className="text-xs text-muted-foreground">{t.conexiones} conexiones{t.montoMensual ? ` · ${lempiras(t.montoMensual)} c/u` : ""}</p>
                      </li>
                    )
                  })}
                </ul>
              </aside>
            </div>
          </>
        )}
      </EstadoModulo>

      {seleccion && <TarifaConexionDrawer key={seleccion.clave} conexionId={seleccion.id} open={abierto} onOpenChange={setAbierto} />}
    </div>
  )
}
