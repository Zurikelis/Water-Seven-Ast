import * as React from "react"

import { ListaReclamos } from "@/components/reclamos/lista-reclamos"
import { TituloModulo } from "@/components/ayuda-tutorial"

/**
 * Reclamos, solicitudes y consultas de toda la junta (hallazgo QA M-02). Antes solo se veían dentro de la ficha de
 * cada conexión; aquí se ven juntos, se filtran y se responden desde la misma lista.
 */
export default function ReclamosPage() {
  const [reporteAbierto, setReporteAbierto] = React.useState(false)

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="space-y-1 pt-1">
        <TituloModulo modulo="reclamos">Reclamos</TituloModulo>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Reclamos, solicitudes y consultas de los abonados de la junta. Abre uno para responderlo o rechazarlo; para registrar uno nuevo, hacelo desde la ficha de la conexión.
        </p>
      </div>
      <ListaReclamos reporteAbierto={reporteAbierto} onReporteOpenChange={setReporteAbierto} />
    </div>
  )
}
