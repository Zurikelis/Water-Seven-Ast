import * as React from "react"
import { Link } from "react-router"
import {
  BadgePercentIcon, ChartColumnIcon, ClipboardCheckIcon, FilePlus2Icon, FileCheck2Icon, HandCoinsIcon, HistoryIcon, ListIcon,
  MessageSquareIcon, PauseCircleIcon, PlugIcon, ReceiptTextIcon, ScaleIcon, ShieldIcon, SlidersHorizontalIcon, TagsIcon, UsersIcon, UserCogIcon, WalletIcon,
} from "lucide-react"
import { z } from "zod"

import { useAuth } from "@/components/auth-provider"
import { EstadoModulo } from "@/components/modulo-estado"
import { useOperacion } from "@/hooks/use-abonados-api"
import { describir, type CategoriaAccion } from "@/lib/bitacora-presentacion"
import { cuentasRespuestaSchema } from "@/lib/modulos/contratos"
import { reclamosRespuestaSchema } from "@/lib/modulos/contratos-reclamos"
import { abonadosListaSchema, conexionesListaSchema } from "@/lib/modulos/contratos-operacion"
import { centavosATexto, sumarDinero } from "@/lib/modulos/dinero"
import { lempiras } from "@/lib/modulos/formato"

/**
 * Bloques del dashboard que aparecen según los permisos de la cuenta. Cada bloque pide sus datos solo si la cuenta tiene el
 * permiso de su módulo (el servidor vuelve a verificarlo en cada petición): sin permiso, el bloque ni se pinta ni consulta.
 */

function Bloque({ titulo, a, enlace, children }: { titulo: string; a?: string; enlace?: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-3">
      <div className="flex items-baseline justify-between gap-3 border-b pb-2">
        <h2 className="text-base font-semibold">{titulo}</h2>
        {a && enlace && <Link to={a} className="text-sm font-medium underline-offset-4 hover:underline">{enlace} →</Link>}
      </div>
      {children}
    </section>
  )
}

function Cifras({ items }: { items: { titulo: string; valor: string; detalle?: string; alerta?: boolean }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4 sm:gap-x-0 sm:divide-x">
      {items.map((i) => (
        <div key={i.titulo} className="min-w-0 sm:px-6 sm:first:pl-0 sm:last:pr-0">
          <dt className="text-sm text-muted-foreground">{i.titulo}</dt>
          <dd className={`text-2xl leading-tight font-semibold tabular-nums ${i.alerta ? "text-destructive" : ""}`}>{i.valor}</dd>
          {i.detalle && <p className="text-xs text-muted-foreground">{i.detalle}</p>}
        </div>
      ))}
    </dl>
  )
}

const num = (n: number | undefined) => (n === undefined ? "—" : String(n))

/** Abonados y conexiones: el padrón de la junta (cada cifra aparece si la cuenta puede ver su pantalla). */
export function BloquePadron() {
  const auth = useAuth()
  const junta = `junta=${auth.juntaId}`
  const abonados = useOperacion("abonados.ver", "/abonados", abonadosListaSchema, { limit: 1 })
  const activas = useOperacion("conexiones.ver", "/conexiones", conexionesListaSchema, { estado: "activa", limit: 1 })
  const suspendidas = useOperacion("conexiones.ver", "/conexiones", conexionesListaSchema, { estado: "suspendida", limit: 1 })
  const solicitadas = useOperacion("conexiones.ver", "/conexiones", conexionesListaSchema, { estado: "solicitada", limit: 1 })
  const items = [
    ...(auth.can("abonados.ver") ? [{ titulo: "Abonados", valor: num(abonados.data?.total), detalle: "Personas registradas" }] : []),
    ...(auth.can("conexiones.ver") ? [
      { titulo: "Conexiones activas", valor: num(activas.data?.total) },
      { titulo: "Suspendidas", valor: num(suspendidas.data?.total), alerta: (suspendidas.data?.total ?? 0) > 0 },
      { titulo: "Solicitadas", valor: num(solicitadas.data?.total), detalle: "Por activar" },
    ] : []),
  ]
  const error = abonados.error ?? activas.error ?? suspendidas.error ?? solicitadas.error
  return (
    <Bloque titulo="Abonados y conexiones" a={auth.can("abonados.ver") ? `/abonados?${junta}` : `/conexiones?${junta}`} enlace={auth.can("abonados.ver") ? "Ver abonados" : "Ver conexiones"}>
      {error ? <p role="alert" className="text-sm text-destructive">No se pudo consultar el padrón: {error}</p> : <Cifras items={items} />}
    </Bloque>
  )
}

