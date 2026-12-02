import { useEffect, useRef, useState } from "react"
import { useAuth } from "@/components/auth-provider"
import { api, ApiError, jsonBody } from "@/lib/api"
import { pagoDetalleSchema } from "@/lib/modulos/contratos"
import { invalidarModulos } from "@/lib/modulos/fuente"

// Los dos conflictos de clave publicados por PagosService conservan el intento.
const conflictosDeClave = new Set([
  "Hay un cobro en curso con esta clave; vuelva a intentar",
  "La clave de idempotencia ya se usó con otros datos",
])

/** La clave y el JSON sobreviven a respuestas inciertas; un éxito inicia otro intento. */
export function useIntentoCobro() {
  const auth = useAuth()
  const [clave, setClave] = useState(() => crypto.randomUUID())
  const [incierto, setIncierto] = useState(false)
  const cuerpoPendiente = useRef<string | null>(null)
  const vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  async function registrar(datos: object) {
    if (!auth.juntaId) throw new Error("Selecciona una junta")
    const body = cuerpoPendiente.current ?? jsonBody(datos)
    try {
      const pago = pagoDetalleSchema.parse(await api(`/juntas/${auth.juntaId}/pagos`, { method: "POST", headers: { "Idempotency-Key": clave }, body }))
      if (!vivo.current) throw new Error("El contexto cambió. Consulta el recibo en la junta original.")
      cuerpoPendiente.current = null
      setIncierto(false)
      setClave(crypto.randomUUID())
      invalidarModulos()
      return pago
    } catch (error) {
      if (vivo.current) {
        const resultadoIncierto = !(error instanceof ApiError) || error.status === 0 || error.status >= 500 || (error.status === 409 && conflictosDeClave.has(error.message))
        cuerpoPendiente.current = resultadoIncierto ? body : null
        setIncierto(resultadoIncierto)
      }
      throw error
    }
  }
  return { registrar, incierto }
}
