import * as React from "react"

/**
 * Indica si el texto de un elemento queda cortado por falta de espacio («…»). Se vuelve a medir al cambiar el texto
 * y al cambiar el ancho disponible. Devuelve la referencia que se pone en el elemento y si está cortado.
 */
export function useCortado<T extends HTMLElement>(texto: string | undefined) {
  const [nodo, setNodo] = React.useState<T | null>(null)
  const [cortado, setCortado] = React.useState(false)
  React.useLayoutEffect(() => {
    if (!nodo) return
    const medir = () => setCortado(nodo.scrollWidth > nodo.clientWidth + 1)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(nodo)
    return () => observador.disconnect()
  }, [nodo, texto])
  return [setNodo, cortado] as const
}
