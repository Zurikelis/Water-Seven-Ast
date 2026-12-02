import { useCallback } from "react"

import { useCatalogos } from "@/components/catalogos-provider"
import { nombreDeTarifa } from "@/lib/tarifas"

/** Devuelve una función que cambia el código de un tipo de tarifa por su nombre (ver `nombreDeTarifa`). */
export function useNombreDeTarifa() {
  const { tipos } = useCatalogos()
  return useCallback((texto: string | null, tipoTarifaId?: number | string | null) => nombreDeTarifa(tipos, texto, tipoTarifaId), [tipos])
}
