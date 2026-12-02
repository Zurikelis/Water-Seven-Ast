const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

/** «2026-10-01» → «01/10/2026» (fecha civil: no pasa por Date, no hay conversión a UTC). */
export const fechaCorta = (iso: string) => {
  const [a, m, d] = iso.split("-")
  return `${d}/${m}/${a}`
}

/** «2026-10-01» → «oct 2026». */
export const periodoCorto = (iso: string) => {
  const [a, m] = iso.split("-")
  return `${MESES[Number(m) - 1]} ${a}`
}

const MESES_LARGOS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]

/** «2026-10-31» → «Octubre 2026» (fecha civil: no pasa por Date, no hay conversión a UTC). */
export const mesAnio = (iso: string) => {
  const [a, m] = iso.split("-")
  return `${MESES_LARGOS[Number(m) - 1]} ${a}`
}

/** Los últimos `n` periodos (primer día del mes), del más reciente al más antiguo, a partir de una fecha civil. */
export const ultimosPeriodos = (hoy: string, n: number) => {
  const [anio, mes] = hoy.split("-").map(Number)
  return Array.from({ length: n }, (_, i) => {
    const total = anio * 12 + (mes - 1) - i
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`
  })
}

/** Últimos `n` fines de mes ya cerrados (anteriores a `hoy`), del más reciente al más antiguo. */
export const finesDeMesCerrados = (hoy: string, n: number) => {
  const [anio, mes] = hoy.split("-").map(Number)
  return Array.from({ length: n + 1 }, (_, i) => {
    const total = anio * 12 + (mes - 1) - i
    const a = Math.floor(total / 12)
    const m = (total % 12) + 1
    const ultimoDia = new Date(Date.UTC(a, m, 0)).getUTCDate()
    return `${a}-${String(m).padStart(2, "0")}-${String(ultimoDia).padStart(2, "0")}`
  }).filter((fecha) => fecha < hoy).slice(0, n)
}

export * from "./dinero"

import { fechaHora12 } from "../hora-honduras"

const ZONA_JUNTA = "America/Tegucigalpa"
const partesLocales = (iso: string) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: ZONA_JUNTA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .format(new Date(iso))

/** Instante con zona → «AAAA-MM-DDTHH:mm» en la hora de la junta (valor de un campo `datetime-local`). */
export const instanteALocal = (iso: string) => partesLocales(iso).replace(" ", "T")

/** «AAAA-MM-DDTHH:mm» (hora de la junta, UTC−6 todo el año) → instante con zona. */
export const localAInstante = (local: string) => `${local}:00-06:00`

/** Instante con zona → «dd/mm/aaaa h:mm a. m.» (12 horas) en la hora de Honduras. */
export const fechaHora = (iso: string) => fechaHora12(iso)

/** Situación de una interrupción respecto de un instante `ahora` (milisegundos): finalizada, programada o en curso. */
export const situacionInterrupcion = (fechaInicio: string, fechaFin: string | null, ahora: number) =>
  fechaFin ? "Finalizada" : Date.parse(fechaInicio) > ahora ? "Programada" : "En curso"

/** El instante actual, con zona y a la hora de la junta (precisión de minutos). */
export const instanteAhora = () => localAInstante(instanteALocal(new Date().toISOString()))
