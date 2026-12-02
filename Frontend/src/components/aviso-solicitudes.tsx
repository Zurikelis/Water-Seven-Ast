import { useEffect } from "react"
import { useNavigate } from "react-router"
import { toast } from "sonner"

import { useAuth } from "@/components/auth-provider"
import { fijarSolicitudesPendientes, registrarRefrescoSolicitudes } from "@/hooks/use-solicitudes-pendientes"
import { useRegistroDisponible } from "@/hooks/use-registro-disponible"
import { api } from "@/lib/api"

const CADA_MS = 30_000

/**
 * Vigila las solicitudes de registro de juntas, solo para el superadministrador: consulta cada 30 segundos mientras la
 * pestaña está visible (y al volver a ella), alimenta el contador de pendientes y avisa dentro de la página cuando
 * llega una nueva. La primera consulta no avisa. El aviso no incluye datos de la solicitud.
 */
export function AvisoSolicitudes() {
  const auth = useAuth()
  const navigate = useNavigate()
  const superadmin = Boolean(auth.session?.user.superadmin)
  const registro = useRegistroDisponible(superadmin)
  const activo = superadmin && registro.state === "available"
  const identidad = auth.identityKey

  useEffect(() => {
    if (!activo) { fijarSolicitudesPendientes(null); return }
    const controller = new AbortController()
    let visto: number | null = null
    async function consultar() {
      if (document.visibilityState !== "visible") return
      try {
        const { total } = await api<{ total: number }>("/solicitudes-registro?estado=pendiente&limit=1", { signal: controller.signal })
        if (controller.signal.aborted) return
        if (visto !== null && total > visto) {
          const nuevas = total - visto
          toast.info(nuevas === 1 ? "Nueva solicitud de registro" : `${nuevas} solicitudes de registro nuevas`, {
            description: total === 1 ? "Hay 1 solicitud pendiente por revisar." : `Hay ${total} solicitudes pendientes por revisar.`,
            duration: 15_000,
            action: { label: "Ver", onClick: () => { void navigate("/admin/solicitudes-registro") } },
          })
        }
        visto = total
        fijarSolicitudesPendientes(total)
      } catch {
        // Sin conexión o sesión vencida: se conserva el último número y se reintenta en el siguiente ciclo.
      }
    }
    void consultar()
    const temporizador = window.setInterval(() => void consultar(), CADA_MS)
    const alVolver = () => { if (document.visibilityState === "visible") void consultar() }
    document.addEventListener("visibilitychange", alVolver)
    registrarRefrescoSolicitudes(() => void consultar())
    return () => {
      controller.abort()
      window.clearInterval(temporizador)
      document.removeEventListener("visibilitychange", alVolver)
      registrarRefrescoSolicitudes(null)
      fijarSolicitudesPendientes(null)
    }
  }, [activo, identidad, navigate])

  return null
}
