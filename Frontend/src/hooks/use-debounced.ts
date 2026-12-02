import { useEffect, useState } from "react"

/** Valor que se actualiza `ms` milisegundos después del último cambio (para no consultar en cada tecla). */
export function useDebounced<T>(valor: T, ms = 300) {
  const [estable, setEstable] = useState(valor)
  useEffect(() => {
    const id = setTimeout(() => setEstable(valor), ms)
    return () => clearTimeout(id)
  }, [valor, ms])
  return estable
}
