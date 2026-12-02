import { useEffect, useState } from "react"
import type { z } from "zod"

import { useAuth } from "@/components/auth-provider"
import { api } from "@/lib/api"
import { conQuery, type Consulta } from "@/lib/modulos/fuente"

/** Máximo de filas que un reporte carga; si la junta tiene más, se avisa en la hoja. */
export const MAX_FILAS_REPORTE = 2000
const POR_PAGINA = 100

type Resultado<T> = { clave: string; estado: "cargando" | "listo" | "error"; filas: T[]; cargadas: number; total: number; truncado: boolean; error: string | null }

/**
 * Recorre todas las páginas de una lista de la API (máximo 100 por petición) para armar un reporte.
 * Se cancela al cambiar el filtro, la junta o la cuenta, y al cerrar; cada cambio descarta lo cargado antes (V14).
 * Con `sub` en null no consulta (contenido que no corresponde o sin permiso).
 */
export function useCargaCompleta<T>({ permiso, sub, consulta, schema, maxFilas = MAX_FILAS_REPORTE }: {
  permiso: string
  sub: string | null
  consulta: Consulta
  schema: z.ZodType<{ items: T[]; total: number }>
  maxFilas?: number
}) {
  const auth = useAuth()
  const [version, setVersion] = useState(0)
  const permitido = Boolean(sub && auth.juntaId && auth.can(permiso))
  const consultaTexto = JSON.stringify(consulta)
  const clave = `${auth.identityKey}:${auth.juntaId}:${sub}:${consultaTexto}:${version}`
  const [resultado, setResultado] = useState<Resultado<T> | null>(null)

  useEffect(() => {
    if (!permitido) return
    const control = new AbortController()
    async function cargar() {
      const acumulado: T[] = []
      let total = 0
      do {
        const pagina = schema.parse(await api(conQuery(`/juntas/${auth.juntaId}${sub}`, { ...(JSON.parse(consultaTexto) as Consulta), limit: POR_PAGINA, offset: acumulado.length }), { signal: control.signal }))
        if (control.signal.aborted) return
        total = pagina.total
        acumulado.push(...pagina.items)
        setResultado({ clave, estado: "cargando", filas: [], cargadas: acumulado.length, total, truncado: false, error: null })
        if (pagina.items.length === 0) break
      } while (acumulado.length < total && acumulado.length < maxFilas)
      if (!control.signal.aborted) setResultado({ clave, estado: "listo", filas: acumulado.slice(0, maxFilas), cargadas: Math.min(acumulado.length, maxFilas), total, truncado: total > maxFilas, error: null })
    }
    void cargar().catch((error: unknown) => {
      if (control.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return
      setResultado({ clave, estado: "error", filas: [], cargadas: 0, total: 0, truncado: false, error: error instanceof Error ? error.message : "No se pudieron cargar los datos del reporte" })
    })
    return () => control.abort()
  }, [clave, permitido, consultaTexto, sub, schema, maxFilas, auth.juntaId])

  const vigente = resultado?.clave === clave ? resultado : null
  return {
    estado: !permitido ? ("inactivo" as const) : (vigente?.estado ?? "cargando"),
    filas: vigente?.filas ?? [],
    total: vigente?.total ?? 0,
    cargadas: vigente?.cargadas ?? 0,
    truncado: vigente?.truncado ?? false,
    error: vigente?.error ?? null,
    recargar: () => setVersion((v) => v + 1),
  }
}
