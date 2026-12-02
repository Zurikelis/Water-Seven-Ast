import { motion, useReducedMotion, type Variants } from "motion/react"
import { useState, useSyncExternalStore } from "react"

import { cn } from "@/lib/utils"

type MizuAnimadoProps = {
  estado: "reposo" | "pensando" | "alegre" | "confundido"
  tamano: "sm" | "lg"
  className?: string
}

const PREFERENCIA_MOVIMIENTO = "(prefers-reduced-motion: reduce)"

function suscribirMovimiento(notificar: () => void) {
  const preferencia = window.matchMedia(PREFERENCIA_MOVIMIENTO)
  preferencia.addEventListener("change", notificar)
  return () => preferencia.removeEventListener("change", notificar)
}

const leerMovimiento = () => window.matchMedia(PREFERENCIA_MOVIMIENTO).matches

const movimientos: Variants = {
  fijo: { y: 0, scale: 1, rotate: 0, transition: { duration: 0 } },
  reposo: {
    y: [0, "-4%", 0],
    scale: [1, 1.035, 1],
    rotate: 0,
    transition: { duration: 3.8, ease: "easeInOut", repeat: Infinity },
  },
  pensando: {
    y: [0, "-9%", 0],
    scale: [1, 1.025, 1],
    rotate: 0,
    transition: { duration: 0.85, ease: "easeInOut", repeat: Infinity },
  },
  alegre: {
    y: [0, "-15%", 0],
    scale: [1, 1.04, 1],
    rotate: [0, -7, 0],
    transition: { duration: 0.62, ease: "easeInOut" },
  },
  confundido: {
    y: 0,
    scale: 1,
    rotate: [0, -9, 7, 0],
    transition: { duration: 0.7, ease: "easeInOut" },
  },
}

export function MizuAnimado({ estado, tamano, className }: MizuAnimadoProps) {
  const movimientoReducido = useReducedMotion()
  // La versión instalada de Motion captura la preferencia al montar.
  const reducirMovimiento = useSyncExternalStore(suscribirMovimiento, leerMovimiento, () => null) ?? movimientoReducido
  const grande = tamano === "lg"

  return (
    <div className={cn("pointer-events-none relative isolate shrink-0", grande ? "size-36" : "size-9", className)} aria-hidden={grande ? undefined : true}>
      <div aria-hidden="true" className={cn(
        "absolute overflow-hidden rounded-full",
        grande ? "inset-x-1 inset-y-2 bg-linear-to-b from-primary to-primary/60 ring-1 ring-primary/25" : "inset-0 bg-primary/25",
      )}>
        {grande && <>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_32%_22%,var(--color-primary-foreground),transparent_58%)] opacity-25" />
          <svg viewBox="0 0 144 42" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-1/3 w-full" focusable="false">
            <motion.g
              initial={{ x: 0 }}
              animate={reducirMovimiento ? { x: 0, transition: { duration: 0 } } : { x: [0, -72], transition: { duration: 5.8, ease: "linear", repeat: Infinity } }}
            >
              <path fill="currentColor" className="text-primary-foreground/30" d="M0 12q18-12 36 0t36 0t36 0t36 0t36 0t36 0v30H0Z" />
              <path fill="currentColor" className="text-primary/65" d="M0 25q18 10 36 0t36 0t36 0t36 0t36 0t36 0v17H0Z" />
            </motion.g>
          </svg>
        </>}
      </div>
      <Castor key={estado} estado={estado} grande={grande} reducirMovimiento={Boolean(reducirMovimiento)} />
    </div>
  )
}

function Castor({ estado, grande, reducirMovimiento }: {
  estado: MizuAnimadoProps["estado"]
  grande: boolean
  reducirMovimiento: boolean
}) {
  const [terminoReaccion, setTerminoReaccion] = useState(false)
  const estadoActual = terminoReaccion ? "reposo" : estado

  return (
    <>
      <motion.img
        src="/asistente-ia.png"
        alt={grande ? "Mizu, asistente IA" : ""}
        className={cn("absolute aspect-square object-contain", grande ? "inset-x-0 -top-2 w-full" : "inset-0 size-full")}
        initial="fijo"
        animate={reducirMovimiento ? "fijo" : estadoActual}
        variants={movimientos}
        onAnimationComplete={(animacion) => {
          if (animacion === "alegre" || animacion === "confundido") setTerminoReaccion(true)
        }}
      />
      {estadoActual === "pensando" && !reducirMovimiento && (
        <div aria-hidden="true" className={cn("absolute bottom-1/2 left-3/4 flex items-end gap-px", grande && "gap-1")}>
          {[0, 0.24, 0.48].map((delay) => (
            <motion.span
              key={delay}
              className={cn("rounded-full border border-primary bg-primary-foreground/80", grande ? "size-3" : "size-1.5")}
              initial={{ y: 0, opacity: 0 }}
              animate={{ y: [0, grande ? -36 : -12], opacity: [0, 1, 0] }}
              transition={{ duration: 1.2, delay, repeat: Infinity }}
            />
          ))}
        </div>
      )}
    </>
  )
}
