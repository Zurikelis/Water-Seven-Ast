import type { TipoTarifa } from "@/lib/catalogos"

/**
 * Nombre de un tipo de tarifa. Varias listas del servidor traen el código interno del tipo («TT_11ff…») en lugar de su nombre:
 * se resuelve por el id del tipo si viene, y si no por el código; sin coincidencia se deja el texto recibido.
 */
export function nombreDeTarifa(tipos: Pick<TipoTarifa, "id" | "codigo" | "nombre">[], texto: string | null, tipoTarifaId?: number | string | null): string | null {
  const porId = tipoTarifaId == null ? undefined : tipos.find((t) => t.id === String(tipoTarifaId))
  const porCodigo = texto === null ? undefined : tipos.find((t) => t.codigo === texto)
  return (porId ?? porCodigo)?.nombre ?? texto
}
