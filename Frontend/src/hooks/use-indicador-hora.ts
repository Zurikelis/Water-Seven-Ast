import { useEffect, useState } from "react"
import { endOfWeek, isSameDay, isWithinInterval, startOfWeek } from "date-fns"

import { ahoraHonduras } from "@/lib/hora-honduras"

/** Posición (en %) de la línea de «ahora» en la cuadrícula de horas y si debe mostrarse. */
export function useIndicadorHora(fecha: Date, vista: "dia" | "semana", horaInicio = 0, horaFin = 24) {
  const [estado, setEstado] = useState({ posicion: 0, visible: false })
  const marca = fecha.getTime()

  useEffect(() => {
    const calcular = () => {
      const ahora = ahoraHonduras()
      const minutos = (ahora.getHours() - horaInicio) * 60 + ahora.getMinutes()
      const posicion = (minutos / ((horaFin - horaInicio) * 60)) * 100
      const base = new Date(marca)
      const visible = vista === "dia" ? isSameDay(ahora, base) : isWithinInterval(ahora, { start: startOfWeek(base, { weekStartsOn: 1 }), end: endOfWeek(base, { weekStartsOn: 1 }) })
      setEstado({ posicion, visible })
    }
    calcular()
    const intervalo = setInterval(calcular, 60000)
    return () => clearInterval(intervalo)
  }, [marca, vista, horaInicio, horaFin])

  return { posicion: estado.posicion, visible: estado.visible }
}
