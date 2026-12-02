import { useEffect, useState } from "react"
import { useAuth } from "@/components/auth-provider"
import { api, ApiError } from "@/lib/api"

import { fotoPerfilSchema } from "@/lib/modulos/contratos-foto-perfil"
export { fotoGuardadaSchema } from "@/lib/modulos/contratos-foto-perfil"
const EVENTO = "water7:foto-perfil"
export const actualizarFotos = () => window.dispatchEvent(new Event(EVENTO))

/** URL bajo demanda y durante su vigencia; jamás se comparte caché entre cuentas/juntas. */
export function useFotoPerfil(usuarioId?: number) {
  const auth = useAuth()
  const [revision, setRevision] = useState(0)
  const key = `${auth.identityKey}:${auth.juntaId}:${usuarioId ?? "me"}:${revision}`
  const path = usuarioId ? `/usuarios/${usuarioId}/foto` : "/auth/me/foto"
  const [resultado, setResultado] = useState<{ key: string; url: string | null; error: string | null } | null>(null)
  useEffect(() => {
    const renovar = () => setRevision(r => r + 1)
    window.addEventListener(EVENTO, renovar)
    window.addEventListener("focus", renovar)
    return () => { window.removeEventListener(EVENTO, renovar); window.removeEventListener("focus", renovar) }
  }, [])
  useEffect(() => {
    if (!auth.session || auth.session.user.mustChangePassword) return
    const abort = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    void api(path, { signal: abort.signal }).then(raw => {
      const foto = fotoPerfilSchema.parse(raw)
      if (abort.signal.aborted) return
      setResultado({ key, url: foto.url, error: null })
      timer = setTimeout(() => setRevision(r => r + 1), Math.max(1000, Date.parse(foto.expiraEn) - Date.now() - 5000))
    }).catch((error: unknown) => {
      if (!abort.signal.aborted) setResultado({ key, url: null, error: error instanceof ApiError && error.status === 404 ? null : error instanceof Error ? error.message : "No se pudo consultar la foto." })
    })
    return () => { abort.abort(); clearTimeout(timer) }
  }, [key, path, auth.session])
  return { url: resultado?.key === key ? resultado.url : null, error: resultado?.key === key ? resultado.error : null, cargando: resultado?.key !== key, reload: () => setRevision(r => r + 1) }
}
