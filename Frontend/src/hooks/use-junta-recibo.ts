import { useMemo } from "react"

import { useAuth } from "@/components/auth-provider"
import { useApiResource } from "@/hooks/use-api-resource"
import type { DatosJunta } from "@/lib/recibo"
import type { ApiJunta } from "@/lib/operaciones-api"

/**
 * Datos de la junta para el encabezado del recibo. Los detalles (dirección, teléfono, logo…) vienen de `GET /juntas/:id`,
 * que exige `juntas.ver`: una cuenta de caja sin ese permiso imprime solo el nombre de la junta, sin fallar.
 */
export function useJuntaRecibo(): DatosJunta {
  const auth = useAuth()
  const nombre = auth.juntas.find((j) => j.id === auth.juntaId)?.name ?? "Junta de agua"
  const puedeVerDatos = Boolean(auth.juntaId) && auth.can("juntas.ver")
  const detalle = useApiResource<ApiJunta>(puedeVerDatos ? `/juntas/${auth.juntaId}` : null, auth.identityKey).data
  return useMemo(() => ({
    nombre: detalle?.nombre ?? nombre,
    direccion: detalle?.direccion ?? null,
    personeriaJuridica: detalle?.personeriaJuridica ?? null,
    telefono: detalle?.telefono ?? null,
    correo: detalle?.correo ?? null,
    logoBase64: detalle?.logoBase64 ?? null,
  }), [detalle, nombre])
}
