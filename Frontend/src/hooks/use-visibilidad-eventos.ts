import { useLayoutEffect, useMemo, useRef, useState } from "react"

/** Cuántos eventos caben en una celda del mes según su alto real; el resto se agrupa en «+N más». */
export function useVisibilidadEventos({ altoEvento, separacion }: { altoEvento: number; separacion: number }) {
  const contenidoRef = useRef<HTMLDivElement>(null)
  const [alto, setAlto] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = contenidoRef.current
    if (!el) return
    const medir = () => setAlto(el.clientHeight)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [])

  const visibles = useMemo(() => (total: number): number => {
    if (!alto) return total
    const maximo = Math.floor(alto / (altoEvento + separacion))
    if (total <= maximo) return total
    return maximo > 0 ? maximo - 1 : 0
  }, [alto, altoEvento, separacion])

  return { contenidoRef, visibles }
}
