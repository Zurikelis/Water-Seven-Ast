import { ListChecksIcon } from "lucide-react"
import { Link } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { ListaReclamos } from "@/components/reclamos/lista-reclamos"
import { Button } from "@/components/ui/button"

/** Pestaña «Reclamos» de la ficha: la lista compartida filtrada por la conexión, con acceso a la lista de toda la junta. */
export function ReclamosConexion({ conexionId, codigo }: { conexionId: number; codigo: string }) {
  const auth = useAuth()
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Reclamos</h2>
        {auth.can("reclamos.ver") && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/reclamos?junta=${auth.juntaId}`}><ListChecksIcon /> Ver los reclamos de toda la junta</Link>
          </Button>
        )}
      </div>
      <ListaReclamos conexion={{ id: conexionId, codigo }} />
    </div>
  )
}
