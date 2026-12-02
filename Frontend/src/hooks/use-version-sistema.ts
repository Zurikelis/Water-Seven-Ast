import { useEffect, useState } from "react"

import { leerVersionSistema } from "@/lib/version-sistema"

/** Versión del sistema, consultada cada vez que se abre el recibo (`activo`); `null` mientras llega o si no se pudo leer. */
export function useVersionSistema(activo: boolean): string | null {
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    if (!activo) return
    const control = new AbortController()
    void leerVersionSistema(control.signal).then((valor) => { if (!control.signal.aborted) setVersion(valor) })
    return () => control.abort()
  }, [activo])
  return version
}
