import { useCallback, useEffect, useState } from "react"
import { z } from "zod"
import { useAuth } from "@/components/auth-provider"
import { useAccionJunta, useModulo } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import { moduloAusente, useRevisionModulos, type Consulta } from "@/lib/modulos/fuente"
import { conexionesListaSchema, conexionDetalleSchema, type ConexionDetalleApi } from "@/lib/modulos/contratos-operacion"

/** Conserva las listas al paginar y descarta el contexto anterior usando el patrón de módulos. */
export function useOperacion<T>(permiso: string, sub: string | null, schema: z.ZodType<T>, consulta?: Consulta) {
  const auth = useAuth()
  const path = sub && auth.juntaId && auth.can(permiso) ? `/juntas/${auth.juntaId}${sub}` : null
  return useModulo({ path, identityKey: `${auth.identityKey}:${auth.juntaId}`, schema, consulta })
}

/** Valida la respuesta antes de publicar éxito e invalidar los recursos de la junta. */
export function useMutacionOperacion() {
  const ejecutar = useAccionJunta()
  return useCallback(<T,>(sub: string, method: "POST" | "PATCH", body: object, schema: z.ZodType<T>) => ejecutar({
    real: async base => schema.parse(await api(`${base}${sub}`, { method, body: jsonBody(body) })),
  }), [ejecutar])
}

// El cliente API normaliza una respuesta HTTP sin cuerpo a null.
export const sinContenidoSchema = z.null()

/** Los enlaces existentes identifican por código. Busca una coincidencia exacta entre las páginas. */
export function useConexionPorCodigo(codigo: string) {
  const auth = useAuth()
  const revision = useRevisionModulos()
  const [version, setVersion] = useState(0)
  const permitido = Boolean(auth.juntaId && auth.can("conexiones.ver"))
  const key = `${auth.identityKey}:${auth.juntaId}:${codigo}:${revision}:${version}`
  const [resultado, setResultado] = useState<{ key: string; data: ConexionDetalleApi | null; error: string | null; origen: "api" | "error" | "no-disponible" } | null>(null)
  useEffect(() => {
    if (!permitido) return
    const controller = new AbortController()
    async function cargar() {
      const base = `/juntas/${auth.juntaId}`
      let offset = 0
      do {
        const pagina = conexionesListaSchema.parse(await api(`${base}/conexiones?search=${encodeURIComponent(codigo)}&limit=100&offset=${offset}`, { signal: controller.signal }))
        if (controller.signal.aborted) return
        const conexion = pagina.items.find(item => item.codigo === codigo)
        if (conexion) {
          const data = conexionDetalleSchema.parse(await api(`${base}/conexiones/${conexion.conexionId}`, { signal: controller.signal }))
          if (!controller.signal.aborted) setResultado({ key, data, error: null, origen: "api" })
          return
        }
        offset += pagina.items.length
        if (!pagina.items.length || offset >= pagina.total) break
      } while (!controller.signal.aborted)
      throw new Error("La conexión no existe en esta junta")
    }
    void cargar().catch((error: unknown) => {
      if (!controller.signal.aborted) setResultado({ key, data: null, error: error instanceof Error ? error.message : "No se pudo cargar la conexión", origen: moduloAusente(error) ? "no-disponible" : "error" })
    })
    return () => controller.abort()
  }, [auth.juntaId, codigo, key, permitido])
  const vigente = resultado?.key === key ? resultado : null
  return {
    origen: permitido ? vigente?.origen ?? "cargando" as const : "sin-acceso" as const,
    data: vigente?.data ?? null, error: vigente?.error ?? null, reload: () => setVersion(value => value + 1)
  }
}
