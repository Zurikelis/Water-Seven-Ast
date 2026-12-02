import { useCallback, useEffect, useState } from "react"
import { api } from "@/lib/api"

export function useApiResource<T>(path: string | null, identityKey: string) {
  const [version, setVersion] = useState(0)
  const key = `${identityKey}:${path}:${version}`
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null; loading: boolean }>({ key: "", data: null, error: null, loading: true })
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    api<T>(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setResult({ key, data, error: null, loading: false })
    }).catch((error: Error) => {
      if (!controller.signal.aborted) setResult({ key, data: null, error: error.message, loading: false })
    })
    return () => controller.abort()
  }, [path, key])
  const reload = useCallback(() => setVersion((current) => current + 1), [])
  if (!path) return { data: null, error: null, loading: false, reload }
  return { ...(result.key === key ? result : { data: null, error: null, loading: true }), reload }
}
