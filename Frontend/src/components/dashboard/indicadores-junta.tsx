import { Link } from "react-router"

import { useAuth } from "@/components/auth-provider"
import type { Dashboard } from "@/lib/modulos/contratos"
import { lempiras } from "@/lib/modulos/formato"

/**
 * Indicadores del Dashboard en una fila plana, sin tarjetas. Cada cifra enlaza a la pantalla donde se actúa sobre ella
 * (Abonados con el filtro de mora) y «Deben suspenderse» dice cuál es el umbral de la junta. Son cifras a la fecha de hoy.
 */
export function IndicadoresJunta({ indicadores, umbralMeses }: { indicadores: Dashboard["indicadores"]; umbralMeses: number | null }) {
  const auth = useAuth()
  const junta = `junta=${auth.juntaId}`
  const items = [
    { titulo: "Abonados", valor: String(indicadores.abonados), detalle: "Abonados activos en la junta", a: `/abonados?${junta}`, permiso: "abonados.ver", alerta: false },
    { titulo: "Conexiones morosas", valor: String(indicadores.conexionesMorosas), detalle: "Con mensualidades pendientes", a: `/abonados?mora=mora&${junta}`, permiso: "cobros.ver", alerta: false },
    {
      titulo: "Deben suspenderse", valor: String(indicadores.debenSuspenderse), alerta: indicadores.debenSuspenderse > 0,
      detalle: umbralMeses ? `Alcanzan los ${umbralMeses} meses adeudados` : "Alcanzan el límite de meses adeudados", a: `/abonados?mora=suspender&${junta}`, permiso: "cobros.ver",
    },
    { titulo: "Deuda en mensualidades", valor: lempiras(indicadores.deudaMensualidades), detalle: "Total adeudado por las conexiones morosas", a: `/abonados?mora=mora&${junta}`, permiso: "cobros.ver", alerta: false },
  ]
  return (
    <section aria-label="Indicadores" className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4 lg:gap-x-0 lg:divide-x">
      {items.map((item) => (
        <div key={item.titulo} role="group" aria-label={item.titulo} className="min-w-0 lg:px-6 lg:first:pl-0 lg:last:pr-0">
          <p className="text-sm text-muted-foreground">
            {auth.can(item.permiso)
              ? <Link to={item.a} className="underline-offset-4 hover:text-foreground hover:underline">{item.titulo}</Link>
              : item.titulo}
          </p>
          <p className={`text-3xl leading-tight font-semibold tabular-nums ${item.alerta ? "text-destructive" : ""}`}>{item.valor}</p>
          <p className="text-xs text-muted-foreground">{item.detalle}</p>
        </div>
      ))}
    </section>
  )
}
