import { useEffect, useState } from "react"

import { useAuth } from "@/components/auth-provider"
import { api } from "@/lib/api"
import { useRevisionModulos } from "@/lib/modulos/fuente"

export type PeriodoEmision = {
  /** Primer día del mes (AAAA-MM-01). */
  periodo: string
  /** Mensualidades ya emitidas en ese período; `null` mientras se consulta o si no se pudo consultar. */
  emitidas: number | null
}

const mes = (hoy: string, delta: number) => {
  const [anio, m] = hoy.split("-").map(Number)
  const total = anio! * 12 + (m! - 1) + delta
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`
}

/**
 * Meses candidatos, del más futuro al más antiguo: 6 hacia atrás y hacia adelante hasta diciembre del año en curso
 * (como mínimo 3 meses, para poder emitir los próximos aunque ya sea fin de año).
 */
export const ventanaDePeriodos = (hoy: string) => {
  const adelante = Math.max(3, 12 - Number(hoy.slice(5, 7)))
  return Array.from({ length: adelante + 7 }, (_, i) => mes(hoy, adelante - i))
}

/**
 * Períodos para la emisión masiva con las mensualidades que ya están registradas en cada uno. Por cada mes de la ventana
 * consulta el total de cargos de tipo mensualidad (`limit=1`), con los endpoints de siempre. Si la consulta de un mes
 * falla, ese mes sigue disponible, solo sin su cuenta. Se vuelve a consultar después de emitir.
 */
export function usePeriodosEmision(hoy: string): PeriodoEmision[] {
  const auth = useAuth()
  const revision = useRevisionModulos()
  const juntaId = auth.juntaId
  const permitido = Boolean(juntaId && auth.can("cobros.ver"))
  const periodos = ventanaDePeriodos(hoy)
  const clave = `${auth.identityKey}:${juntaId}:${hoy}:${revision}`
  const [cuentas, setCuentas] = useState<{ clave: string; emitidas: Record<string, number | null> } | null>(null)

  useEffect(() => {
    if (!permitido) return
    const control = new AbortController()
    void Promise.all(ventanaDePeriodos(hoy).map(async (periodo) => {
      try {
        const respuesta = await api<{ total: number }>(`/juntas/${juntaId}/cargos?tipo=mensualidad&periodo=${periodo}&limit=1`, { signal: control.signal })
        return [periodo, respuesta.total] as const
      } catch { return [periodo, null] as const }
    })).then((pares) => { if (!control.signal.aborted) setCuentas({ clave, emitidas: Object.fromEntries(pares) }) })
    return () => control.abort()
  }, [permitido, juntaId, hoy, clave])

  const actuales = cuentas?.clave === clave ? cuentas.emitidas : {}
  return periodos.map((periodo) => ({ periodo, emitidas: actuales[periodo] ?? null }))
}
