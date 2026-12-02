import { useCallback, useEffect, useSyncExternalStore } from "react"

import { useAuth } from "@/components/auth-provider"
import { cargarSello, estadoSello, olvidarSello, quitarSelloServidor, subirSello, suscribirSello } from "@/lib/sello-recibo"

/**
 * Sello o firma de la junta actual, guardado en el servidor. Quien tiene `cobros.ver` lo ve; solo `juntas.editar` lo cambia o lo quita.
 * El estado es uno solo para toda la aplicación: el recibo, «Recibos emitidos» y el modal ven lo mismo y se actualizan juntos.
 * Al cambiar de junta o de cuenta se descarta lo anterior (V14).
 */
export function useSelloRecibo() {
  const { juntaId, identityKey, can } = useAuth()
  const estado = useSyncExternalStore(suscribirSello, estadoSello, estadoSello)
  const puedeVer = Boolean(juntaId) && can("cobros.ver")
  const puedeEditar = Boolean(juntaId) && can("juntas.editar")
  const vigente = estado.juntaId === juntaId

  useEffect(() => {
    if (!juntaId || !puedeVer) { olvidarSello(); return }
    if (estadoSello().juntaId !== juntaId) void cargarSello(juntaId)
  }, [juntaId, identityKey, puedeVer])

  const subir = useCallback(async (blob: Blob) => { if (juntaId) await subirSello(juntaId, blob) }, [juntaId])
  const quitar = useCallback(async () => { if (juntaId) await quitarSelloServidor(juntaId) }, [juntaId])
  const reintentar = useCallback(() => { if (juntaId) void cargarSello(juntaId) }, [juntaId])

  return {
    /** Dirección local de la imagen, o `null` si no hay sello (o aún carga o es de otra junta). */
    sello: vigente ? estado.url : null,
    existe: vigente && estado.existe,
    cargando: puedeVer && (!vigente || estado.cargando),
    error: vigente ? estado.error : null,
    puedeVer, puedeEditar, subir, quitar, reintentar,
  }
}
