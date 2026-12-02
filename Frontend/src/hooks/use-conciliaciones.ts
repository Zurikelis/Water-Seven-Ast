import { useEffect, useRef, useState } from "react"
import { useAuth } from "@/components/auth-provider"
import { useModuloJunta } from "@/hooks/use-modulo"
import { api, ApiError, jsonBody } from "@/lib/api"
import {
  cabeceraConciliacionSchema, generarConciliacionSchema, type GenerarConciliacion,
} from "@/lib/modulos/contratos-conciliaciones"
import { invalidarModulos } from "@/lib/modulos/fuente"

export const useConciliaciones = useModuloJunta

/** Conserva el cuerpo y UUID cuando se desconoce si el servidor confirmó. */
export function useGenerarConciliacion() {
  const auth = useAuth()
  const intento = useRef<{ clave: string; body: string } | null>(null)
  const vivo = useRef(true)
  const [incierto, setIncierto] = useState(false)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  async function generar(datos: GenerarConciliacion) {
    if (!auth.juntaId || auth.session?.user.superadmin || !auth.can("finanzas.editar")) throw new Error("No tienes permiso para generar conciliaciones")
    const body = jsonBody(generarConciliacionSchema.parse(datos))
    if (intento.current && intento.current.body !== body) throw new Error("Reintenta primero la solicitud pendiente antes de modificarla")
    const actual = intento.current ?? { clave: crypto.randomUUID(), body }
    intento.current = actual
    try {
      const result = cabeceraConciliacionSchema.parse(await api(`/juntas/${auth.juntaId}/conciliaciones`, {
        method: "POST", headers: { "Idempotency-Key": actual.clave }, body: actual.body,
      }))
      if (!vivo.current) throw new Error("La junta o la sesión cambió. Consulta el historial de la junta original.")
      intento.current = null
      setIncierto(false)
      invalidarModulos()
      return result
    } catch (error) {
      if (vivo.current) {
        const dudoso = !(error instanceof ApiError) || error.status === 0 || error.status >= 500
        if (!dudoso) intento.current = null
        setIncierto(dudoso)
      }
      throw error
    }
  }
  return { generar, incierto }
}
