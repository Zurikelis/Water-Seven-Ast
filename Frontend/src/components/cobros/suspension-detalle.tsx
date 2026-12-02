import { CalendarIcon, FileTextIcon, GaugeIcon, PlugIcon, PlugZapIcon } from "lucide-react"
import { Link } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { Ficha, FichaAcciones, FichaDato, FichaDatos, FichaDrawer, FichaSeccion, FichaTitular } from "@/components/ficha"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { Suspension } from "@/lib/modulos/contratos"
import { fechaCorta } from "@/lib/modulos/formato"

/** Detalle de una suspensión del servicio: ficha con sus datos y, dentro, reconectar y ver la conexión. */
export function SuspensionDetalle({ open, onOpenChange, suspension, onReconectar }: {
  open: boolean; onOpenChange: (open: boolean) => void; suspension: Suspension; onReconectar?: (suspension: Suspension) => void
}) {
  const auth = useAuth()
  const abierta = !suspension.fechaReconexion
  return (
    <FichaDrawer open={open} onOpenChange={onOpenChange} titulo="Detalle de la suspensión" descripcion={`Conexión ${suspension.conexionCodigo}`}>
      <Ficha
        etiqueta={`Ficha de la suspensión de ${suspension.conexionCodigo}`}
        estado={abierta ? <Badge variant="destructive">Suspendida</Badge> : <Badge variant="outline">Reconectada</Badge>}
      >
        <FichaTitular
          sobre={`Suspensión n.º ${suspension.suspensionId}`}
          titulo={`Conexión ${suspension.conexionCodigo}`}
          texto={abierta ? "El servicio sigue suspendido. Puedes reconectarlo desde aquí." : `El servicio se reconectó el ${fechaCorta(suspension.fechaReconexion!)}.`}
        />
        <FichaSeccion titulo="Datos de la suspensión">
          <FichaDatos>
            <FichaDato icono={CalendarIcon} etiqueta="Suspendida el">{fechaCorta(suspension.fechaSuspension)}</FichaDato>
            <FichaDato icono={FileTextIcon} etiqueta="Motivo">{suspension.motivo}</FichaDato>
            <FichaDato icono={GaugeIcon} etiqueta="Meses adeudados">{suspension.mesesAdeudados ?? <span className="text-muted-foreground">No registrado</span>}</FichaDato>
            {suspension.fechaReconexion && <FichaDato icono={PlugZapIcon} etiqueta="Reconectada el">{fechaCorta(suspension.fechaReconexion)}</FichaDato>}
          </FichaDatos>
        </FichaSeccion>
        <FichaAcciones>
          <div className="flex flex-wrap gap-2">
            {abierta && onReconectar && auth.can("cobros.suspender") && <Button onClick={() => onReconectar(suspension)}><PlugZapIcon />Reconectar conexión</Button>}
            <Button asChild variant="outline"><Link to={`/abonados/conexiones/${encodeURIComponent(suspension.conexionCodigo)}?junta=${auth.juntaId}`}><PlugIcon />Ver ficha de la conexión</Link></Button>
          </div>
        </FichaAcciones>
      </Ficha>
    </FichaDrawer>
  )
}
