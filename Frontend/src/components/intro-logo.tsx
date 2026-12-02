import * as React from "react"

import { CargandoLogo } from "@/components/cargando-logo"

/**
 * Entrada de la página de inicio: el logo animado a pantalla completa, solo la primera vez que se abre el sitio en la
 * sesión del navegador. Se queda lo justo para ver el dibujo y el relleno (mínimo 1,9 s) y se quita sola cuando la página
 * terminó de cargar (con un tope de 6 s por si algún recurso tarda). No aparece con «reducir movimiento».
 */
const CLAVE = "water7.intro"
const MINIMO_MS = 1900
const TOPE_MS = 6000
const SALIDA_MS = 300

function debeMostrar() {
  try {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false
    return sessionStorage.getItem(CLAVE) === null
  } catch {
    return false
  }
}

export function IntroLogo() {
  const [fase, setFase] = React.useState<"visible" | "saliendo" | "oculto">(() => (debeMostrar() ? "visible" : "oculto"))

  React.useEffect(() => {
    if (fase !== "visible") return
    try { sessionStorage.setItem(CLAVE, "1") } catch { /* Sin almacenamiento: la entrada puede repetirse. */ }
    let minimo = false
    let cargada = document.readyState === "complete"
    const salir = () => setFase("saliendo")
    const revisar = () => { if (minimo && cargada) salir() }
    const alCargar = () => { cargada = true; revisar() }
    const temporizadorMinimo = window.setTimeout(() => { minimo = true; revisar() }, MINIMO_MS)
    const temporizadorTope = window.setTimeout(salir, TOPE_MS)
    if (!cargada) window.addEventListener("load", alCargar)
    return () => { window.clearTimeout(temporizadorMinimo); window.clearTimeout(temporizadorTope); window.removeEventListener("load", alCargar) }
  }, [fase])

  React.useEffect(() => {
    if (fase !== "saliendo") return
    const temporizador = window.setTimeout(() => setFase("oculto"), SALIDA_MS)
    return () => window.clearTimeout(temporizador)
  }, [fase])

  if (fase === "oculto") return null
  return <CargandoLogo nombre="el sitio" className={`fixed inset-0 z-100 transition-opacity duration-300 ${fase === "saliendo" ? "opacity-0" : "opacity-100"}`} />
}
