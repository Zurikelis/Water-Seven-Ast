import { format } from "date-fns"
import { es } from "date-fns/locale"

/**
 * Hora de Honduras (America/Tegucigalpa, UTC−6 todo el año) en formato de 12 horas.
 * Los instantes con zona que entrega la API se convierten a esta zona al mostrarse; las horas civiles
 * (turnos, vigencias) ya vienen en hora de la junta y solo cambian de formato. Los campos
 * `<input type="time">` y la API siguen usando «HH:mm» de 24 horas.
 */
export const ZONA_HONDURAS = "America/Tegucigalpa"

const formateador = new Intl.DateTimeFormat("en-US", { timeZone: ZONA_HONDURAS, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })

const dos = (n: number) => String(n).padStart(2, "0")

/** Instante → fecha cuyo reloj de pared (año, mes, día, hora…) es el de Honduras. Úsese solo para mostrar o comparar, nunca para enviar a la API. */
export function aRelojHonduras(instante: Date | string | number = Date.now()): Date {
  const partes = Object.fromEntries(formateador.formatToParts(new Date(instante)).map((p) => [p.type, Number(p.value)]))
  return new Date(partes.year, partes.month - 1, partes.day, partes.hour, partes.minute, partes.second)
}

/** Reloj de pared de Honduras en este momento. */
export const ahoraHonduras = () => aRelojHonduras()

/** Fecha de hoy en Honduras, «AAAA-MM-DD». */
export const hoyHonduras = () => format(ahoraHonduras(), "yyyy-MM-dd")

/** ¿Es `dia` (fecha de reloj de pared) el día de hoy en Honduras? */
export const esHoy = (dia: Date) => format(dia, "yyyy-MM-dd") === hoyHonduras()

/** 18, 5 → «6:05 p. m.» */
export const hora12 = (hora: number, minuto: number) => `${hora % 12 || 12}:${dos(minuto)} ${hora < 12 ? "a. m." : "p. m."}`

/** 6, 0 → «6 a. m.»; 18, 30 → «6:30 p. m.» (para espacios reducidos). */
export const hora12Compacta = (hora: number, minuto: number) => (minuto === 0 ? `${hora % 12 || 12} ${hora < 12 ? "a. m." : "p. m."}` : hora12(hora, minuto))

/** «06:00» o «18:30:00» (hora civil de la junta) → «6:00 a. m.» / «6:30 p. m.». */
export function hora12Texto(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number)
  return Number.isFinite(h) && Number.isFinite(m) ? hora12(h, m) : hhmm
}

/** Instante con zona → «13/11/2026 9:15 a. m.» en hora de Honduras. */
export function fechaHora12(instante: Date | string): string {
  const d = aRelojHonduras(instante)
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} ${hora12(d.getHours(), d.getMinutes())}`
}

/** Instante con zona → «13 de noviembre de 2026, 9:15 a. m.» en hora de Honduras. */
export function fechaHoraLarga12(instante: Date | string): string {
  const d = aRelojHonduras(instante)
  return `${format(d, "d 'de' MMMM 'de' yyyy", { locale: es })}, ${hora12(d.getHours(), d.getMinutes())}`
}
