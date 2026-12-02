import { useMemo } from "react"

import { useCatalogos } from "@/components/catalogos-provider"

export type OpcionSector = { id: number; nombre: string }
export type OpcionCalle = { id: number; sectorId: number; nombre: string }
export type OpcionTipoTarifa = { id: number; nombre: string }

/** Sectores, calles y tipos activos de los catálogos de la junta vigente. */
export function useOpcionesCatalogo() {
  const catalogos = useCatalogos()
  return useMemo(() => {
    return {
      sectores: catalogos.sectores.filter((s) => s.activo).map((s): OpcionSector => ({ id: Number(s.id), nombre: s.nombre })),
      calles: catalogos.calles.filter((c) => c.activa).map((c): OpcionCalle => ({ id: Number(c.id), sectorId: Number(c.sectorId ?? 0), nombre: c.nombre })),
      tipos: catalogos.tipos.filter((t) => t.activo).map((t): OpcionTipoTarifa => ({ id: Number(t.id), nombre: t.nombre })),
    }
  }, [catalogos.sectores, catalogos.calles, catalogos.tipos])
}
