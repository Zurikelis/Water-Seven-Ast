import { CircleAlertIcon, SettingsIcon } from "lucide-react"
import { Link } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { Separator } from "@/components/ui/separator"
import { lempiras } from "@/lib/modulos/formato"
import type { ApiConfiguracion } from "@/lib/operaciones-api"

/**
 * Franja «Reglas de la junta» del Dashboard (hallazgo QA M-04), sin tarjeta: el umbral de mora, el día de vencimiento y los
 * costos que gobiernan lo que se ve más abajo, con el enlace a la configuración. Recibe la configuración ya consultada
 * (solo se pide con `juntas.ver`); sin ella no se muestra.
 */
export function ReglasJunta({ config }: { config: ApiConfiguracion | null }) {
  const auth = useAuth()
  if (!config) return null
  const sinCostos = Number(config.costoReconexion) === 0 && Number(config.costoPegue) === 0
  const reglas = [
    { titulo: "Suspensión a los", valor: `${config.mesesSuspension} ${config.mesesSuspension === 1 ? "mes" : "meses"}` },
    { titulo: "Vencimiento", valor: `día ${config.diaVencimientoMes}` },
    { titulo: "Reconexión", valor: lempiras(config.costoReconexion) },
    { titulo: "Pegue", valor: lempiras(config.costoPegue) },
  ]
  return (
    <section aria-label="Reglas de la junta" className="-mx-4 flex flex-wrap items-center gap-x-6 gap-y-3 border-y px-4 py-3 lg:-mx-6 lg:px-6">
      <p className="text-sm font-medium">Reglas de la junta</p>
      <dl className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {reglas.map((r, i) => (
          <div key={r.titulo} className="flex items-center gap-5">
            {i > 0 && <Separator orientation="vertical" className="hidden h-6 sm:block" />}
            <div className="flex items-baseline gap-1.5 text-sm">
              <dt className="text-muted-foreground">{r.titulo}</dt>{" "}
              <dd className="font-medium tabular-nums">{r.valor}</dd>
            </div>
          </div>
        ))}
      </dl>
      {sinCostos && (
        <p className="flex items-center gap-1.5 text-xs text-warning">
          <CircleAlertIcon className="size-3.5" aria-hidden="true" /> Los costos de reconexión y de pegue están en L 0.00: conviene revisarlos.
        </p>
      )}
      <Link to={`/configuracion?junta=${auth.juntaId}`} className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">
        <SettingsIcon className="size-4" aria-hidden="true" /> Configuración de la junta
      </Link>
    </section>
  )
}