/** Reclamos: cuántos hay en cada estado. */
export function BloqueReclamos() {
  const auth = useAuth()
  const reclamos = useOperacion("reclamos.ver", "/reclamos", reclamosRespuestaSchema, { limit: 1 })
  const r = reclamos.data?.resumen
  return (
    <Bloque titulo="Reclamos" a={`/reclamos?junta=${auth.juntaId}`} enlace="Ver reclamos">
      {reclamos.error ? <p role="alert" className="text-sm text-destructive">No se pudo consultar los reclamos: {reclamos.error}</p>
        : <Cifras items={[
          { titulo: "Abiertos", valor: num(r?.abiertos), alerta: (r?.abiertos ?? 0) > 0, detalle: "Sin atender" },
          { titulo: "En proceso", valor: num(r?.enProceso) },
          { titulo: "Resueltos", valor: num(r?.resueltos) },
          { titulo: "Rechazados", valor: num(r?.rechazados) },
        ]} />}
    </Bloque>
  )
}

/** Finanzas: saldo en libros de las cuentas activas (suma en centavos, nunca con Number). */
export function BloqueFinanzas() {
  const auth = useAuth()
  const cuentas = useOperacion("finanzas.ver", "/cuentas-bancarias", cuentasRespuestaSchema, { estado: "activo" })
  const lista = cuentas.data ?? []
  const saldo = centavosATexto(sumarDinero(lista.map((c) => c.saldoCalculado)))
  const efectivo = centavosATexto(sumarDinero(lista.filter((c) => c.tipo === "caja").map((c) => c.saldoCalculado)))
  const negativo = lista.some((c) => c.saldoCalculado.startsWith("-"))
  return (
    <Bloque titulo="Finanzas" a={`/finanzas/cuentas?junta=${auth.juntaId}`} enlace="Ver cuentas">
      <EstadoModulo origen={cuentas.origen} error={cuentas.error} nombre="las cuentas" onReintentar={cuentas.reload}>
        <Cifras items={[
          { titulo: "Saldo en libros", valor: cuentas.data ? lempiras(saldo) : "—", detalle: "De todas las cuentas activas" },
          { titulo: "En cajas", valor: cuentas.data ? lempiras(efectivo) : "—", detalle: "Efectivo" },
          { titulo: "Cuentas activas", valor: cuentas.data ? String(lista.length) : "—" },
          { titulo: "Con saldo negativo", valor: cuentas.data ? String(lista.filter((c) => c.saldoCalculado.startsWith("-")).length) : "—", alerta: negativo },
        ]} />
      </EstadoModulo>
    </Bloque>
  )
}

const eventoSchema = z.array(z.object({
  id: z.string(), accion: z.string(), tabla: z.string().nullable(), registroId: z.string().nullable(), fecha: z.string(),
  categoria: z.enum(["sesion", "creacion", "edicion", "anulacion"]), detalle: z.record(z.string(), z.unknown()),
  usuario: z.object({ nombre: z.string() }).passthrough().nullable(),
}).passthrough())

/** Actividad reciente: los últimos movimientos de la junta, con su descripción legible. */
export function BloqueActividad() {
  const auth = useAuth()
  const eventos = useOperacion("bitacora.ver", "/bitacora", eventoSchema, { limit: 5 })
  return (
    <Bloque titulo="Actividad reciente" a={`/bitacora?junta=${auth.juntaId}`} enlace="Ver la bitácora">
      <EstadoModulo origen={eventos.origen} error={eventos.error} nombre="la actividad" onReintentar={eventos.reload}>
        {eventos.data && eventos.data.length === 0
          ? <p className="text-sm text-muted-foreground">Todavía no hay actividad registrada.</p>
          : <ul className="divide-y border-y">
            {eventos.data?.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                <span className="min-w-0 flex-1">{describir({ accion: e.accion, categoria: e.categoria as CategoriaAccion, tabla: e.tabla, registro: e.registroId, detalle: e.detalle, persona: e.usuario?.nombre ?? null })}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{e.usuario?.nombre ?? "Sistema"}</span>
              </li>
            ))}
          </ul>}
      </EstadoModulo>
    </Bloque>
  )
}

