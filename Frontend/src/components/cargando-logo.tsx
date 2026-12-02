import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Carga con el logo de Water Seven, sin texto visible: los contornos de la «7» se dibujan, se rellenan, se mantienen y se
 * desvanecen, y el ciclo se repite mientras dura la carga. Usa los colores del tema (`bg-background`, `text-foreground`).
 *
 * Ciclo de 2 800 ms (ritmo del diseño original, a la mitad): dibujo del contorno 0–1 325 ms (la segunda forma entra 45 ms
 * después), relleno 1 550–1 900 ms, logo completo hasta 2 500 ms y desvanecido 2 500–2 800 ms. Con «reducir movimiento» se
 * muestra el logo ya relleno y quieto. Se pausa con la pestaña oculta. Para lectores de pantalla anuncia «Cargando».
 */
const CICLO = 2800
const DIBUJO = 1325
const ENTRADA = [0, 45]
const RELLENO_INICIO = 1550
const RELLENO = 350
const FIN_MANTENER = 2500
const DESVANECER = 300

/** Las dos formas de la «7» de `LogoWater7`, ya con sus transformaciones aplicadas (un solo sistema de coordenadas). */
const FORMAS = [
  "M666.7 99.9L531.2 273.7L118.7 273.3L273.5 100Z",
  "M176.4 737.2L413.1 737.2L754.9 273.3L530.9 273.5Z",
]
const GROSOR = 15

const suave = (v: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, v)))

export function CargandoLogo({ className, nombre = "la página" }: { className?: string; nombre?: string }) {
  const contornos = React.useRef<(SVGPathElement | null)[]>([])
  const rellenos = React.useRef<SVGGElement | null>(null)
  const trazos = React.useRef<SVGGElement | null>(null)
  const logo = React.useRef<SVGSVGElement | null>(null)

  React.useLayoutEffect(() => {
    const largos = contornos.current.map((c) => c?.getTotalLength() ?? 0)
    contornos.current.forEach((c, i) => { if (c) c.style.strokeDasharray = String(largos[i]) })
    const pintar = (t: number) => {
      contornos.current.forEach((c, i) => { if (c) c.style.strokeDashoffset = String(largos[i] * (1 - suave((t - ENTRADA[i]!) / DIBUJO))) })
      const lleno = suave((t - RELLENO_INICIO) / RELLENO)
      if (rellenos.current) rellenos.current.style.opacity = String(lleno)
      if (trazos.current) trazos.current.style.opacity = String(1 - lleno)
      if (logo.current) logo.current.style.opacity = String(t > FIN_MANTENER ? 1 - suave((t - FIN_MANTENER) / DESVANECER) : 1)
    }
    const consulta = window.matchMedia("(prefers-reduced-motion: reduce)")
    let cuadro = 0
    let ultimo: number | null = null
    let transcurrido = 0
    const bucle = (ahora: number) => {
      if (ultimo !== null) transcurrido += ahora - ultimo
      ultimo = ahora
      pintar(transcurrido % CICLO)
      cuadro = requestAnimationFrame(bucle)
    }
    const detener = () => { cancelAnimationFrame(cuadro); ultimo = null }
    const iniciar = () => { detener(); if (!consulta.matches && document.visibilityState === "visible") cuadro = requestAnimationFrame(bucle) }
    const alCambiar = () => { if (consulta.matches) { detener(); pintar(FIN_MANTENER - 1) } else { transcurrido = 0; iniciar() } }
    if (consulta.matches) pintar(FIN_MANTENER - 1); else { pintar(0); iniciar() }
    consulta.addEventListener("change", alCambiar)
    document.addEventListener("visibilitychange", iniciar)
    return () => { detener(); consulta.removeEventListener("change", alCambiar); document.removeEventListener("visibilitychange", iniciar) }
  }, [])

  return (
    <div role="status" aria-busy="true" className={cn("flex min-h-svh items-center justify-center bg-background text-foreground", className)}>
      <span className="sr-only">Cargando {nombre}…</span>
      <svg ref={logo} viewBox="104 84 666 668" aria-hidden="true" focusable="false" className="h-auto w-[clamp(4.5rem,18vw,7rem)] overflow-visible">
        <g ref={rellenos} fill="currentColor" style={{ opacity: 0 }}>
          {FORMAS.map((d) => <path key={d} d={d} />)}
        </g>
        <g ref={trazos} fill="none" stroke="currentColor" strokeWidth={GROSOR} strokeLinecap="round" strokeLinejoin="round">
          {FORMAS.map((d, i) => <path key={d} ref={(nodo) => { contornos.current[i] = nodo }} d={d} />)}
        </g>
      </svg>
    </div>
  )
}
