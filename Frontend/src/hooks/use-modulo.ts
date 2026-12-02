import { useCallback, useEffect, useMemo, useState } from "react"
import type { z } from "zod"

import { useAuth } from "@/components/auth-provider"
import { api } from "@/lib/api"
import {
  conQuery, invalidarModulos, moduloAusente, useRevisionModulos, type Consulta,
} from "@/lib/modulos/fuente"

type Origen = "api" | "no-disponible" | "error"
type Resultado<T> = { key: string; origen: Origen; data: T | null; error: string | null }


/**
 * Lee un módulo del backend validando la respuesta con su esquema (contrato v1).
 * Si la ruta aún no existe informa «no disponible». Los demás errores se muestran con reintento.
 * Al cambiar filtros o de página conserva la lista anterior (`actualizando`); al cambiar de junta o de cuenta la descarta (V14).
 */
export function useModulo<T>({ path, consulta, identityKey, schema }: {
  path: string | null
  consulta?: Consulta
  identityKey: string
  schema: z.ZodType<T>
}) {
  const revision = useRevisionModulos()
  const consultaKey = JSON.stringify(consulta ?? {})
  const consultaVigente = useMemo(() => JSON.parse(consultaKey) as Consulta, [consultaKey])
  const url = path === null ? null : conQuery(path, consultaVigente)
  const [version, setVersion] = useState(0)
  const key = `${identityKey}:${url}:${version}:${revision}`
  const [resultado, setResultado] = useState<Resultado<T>>({ key: "", origen: "api", data: null, error: null })
  const [ultimo, setUltimo] = useState<{ identityKey: string; data: T } | null>(null)
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    api<unknown>(url, { signal: controller.signal })
      .then((crudo) => {
        if (controller.signal.aborted) return
        const valido = schema.safeParse(crudo)
        if (valido.success) {
          setResultado({ key, origen: "api", data: valido.data, error: null })
          setUltimo({ identityKey, data: valido.data })
        } else {
          setResultado({ key, origen: "error", data: null, error: "No se pudo mostrar la información. Inténtalo de nuevo; si sigue igual, avisa al equipo de soporte." })
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        if (moduloAusente(error)) {
          setResultado({ key, origen: "no-disponible", data: null, error: null })
        } else {
          setResultado({ key, origen: "error", data: null, error: error instanceof Error ? error.message : "Error inesperado" })
        }
      })
    return () => controller.abort()
  }, [url, key, schema, identityKey])
  const reload = useCallback(() => setVersion((actual) => actual + 1), [])
  const vigente = url === null ? null : resultado.key === key ? resultado : undefined
  const previo = ultimo && ultimo.identityKey === identityKey ? ultimo.data : null
  const enCurso = url !== null && vigente === undefined
  const origen: Origen | "cargando" | "sin-acceso" = url === null ? "sin-acceso" : vigente ? vigente.origen : previo ? "api" : "cargando"
  return {
    origen,
    cargando: origen === "cargando",
    /** Hay una lista anterior en pantalla mientras llega la nueva. */
    actualizando: enCurso && previo !== null,
    error: vigente?.error ?? null,
    data: vigente?.data ?? (enCurso ? previo : null),
    reload,
  }
}

/** Atajo para recursos de la junta activa: `/juntas/:juntaId{sub}` si la cuenta tiene el permiso. */
export function useModuloJunta<T>({ permiso, sub, consulta, schema }: {
  permiso: string
  sub: string
  consulta?: Consulta
  schema: z.ZodType<T>
}) {
  const auth = useAuth()
  const path = auth.juntaId && auth.can(permiso) ? `/juntas/${auth.juntaId}${sub}` : null
  return useModulo({ path, consulta, identityKey: `${auth.identityKey}:${auth.juntaId}`, schema })
}

/** Una escritura espera persistencia antes de refrescar las listas. */
export function useAccionJunta() {
  const auth = useAuth()
  return useCallback(async <R,>(opciones: {
    real: (base: string) => Promise<R>
  }): Promise<R> => {
    if (!auth.juntaId) throw new Error("Selecciona una junta")
    const resultado = await opciones.real(`/juntas/${auth.juntaId}`)
    invalidarModulos()
    return resultado
  }, [auth.juntaId])
}
