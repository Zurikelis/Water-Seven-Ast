import * as React from "react"
import { CircleCheckIcon, CircleOffIcon, PencilIcon, PlusIcon, PowerIcon, RouteIcon, SearchIcon, SearchXIcon } from "lucide-react"
import { avisarError, avisarExito } from "@/lib/avisar"

import { useAuth } from "@/components/auth-provider"
import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable } from "@/lib/fila-clicable"
import { FranjaResumen } from "@/components/cobros/bloques"
import { DestinoCargosDialog } from "@/components/finanzas/destino-cargos-dialog"
import { CategoriaDrawer } from "@/components/finanzas/saldo-categoria-drawers"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { TextoConPopover } from "@/components/texto-con-popover"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCategorias } from "@/hooks/use-finanzas"
import { useAccionJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import type { Categoria } from "@/lib/modulos/contratos"
import { TituloModulo } from "@/components/ayuda-tutorial"

type Filtro = "todos" | "ingreso" | "egreso"

export default function FinanzasCategoriasPage() {
  const auth = useAuth()
  const esSuperadmin = Boolean(auth.session?.user.superadmin)
  const categorias = useCategorias()
  const ejecutar = useAccionJunta()
  const [filtro, setFiltro] = React.useState<Filtro>("todos")
  const [busqueda, setBusqueda] = React.useState("")
  const [soloActivas, setSoloActivas] = React.useState(false)
  const [drawer, setDrawer] = React.useState<{ categoria: Categoria | null; clave: number } | null>(null)
  const [abierto, setAbierto] = React.useState(false)
  const [destino, setDestino] = React.useState<{ clave: number; abierto: boolean } | null>(null)
  const [ocupada, setOcupada] = React.useState<number | null>(null)

  const lista = React.useMemo(() => categorias.data ?? [], [categorias.data])
  const filtradas = lista
    .filter((c) => filtro === "todos" || c.tipo === filtro)
    .filter((c) => !soloActivas || c.estado === "activo")
    .filter((c) => !busqueda.trim() || c.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()))
  const ingresos = lista.filter((c) => c.tipo === "ingreso")
  const opciones = ingresos.filter((c) => c.estado === "activo")
  const abrirDestino = () => setDestino((d) => ({ clave: (d?.clave ?? 0) + 1, abierto: true }))
  const abrir = (categoria: Categoria | null) => { setDrawer((d) => ({ categoria, clave: (d?.clave ?? 0) + 1 })); setAbierto(true) }

  async function alternar(c: Categoria) {
    if (ocupada !== null) return
    setOcupada(c.categoriaId)
    try {
      const activa = c.estado !== "activo"
      await ejecutar({
        real: (base) => api(`${base}/categorias-financieras/${c.categoriaId}/estado`, { method: "PATCH", body: jsonBody({ activa }) }),
      })
      avisarExito(activa ? "Categoría activada" : "Categoría desactivada")
    } catch (razon) {
      avisarError("No se pudo cambiar la categoría", razon)
    } finally {
      setOcupada(null)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div className="space-y-1">
          <TituloModulo modulo="categorias">Categorías y destino contable</TituloModulo>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Catálogo de rubros de ingreso y gasto y el destino contable de cada tipo de cargo. Son <strong>globales</strong>: aplican a todas las juntas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={abrirDestino}><RouteIcon /> Destino de los cargos</Button>
          {esSuperadmin && <Button onClick={() => abrir(null)}><PlusIcon /> Nueva categoría</Button>}
        </div>
      </div>
      {!esSuperadmin && <p role="note" className="text-sm text-muted-foreground">Solo el admin puede crear o cambiar categorías y el destino contable, desde la administración general, porque aplican a todas las juntas. Tu cuenta puede consultarlos.</p>}

      <EstadoModulo origen={categorias.origen} error={categorias.error} nombre="las categorías financieras" onReintentar={categorias.reload}>
        <FranjaResumen
          etiqueta="Resumen de las categorías"
          cifras={[
            { titulo: "Categorías", valor: String(lista.length), detalle: `${lista.filter((c) => c.estado === "activo").length} activas` },
            { titulo: "De ingreso", valor: String(ingresos.length), detalle: "Fuentes de recaudación" },
            { titulo: "De egreso", valor: String(lista.length - ingresos.length), detalle: "Destinos de gasto" },
          ]}
        />

        {/* Banda de filtrado con rayado, igual que en Administración. */}
        <BandaFiltros etiqueta="Filtros de categorías">
          <Tabs value={filtro} onValueChange={(v) => setFiltro(v as Filtro)}>
            <TabsList>
              <TabsTrigger value="todos">Todas</TabsTrigger><TabsTrigger value="ingreso">Ingresos</TabsTrigger><TabsTrigger value="egreso">Egresos</TabsTrigger>
            </TabsList>
          </Tabs>
          <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs">
            <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
            <InputGroupInput aria-label="Buscar categoría" placeholder="Buscar categoría…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </InputGroup>
          <div className="flex items-center gap-2">
            <Checkbox id="solo-activas" className="bg-background" checked={soloActivas} onCheckedChange={(v) => setSoloActivas(v === true)} />
            <Label htmlFor="solo-activas">Solo activas</Label>
          </div>
        </BandaFiltros>

        <section aria-label="Categorías">
          <div className="flex items-center gap-2 pb-2 text-sm font-medium">
            Categorías <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{filtradas.length}</span>
          </div>
          <Separator />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead><TableHead className="hidden @xl/main:table-cell">Tipo</TableHead><TableHead className="hidden @xl/main:table-cell">Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {/* El vacío va dentro de la tabla: la pantalla siempre muestra la tabla, también sin categorías. */}
              {filtradas.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={4} className="p-0 whitespace-normal">
                    <EstadoVacio icono={SearchXIcon} titulo="Ninguna categoría coincide con los filtros." descripcion="Prueba con otra búsqueda, otro tipo o quita «Solo activas»." />
                  </TableCell>
                </TableRow>
              )}
              {filtradas.map((c) => (
                <TableRow key={c.categoriaId} {...(esSuperadmin ? filaClicable(() => abrir(c)) : {})} className={`${esSuperadmin ? filaClicable(() => undefined).className : ""} ${c.estado === "inactivo" ? "text-muted-foreground" : ""}`}>
                  <TableCell className="w-full max-w-0 font-medium">
                    <TextoConPopover texto={c.nombre} />
                    <span className="block text-xs font-normal text-muted-foreground @xl/main:hidden">{c.tipo === "ingreso" ? "Ingreso" : "Egreso"} · {c.estado === "activo" ? "Activa" : "Inactiva"}</span>
                  </TableCell>
                  <TableCell className="hidden @xl/main:table-cell"><Badge variant="outline">{c.tipo === "ingreso" ? "Ingreso" : "Egreso"}</Badge></TableCell>
                  <TableCell className="hidden @xl/main:table-cell"><Badge variant={c.estado === "activo" ? "default" : "secondary"} className="gap-1">{c.estado === "activo" ? <CircleCheckIcon aria-hidden="true" /> : <CircleOffIcon aria-hidden="true" />}{c.estado === "activo" ? "Activa" : "Inactiva"}</Badge></TableCell>
                  <TableCell className="text-right">
                    {esSuperadmin && (
                      <AccionesFila nombre={`la categoría ${c.nombre}`} deshabilitado={ocupada !== null} acciones={[
                        { etiqueta: "Editar categoría", icono: PencilIcon, onSelect: () => abrir(c) },
                        { etiqueta: c.estado === "activo" ? "Desactivar categoría" : "Activar categoría", icono: PowerIcon, onSelect: () => void alternar(c), separada: true },
                      ]} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </EstadoModulo>

      {destino && <DestinoCargosDialog key={destino.clave} open={destino.abierto} onOpenChange={(o) => setDestino((d) => (d ? { ...d, abierto: o } : d))} opciones={opciones} puedeEditar={esSuperadmin} />}
      {drawer && <CategoriaDrawer key={drawer.clave} open={abierto} onOpenChange={setAbierto} categoria={drawer.categoria} />}
    </div>
  )
}
