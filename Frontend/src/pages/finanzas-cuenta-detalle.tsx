import { CampoFecha } from "@/components/campo-fecha"
import * as React from "react"
import { Link, useParams, useSearchParams } from "react-router"
import { ArrowLeftIcon, BookOpenIcon, EyeIcon, PlusIcon, RotateCcwIcon, SearchIcon, SearchXIcon, WalletIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { FranjaResumen, PiePaginacion } from "@/components/cobros/bloques"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable } from "@/lib/fila-clicable"
import { GastoDrawer } from "@/components/finanzas/gasto-drawer"
import { MovimientoDrawer } from "@/components/finanzas/movimiento-drawer"
import { TextoConPopover } from "@/components/texto-con-popover"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useDebounced } from "@/hooks/use-debounced"
import { useCategorias, useCuentas } from "@/hooks/use-finanzas"
import { useModuloJunta } from "@/hooks/use-modulo"
import { movimientosRespuestaSchema } from "@/lib/modulos/contratos"
import { ETIQUETA_TIPO_CUENTA } from "@/lib/modulos/etiquetas"
import { fechaCorta, lempiras } from "@/lib/modulos/formato"

const enmascarar = (numero: string | null) => (numero ? `•••• ${numero.slice(-4)}` : null)

/** Detalle de una cuenta: su libro de movimientos. La cuenta sale de la ruta, así que no hay selector de cuentas. */
export default function FinanzasCuentaDetallePage() {
  const auth = useAuth()
  const { cuentaId: cuentaParam = "" } = useParams()
  const [parametros] = useSearchParams()
  const cuentaId = /^\d+$/.test(cuentaParam) ? cuentaParam : "0"
  const [busqueda, setBusqueda] = React.useState("")
  const [tipo, setTipo] = React.useState("todos")
  const [categoriaId, setCategoriaId] = React.useState("todas")
  const [estado, setEstado] = React.useState("todos")
  const [desde, setDesde] = React.useState("")
  const [hasta, setHasta] = React.useState("")
  const [porPagina, setPorPagina] = React.useState(8)
  const [pagina, setPagina] = React.useState(0)
  const [seleccion, setSeleccion] = React.useState<{ id: number; clave: number } | null>(null)
  const [abierto, setAbierto] = React.useState(false)
  const [gasto, setGasto] = React.useState<{ clave: number; abierto: boolean }>({ clave: 0, abierto: false })
  const texto = useDebounced(busqueda.trim(), 300)
  const cuentas = useCuentas()
  const categorias = useCategorias()
  const cuenta = cuentas.data?.find((c) => String(c.cuentaId) === cuentaId)
  const cuentaNoEncontrada = cuentas.origen === "api" && !cuenta

  const movimientos = useModuloJunta({
    permiso: "finanzas.ver",
    sub: "/movimientos",
    consulta: {
      q: texto || undefined, tipo: tipo === "todos" ? undefined : tipo, cuentaId,
      categoriaId: categoriaId === "todas" ? undefined : categoriaId, estado: estado === "todos" ? undefined : estado,
      desde: desde || undefined, hasta: hasta || undefined, limit: porPagina, offset: pagina * porPagina,
    },
    schema: movimientosRespuestaSchema,
  })
  const datos = movimientos.data
  const fechasInvertidas = desde !== "" && hasta !== "" && desde > hasta
  const filtrosActivos = busqueda !== "" || tipo !== "todos" || categoriaId !== "todas" || estado !== "todos" || desde !== "" || hasta !== ""
  const alElegir = (poner: (valor: string) => void) => (valor: string) => { poner(valor); setPagina(0) }
  const limpiar = () => { setBusqueda(""); setTipo("todos"); setCategoriaId("todas"); setEstado("todos"); setDesde(""); setHasta(""); setPagina(0) }
  const abrir = (id: number) => { setSeleccion((s) => ({ id, clave: (s?.clave ?? 0) + 1 })); setAbierto(true) }
  const nombre = cuenta ? (cuenta.alias ?? ETIQUETA_TIPO_CUENTA[cuenta.tipo]) : "Movimientos de la cuenta"
  const activa = cuenta?.estado === "activo"
  const volver = (
    <Button asChild variant="ghost" size="sm" className="-ml-2.5 w-fit"><Link to={{ pathname: "/finanzas/cuentas", search: parametros.get("junta") ? `?junta=${parametros.get("junta")}` : "" }}><ArrowLeftIcon /> Volver a cuentas</Link></Button>
  )

  if (cuentaNoEncontrada) {
    return (
      <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
        {volver}
        <EstadoVacio icono={WalletIcon} titulo="No encontramos esta cuenta." descripcion="Puede que no exista en esta junta. Vuelve a la lista de cuentas y elige otra." accion={<Button asChild variant="outline"><Link to="/finanzas/cuentas">Ir a cuentas</Link></Button>} />
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div className="space-y-1">
          {volver}
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{nombre}</h1>
            {cuenta && <Badge variant={activa ? "default" : "secondary"}>{activa ? "Activa" : "Inactiva"}</Badge>}
            {cuenta && <Badge variant="outline">{ETIQUETA_TIPO_CUENTA[cuenta.tipo]}</Badge>}
          </div>
          <p className="max-w-3xl text-sm text-muted-foreground">
            {cuenta ? `${cuenta.banco ?? "Efectivo en la junta"}${enmascarar(cuenta.numeroCuenta) ? ` · Cuenta ${enmascarar(cuenta.numeroCuenta)}` : ""}. ` : ""}
            Entradas y salidas de esta cuenta. Los ingresos nacen de los pagos; los gastos se registran aquí.
          </p>
        </div>
        {auth.can("finanzas.editar") && activa && <Button onClick={() => setGasto((g) => ({ clave: g.clave + 1, abierto: true }))}><PlusIcon /> Registrar gasto</Button>}
      </div>

      <EstadoModulo origen={movimientos.origen} error={movimientos.error} nombre="los movimientos de la cuenta" onReintentar={movimientos.reload}>
        {datos && (
          <>
            <FranjaResumen
              etiqueta="Resumen de los movimientos de la cuenta"
              cifras={[
                ...(cuenta ? [{ titulo: "Saldo en libros", valor: lempiras(cuenta.saldoCalculado), detalle: "A la fecha de hoy" }] : []),
                { titulo: "Ingresos", valor: lempiras(datos.resumen.ingresos), detalle: "Del filtro" },
                { titulo: "Egresos", valor: lempiras(datos.resumen.egresos), detalle: "Del filtro" },
                { titulo: "Flujo neto", valor: lempiras(datos.resumen.neto), alerta: datos.resumen.neto.startsWith("-"), detalle: "Ingresos menos egresos" },
                { titulo: "Movimientos", valor: String(datos.total), detalle: "Incluye anulados si no filtras" },
              ]}
            />

            {/* Banda de filtrado con rayado, igual que en Administración. */}
            <BandaFiltros etiqueta="Filtros de los movimientos de la cuenta">
              <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
                <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
                <InputGroupInput aria-label="Buscar movimiento" maxLength={100} placeholder="Buscar por descripción, comprobante o categoría…" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(0) }} />
              </InputGroup>
              <label htmlFor="tipo-mov" className="text-xs text-muted-foreground">Tipo</label>
              <Select value={tipo} onValueChange={alElegir(setTipo)}>
                <SelectTrigger id="tipo-mov" className="w-36 bg-background"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="todos">Todos</SelectItem><SelectItem value="ingreso">Ingresos</SelectItem><SelectItem value="egreso">Egresos</SelectItem></SelectContent>
              </Select>
              <label htmlFor="categoria-mov" className="text-xs text-muted-foreground">Categoría</label>
              <Select value={categoriaId} onValueChange={alElegir(setCategoriaId)}>
                <SelectTrigger id="categoria-mov" className="w-44 bg-background"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas las categorías</SelectItem>
                  {categorias.data?.map((c) => <SelectItem key={c.categoriaId} value={String(c.categoriaId)}>{c.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
              <label htmlFor="estado-mov" className="text-xs text-muted-foreground">Estado</label>
              <Select value={estado} onValueChange={alElegir(setEstado)}>
                <SelectTrigger id="estado-mov" className="w-36 bg-background"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="todos">Todos</SelectItem><SelectItem value="registrado">Registrados</SelectItem><SelectItem value="anulado">Anulados</SelectItem></SelectContent>
              </Select>
              <label htmlFor="desde-mov" className="text-xs text-muted-foreground">Desde</label>
              <CampoFecha id="desde-mov" className="w-44 bg-background" value={desde} onChange={(fecha) => { setDesde(fecha); setPagina(0) }} />
              <label htmlFor="hasta-mov" className="text-xs text-muted-foreground">Hasta</label>
              <CampoFecha id="hasta-mov" className="w-44 bg-background" value={hasta} onChange={(fecha) => { setHasta(fecha); setPagina(0) }} aria-invalid={fechasInvertidas} />
              <Button variant="outline" className="bg-background" onClick={limpiar} disabled={!filtrosActivos}><RotateCcwIcon /> Limpiar</Button>
              {fechasInvertidas && <p role="alert" className="w-full text-sm text-destructive">La fecha «desde» no puede ser posterior a «hasta».</p>}
            </BandaFiltros>

            <section aria-label="Movimientos de la cuenta" aria-busy={movimientos.actualizando}>
              <div className="flex items-center gap-2 pb-2 text-sm font-medium">
                Movimientos <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{datos.total}</span>
              </div>
              <Separator />
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead><TableHead className="hidden @2xl/main:table-cell">Categoría</TableHead><TableHead>Descripción</TableHead>
                    <TableHead className="hidden @4xl/main:table-cell">Comprobante</TableHead><TableHead className="text-right">Monto</TableHead><TableHead className="hidden @4xl/main:table-cell">Estado</TableHead>
                    <TableHead className="text-right"><span className="sr-only @xl/main:not-sr-only">Acciones</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {/* El vacío va dentro de la tabla: la pantalla siempre muestra la tabla, también sin movimientos. */}
                  {datos.items.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={7} className="p-0 whitespace-normal">
                        {filtrosActivos
                          ? <EstadoVacio icono={SearchXIcon} titulo="Ningún movimiento coincide con los filtros." descripcion="Prueba con otra búsqueda o quita los filtros." accion={<Button variant="outline" onClick={limpiar}>Limpiar filtros</Button>} />
                          : <EstadoVacio icono={BookOpenIcon} titulo="Todavía no hay movimientos en esta cuenta." descripcion="Los pagos registrados en Caja y los gastos aparecerán aquí." />}
                      </TableCell>
                    </TableRow>
                  )}
                  {datos.items.map((m) => (
                    <TableRow key={m.movimientoId} {...filaClicable(() => abrir(m.movimientoId))} className={`${filaClicable(() => undefined).className} ${m.estado === "anulado" ? "text-muted-foreground line-through" : ""}`}>
                      <TableCell className="tabular-nums">{fechaCorta(m.fecha)}</TableCell>
                      <TableCell className="hidden @2xl/main:table-cell"><Badge variant={m.tipoMovimiento === "ingreso" ? "default" : "secondary"}><TextoConPopover texto={m.categoria} className="max-w-36" /></Badge></TableCell>
                      <TableCell className="w-full max-w-0"><TextoConPopover texto={m.descripcion} /></TableCell>
                      <TableCell className="hidden font-mono text-sm @4xl/main:table-cell">{m.comprobanteRef ? <TextoConPopover texto={m.comprobanteRef} className="max-w-32" /> : "—"}</TableCell>
                      <TableCell className={`text-right tabular-nums ${m.tipoMovimiento === "ingreso" ? "text-success" : ""}`}>
                        {m.tipoMovimiento === "ingreso" ? "+" : "−"} {lempiras(m.monto)}
                      </TableCell>
                      <TableCell className="hidden @4xl/main:table-cell">{m.estado === "anulado" ? <Badge variant="destructive">Anulado</Badge> : <Badge variant="outline">Registrado</Badge>}</TableCell>
                      <TableCell className="text-right">
                        <AccionesFila nombre={`el movimiento ${m.movimientoId}`} acciones={[{ etiqueta: "Ver movimiento", icono: EyeIcon, onSelect: () => abrir(m.movimientoId) }]} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <PiePaginacion total={datos.total} pagina={pagina} porPagina={porPagina} nombre="movimientos" onPagina={setPagina} onPorPagina={setPorPagina} />
            </section>
          </>
        )}
      </EstadoModulo>

      {seleccion && <MovimientoDrawer key={seleccion.clave} movimientoId={seleccion.id} open={abierto} onOpenChange={setAbierto} />}
      <GastoDrawer key={gasto.clave} open={gasto.abierto} onOpenChange={(o) => setGasto((g) => ({ ...g, abierto: o }))} cuentaIdFija={Number(cuentaId)} />
    </div>
  )
}
