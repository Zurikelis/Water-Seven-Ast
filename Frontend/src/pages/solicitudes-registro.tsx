import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon, ClipboardCheckIcon, EyeIcon, SearchIcon, SearchXIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { AccionesFila } from "@/components/acciones-fila"
import { EstadoVacio } from "@/components/estado-vacio"
import { CargandoTabla } from "@/components/estados-carga"
import { refrescarSolicitudesPendientes } from "@/hooks/use-solicitudes-pendientes"
import { EstadoSolicitud, ETIQUETA_SOLICITUD, SolicitudDetalle, nombreSolicitante } from "@/components/solicitud-detalle"
import { Button } from "@/components/ui/button"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useApiResource } from "@/hooks/use-api-resource"
import { useRegistroDisponible } from "@/hooks/use-registro-disponible"
import { avisarExito } from "@/lib/avisar"
import { filaClicable } from "@/lib/fila-clicable"
import type { Solicitud } from "@/lib/registro"
import { TituloModulo } from "@/components/ayuda-tutorial"

const POR_PAGINA = 25
const fechaCorta = (iso: string) => new Date(iso).toLocaleDateString("es-HN", { day: "2-digit", month: "short", year: "numeric" })

/** Solicitudes de registro de juntas (administración general, solo superadmin): lista con búsqueda y estado, y detalle en ficha. */
export default function SolicitudesRegistroPage() {
  const auth = useAuth()
  const root = Boolean(auth.session?.user.superadmin)
  const disponibilidad = useRegistroDisponible(root)
  const [q, setQ] = React.useState("")
  const [estado, setEstado] = React.useState("todos")
  const [offset, setOffset] = React.useState(0)
  const [detalle, setDetalle] = React.useState<number | null>(null)
  const params = new URLSearchParams({ limit: String(POR_PAGINA), offset: String(offset), ...(q.trim() ? { q: q.trim() } : {}), ...(estado === "todos" ? {} : { estado }) })
  const resource = useApiResource<{ items: Solicitud[]; total: number }>(root && disponibilidad.state === "available" ? `/solicitudes-registro?${params}` : null, auth.identityKey)
  const items = resource.data?.items ?? []
  const total = resource.data?.total ?? 0

  if (!root) return <p role="alert" className="px-4">Solo el superadministrador puede revisar solicitudes de registro.</p>
  if (disponibilidad.state === "loading") return <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6"><CargandoTabla nombre="solicitudes" columnas={5} /></div>
  if (disponibilidad.state === "unavailable") return <div className="flex flex-1 flex-col px-4 lg:px-6"><EstadoVacio icono={ClipboardCheckIcon} titulo="El registro de nuevas juntas no está disponible por ahora" descripcion="Cuando el servicio esté activo, las solicitudes aparecerán aquí." /></div>
  if (disponibilidad.state === "error") return <div role="alert" className="flex flex-col items-start gap-2 px-4 lg:px-6"><p className="text-destructive">{disponibilidad.error}</p><Button variant="outline" onClick={disponibilidad.retry}>Reintentar</Button></div>

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="space-y-1 pt-1"><TituloModulo modulo="solicitudes-registro">Solicitudes de registro</TituloModulo><p className="max-w-3xl text-sm text-muted-foreground">Personas que piden registrar una junta nueva. Revisa cada solicitud y apruébala o recházala con un motivo.</p></div>
      {/* Banda de filtrado con rayado, igual que en juntas, roles y miembros. */}
      <div role="search" aria-label="Filtrar solicitudes" className="-mx-4 border-y bg-[repeating-linear-gradient(135deg,transparent_0_5px,color-mix(in_oklab,var(--foreground)_4%,transparent)_5px_6px)] lg:-mx-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 lg:px-6">
          <InputGroup className="min-w-48 flex-1 bg-background sm:max-w-xs"><InputGroupAddon><SearchIcon /></InputGroupAddon><InputGroupInput aria-label="Buscar solicitudes" maxLength={100} placeholder="Buscar junta o solicitante" value={q} onChange={(e) => { setQ(e.target.value); setOffset(0) }} /></InputGroup>
          <label htmlFor="solicitudes-estado" className="text-xs text-muted-foreground">Estado</label>
          <Select value={estado} onValueChange={(v) => { setEstado(v); setOffset(0) }}>
            <SelectTrigger id="solicitudes-estado" className="w-44 bg-background"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              {(Object.keys(ETIQUETA_SOLICITUD) as (keyof typeof ETIQUETA_SOLICITUD)[]).map((v) => <SelectItem key={v} value={v}>{ETIQUETA_SOLICITUD[v]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      {resource.error && <div role="alert" className="flex flex-col items-start gap-2"><p className="text-destructive">{resource.error}</p><Button variant="outline" onClick={resource.reload}>Reintentar</Button></div>}
      {resource.loading ? <CargandoTabla nombre="solicitudes" columnas={5} /> : !resource.error && items.length === 0 ? (
        <EstadoVacio icono={SearchXIcon} titulo="Sin solicitudes para estos filtros" descripcion="Prueba con otra búsqueda o cambia el estado." accion={<Button variant="outline" onClick={() => { setQ(""); setEstado("todos"); setOffset(0) }}>Limpiar filtros</Button>} />
      ) : !resource.error && (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">Solicitudes <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{total}</span></div>
          <Table>
            <TableHeader><TableRow><TableHead>Junta</TableHead><TableHead>Solicitante</TableHead><TableHead>Recibida</TableHead><TableHead>Estado</TableHead><TableHead>Acciones</TableHead></TableRow></TableHeader>
            <TableBody>
              {items.map((row) => (
                <TableRow key={row.solicitudId} {...filaClicable(() => setDetalle(row.solicitudId))}>
                  <TableCell><p className="font-medium">{row.junta.nombre}</p><p className="text-xs text-muted-foreground">{row.junta.direccion ?? "Sin dirección"}</p></TableCell>
                  <TableCell><p>{nombreSolicitante({ ...row.solicitante, segundoNombre: null, segundoApellido: null })}</p><p className="text-xs text-muted-foreground">{row.solicitante.correo}</p></TableCell>
                  <TableCell className="tabular-nums">{fechaCorta(row.fechaSolicitud)}</TableCell>
                  <TableCell><EstadoSolicitud estado={row.estado} /></TableCell>
                  <TableCell><AccionesFila nombre={`solicitud #${row.solicitudId}`} acciones={[{ etiqueta: "Ver detalle", icono: EyeIcon, onSelect: () => setDetalle(row.solicitudId) }]} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted-foreground">Página {Math.floor(offset / POR_PAGINA) + 1} · {total} {total === 1 ? "solicitud" : "solicitudes"}</p>
        <div className="flex items-center gap-3">
          <Button variant="outline" disabled={offset === 0 || resource.loading} onClick={() => setOffset((v) => Math.max(0, v - POR_PAGINA))}><ChevronLeftIcon />Anterior</Button>
          <Button variant="outline" disabled={resource.loading || offset + POR_PAGINA >= total} onClick={() => setOffset((v) => v + POR_PAGINA)}>Siguiente<ChevronRightIcon /></Button>
        </div>
      </div>
      {detalle !== null && <SolicitudDetalle key={detalle} id={detalle} onClose={() => setDetalle(null)} onSaved={(texto) => { avisarExito(texto); resource.reload(); refrescarSolicitudesPendientes() }} />}
    </div>
  )
}
