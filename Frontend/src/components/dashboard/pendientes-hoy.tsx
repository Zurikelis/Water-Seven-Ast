import * as React from "react"
import { BadgePercentIcon, ClipboardCheckIcon, CircleCheckIcon, FilePlus2Icon, MessageSquareIcon, PauseCircleIcon } from "lucide-react"
import { Link } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { useOperacion } from "@/hooks/use-abonados-api"
import { pagosPorVerificarRespuestaSchema, previaRespuestaSchema } from "@/lib/modulos/contratos"
import { reclamosRespuestaSchema } from "@/lib/modulos/contratos-reclamos"
import { periodoCorto } from "@/lib/modulos/formato"
import { hoyLocal } from "@/lib/operaciones-api"

type Pendiente = {
  clave: string
  icono: React.ComponentType<{ className?: string }>
  /** `null` mientras se consulta; `undefined` si la consulta falló. */
  cantidad: number | null | undefined
  pendiente: (n: number) => string
  alDia: string
  a: string
  accion: string
}

/**
 * «Pendientes de hoy»: lo que el tesorero atiende cada día, con un enlace directo a cada pantalla. Cada línea se arma con
 * endpoints que ya existen y solo aparece si la cuenta tiene el permiso de esa pantalla; si ninguna aplica, no se muestra.
 */
export function PendientesHoy({ debenSuspenderse }: { debenSuspenderse: number | null }) {
  const auth = useAuth()
  const [hoy] = React.useState(hoyLocal)
  const periodo = `${hoy.slice(0, 7)}-01`
  const verificar = useOperacion("cobros.ver", "/pagos/por-verificar", pagosPorVerificarRespuestaSchema, { limit: 1 })
  const emision = useOperacion("cobros.ver", "/mensualidades/previa", previaRespuestaSchema, { periodo, limit: 1 })
  const reclamos = useOperacion("reclamos.ver", "/reclamos", reclamosRespuestaSchema, { estado: "abierto", limit: 1 })
  const estado = (r: { data: unknown; error: string | null }, valor: number | undefined) => (r.error ? undefined : r.data ? (valor ?? null) : null)
  const junta = `junta=${auth.juntaId}`

  const pendientes: Pendiente[] = []
  if (auth.can("cobros.ver")) {
    pendientes.push(
      {
        clave: "verificar", icono: ClipboardCheckIcon, cantidad: estado(verificar, verificar.data?.resumen.cantidad),
        pendiente: (n) => `${n} ${n === 1 ? "pago por verificar" : "pagos por verificar"}`, alDia: "No hay pagos por verificar", a: `/cobros/verificar?${junta}`, accion: "Verificar pagos",
      },
      {
        clave: "emision", icono: FilePlus2Icon, cantidad: estado(emision, emision.data?.resumen.porCrear),
        pendiente: (n) => `${n} ${n === 1 ? "mensualidad" : "mensualidades"} de ${periodoCorto(periodo)} por generar`, alDia: (emision.data?.resumen.sinTarifa ?? 0) > 0 ? `No hay mensualidades de ${periodoCorto(periodo)} listas para emitir` : `Las mensualidades de ${periodoCorto(periodo)} ya están emitidas`, a: `/cobros/emision?${junta}`, accion: "Generar mensualidades",
      },
    )
    // «0 por emitir» no significa «ya emitidas» si hay conexiones sin tarifa: esas no se pueden emitir.
    if (emision.data && emision.data.resumen.sinTarifa > 0 && auth.can("catalogos.ver")) {
      pendientes.push({
        clave: "sintarifa", icono: BadgePercentIcon, cantidad: emision.data.resumen.sinTarifa,
        pendiente: (n) => `${n} ${n === 1 ? "conexión sin tarifa" : "conexiones sin tarifa"}: no se pueden generar`, alDia: "", a: `/tarifas/conexiones?${junta}`, accion: "Asignar tarifa",
      })
    }
    if (debenSuspenderse !== null) {
      pendientes.push({
        clave: "suspender", icono: PauseCircleIcon, cantidad: debenSuspenderse,
        pendiente: (n) => `${n} ${n === 1 ? "conexión" : "conexiones"} a suspender por mora`, alDia: "Ninguna conexión por suspender", a: `/abonados?mora=suspender&${junta}`, accion: "Ver en Abonados",
      })
    }
  }
  if (auth.can("reclamos.ver")) {
    pendientes.push({
      clave: "reclamos", icono: MessageSquareIcon, cantidad: estado(reclamos, reclamos.data?.resumen.abiertos),
      pendiente: (n) => `${n} ${n === 1 ? "reclamo abierto" : "reclamos abiertos"} sin resolver`, alDia: "No hay reclamos abiertos", a: `/reclamos?${junta}`, accion: "Ver reclamos",
    })
  }
  if (pendientes.length === 0) return null

  return (
    <section aria-label="Pendientes de hoy" className="space-y-3">
      <h2 className="text-base font-semibold">Pendientes de hoy</h2>
      <ul className="divide-y border-y">
        {pendientes.map(({ clave, icono: Icono, cantidad, pendiente, alDia, a, accion }) => {
          const alDiaOk = cantidad === 0
          const Marca = alDiaOk ? CircleCheckIcon : Icono
          return (
            <li key={clave} className="flex items-center gap-3 py-3">
              <Marca className={`size-5 shrink-0 ${alDiaOk ? "text-success" : "text-muted-foreground"}`} aria-hidden="true" />
              <p className={`min-w-0 flex-1 text-sm ${alDiaOk ? "text-muted-foreground" : "font-medium"}`}>
                {cantidad === null ? "Consultando…" : cantidad === undefined ? "No se pudo consultar" : alDiaOk ? alDia : pendiente(cantidad)}
              </p>
              {typeof cantidad === "number" && cantidad > 0 && (
                <Link to={a} className="shrink-0 text-sm font-medium underline-offset-4 hover:underline">{accion} →</Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