type Acceso = { titulo: string; a: string; icono: React.ComponentType<{ className?: string }>; permiso: string }
/** Accesos rápidos: una entrada por pantalla, mostrada solo si la cuenta tiene el permiso de esa pantalla. */
const ACCESOS: Acceso[] = [
  { titulo: "Abonados", a: "/abonados", icono: UsersIcon, permiso: "abonados.ver" },
  { titulo: "Conexiones", a: "/conexiones", icono: PlugIcon, permiso: "conexiones.ver" },
  { titulo: "Reclamos", a: "/reclamos", icono: MessageSquareIcon, permiso: "reclamos.ver" },
  { titulo: "Suspensiones", a: "/suspensiones", icono: PauseCircleIcon, permiso: "cobros.ver" },
  { titulo: "Generar mensualidades", a: "/cobros/emision", icono: FilePlus2Icon, permiso: "cobros.ver" },
  { titulo: "Cargos", a: "/cobros/cargos", icono: ReceiptTextIcon, permiso: "cobros.ver" },
  { titulo: "Caja", a: "/cobros/caja", icono: HandCoinsIcon, permiso: "cobros.ver" },
  { titulo: "Pagos por verificar", a: "/cobros/verificar", icono: ClipboardCheckIcon, permiso: "cobros.ver" },
  { titulo: "Tarifa por conexión", a: "/tarifas/conexiones", icono: BadgePercentIcon, permiso: "catalogos.ver" },
  { titulo: "Cuentas y fondos", a: "/finanzas/cuentas", icono: WalletIcon, permiso: "finanzas.ver" },
  { titulo: "Categorías y destino contable", a: "/finanzas/categorias", icono: TagsIcon, permiso: "finanzas.ver" },
  { titulo: "Cierre de cuentas", a: "/finanzas/saldos", icono: ScaleIcon, permiso: "finanzas.ver" },
  { titulo: "Conciliación", a: "/finanzas/conciliacion", icono: FileCheck2Icon, permiso: "finanzas.ver" },
  { titulo: "Informes", a: "/finanzas/informes", icono: ChartColumnIcon, permiso: "finanzas.ver" },
  { titulo: "Catálogos", a: "/catalogos", icono: ListIcon, permiso: "catalogos.ver" },
  { titulo: "Miembros de la junta", a: "/usuarios", icono: UserCogIcon, permiso: "usuarios.ver" },
  { titulo: "Roles y permisos", a: "/roles-y-permisos", icono: ShieldIcon, permiso: "roles.ver" },
  { titulo: "Configuración de la junta", a: "/configuracion", icono: SlidersHorizontalIcon, permiso: "juntas.ver" },
  { titulo: "Bitácora", a: "/bitacora", icono: HistoryIcon, permiso: "bitacora.ver" },
]

export function AccesosRapidos() {
  const auth = useAuth()
  const visibles = ACCESOS.filter((a) => auth.can(a.permiso))
  if (visibles.length === 0) return null
  return (
    <Bloque titulo="Accesos rápidos">
      <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
        {visibles.map(({ titulo, a, icono: Icono }) => (
          <li key={a} className="border-b">
            <Link to={`${a}?junta=${auth.juntaId}`} className="flex items-center gap-3 py-2.5 text-sm font-medium underline-offset-4 hover:underline">
              <Icono className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{titulo}
            </Link>
          </li>
        ))}
      </ul>
    </Bloque>
  )
}

/** Qué bloques se pintan: cada uno según el permiso (o uno de los permisos) de su módulo. */
export const BLOQUES = {
  padron: (can: (p: string) => boolean) => can("abonados.ver") || can("conexiones.ver"),
  reclamos: (can: (p: string) => boolean) => can("reclamos.ver"),
  finanzas: (can: (p: string) => boolean) => can("finanzas.ver"),
  actividad: (can: (p: string) => boolean) => can("bitacora.ver"),
}
