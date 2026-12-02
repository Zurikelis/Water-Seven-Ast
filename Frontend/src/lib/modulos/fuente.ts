import { useSyncExternalStore } from "react"


import { ApiError } from "@/lib/api"

/** Parámetros de consulta de una lista; los filtros se aplican en el servidor. */
export type Consulta = Record<string, string | number | boolean | undefined>

export const conQuery = (path: string, consulta: Consulta) => {
  const params = new URLSearchParams()
  for (const [clave, valor] of Object.entries(consulta)) if (valor !== undefined && valor !== "") params.set(clave, String(valor))
  const texto = params.toString()
  return texto ? `${path}?${texto}` : path
}

/** Revisión global: toda escritura la incrementa y las listas abiertas se vuelven a leer. */
let revision = 0
const oyentesRevision = new Set<() => void>()
export const invalidarModulos = () => {
  revision += 1
  oyentesRevision.forEach((aviso) => aviso())
}
export const useRevisionModulos = () =>
  useSyncExternalStore((aviso) => { oyentesRevision.add(aviso); return () => { oyentesRevision.delete(aviso) } }, () => revision)

/**
 * «Módulo aún no disponible»: el backend responde 404 NOT_FOUND con «Ruta no encontrada: …»
 * (Backend/src/errors/error-handler.ts). Cualquier otro error (401, 403, 5xx, red, 404 de un recurso) es un error real.
 */
export const moduloAusente = (error: unknown) =>
  error instanceof ApiError && error.status === 404 && error.code === "NOT_FOUND" && error.message.startsWith("Ruta no encontrada:")
