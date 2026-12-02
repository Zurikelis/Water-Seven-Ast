import { aCentavos, aDinero, centavosATexto, ENTEROS_SALDO, lempiras } from "@/lib/modulos/dinero"
import type { EstadoConciliacion, ItemHistorial, OrigenConciliacion } from "@/lib/modulos/contratos-conciliaciones"

/** Parámetros del asistente para rehacer una conciliación: mismo origen y periodo, con la versión que se reemplaza. */
export const enlaceRegenerar = (c: Pick<ItemHistorial, "conciliacionId" | "desde" | "hasta" | "origen">) => {
  const q = new URLSearchParams({ desde: c.desde, hasta: c.hasta, reemplaza: c.conciliacionId })
  if (c.origen.tipo === "cuenta") q.set("cuentaId", String(c.origen.cuentaId)); else q.set("banco", c.origen.banco)
  return `/finanzas/conciliacion/nueva?${q}`
}

export const textoOrigen = (o: OrigenConciliacion, cuentas: { cuentaId: number; nombre: string }[]) =>
  o.tipo === "banco" ? `Todas las cuentas de ${o.banco}` : cuentas.find((c) => c.cuentaId === o.cuentaId)?.nombre ?? `Cuenta ${o.cuentaId}`

export const etiquetaEstado: Record<EstadoConciliacion, string> = { vigente: "Vigente", desactualizada: "Desactualizada", reemplazada: "Reemplazada" }
export const varianteEstado = { vigente: "outline", desactualizada: "secondary", reemplazada: "secondary" } as const
export const dineroConciliacion = (valor: string | null | undefined) => valor == null ? "No disponible" : lempiras(valor)
export const diferenciaDinero = (real: string, libro: string) => centavosATexto(aCentavos(real) - aCentavos(libro))
export const hoyHonduras = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Tegucigalpa" }).format(new Date())
export const textoSaldoReal = (valor: string) => aDinero(valor, { negativo: true, enteros: ENTEROS_SALDO })

/** La caja no pertenece a un banco: la API entrega banco null y se muestra «Caja». */
export const bancoTexto = (banco: string | null) => banco ?? "Caja"
/**
 * Oculta cualquier número de cuenta (seis o más dígitos seguidos) dejando solo los últimos cuatro: «21000012341» → «•••• 2341».
 * El servidor entrega en `cuenta` el número o, si no lo hay, el nombre corto; el número completo no debe verse en ninguna pantalla ni archivo.
 */
export const cuentaEnmascarada = (texto: string) => texto.replace(/\d{6,}/g, (n) => `•••• ${n.slice(-4)}`)
export const cuentaTexto = (c: { banco: string | null; cuenta: string }) => `${bancoTexto(c.banco)} · ${cuentaEnmascarada(c.cuenta)}`

/** Resta un día a una fecha civil AAAA-MM-DD sin pasar por la zona horaria. */
export const diaAnterior = (fecha: string) => {
  const d = new Date(`${fecha}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

/**
 * Explica en lenguaje claro por qué un periodo no puede conciliarse. El servidor responde con un código corto
 * (hueco, traslape, movimientos_previos…); aquí se traduce y, si se conoce, se indica la fecha desde la que sí se puede.
 */
export function explicarMotivoPeriodo(
  motivo: string | null,
  datos: { desde: string; hasta: string; primerMovimiento?: string | null; siguienteDesde?: string | null },
  fecha: (valor: string) => string,
): string {
  const { desde, primerMovimiento, siguienteDesde } = datos
  switch (motivo) {
    case "movimientos_previos":
      return primerMovimiento
        ? `Esta cuenta aún no tiene ninguna conciliación y ya tiene movimientos desde el ${fecha(primerMovimiento)}. El primer cierre debe empezar en esa fecha, para que no queden movimientos fuera.`
        : `Esta cuenta aún no tiene ninguna conciliación y tiene movimientos anteriores al ${fecha(desde)}. El primer cierre debe empezar en su primer movimiento, para que no queden movimientos fuera.`
    case "hueco":
      return siguienteDesde
        ? `Entre la última conciliación y el ${fecha(desde)} hay días sin conciliar. La siguiente debe empezar el ${fecha(siguienteDesde)}.`
        : `Entre la última conciliación y el ${fecha(desde)} hay días sin conciliar.`
    case "traslape":
    case "traslape_reemplazo":
      return siguienteDesde
        ? `Ese periodo se cruza con una conciliación que ya existe. La siguiente debe empezar el ${fecha(siguienteDesde)}.`
        : "Ese periodo se cruza con una conciliación que ya existe."
    case "otro_origen":
      return "Ya hay una conciliación vigente que empieza ese día con otro origen (otra cuenta o un banco completo). Elige el mismo origen o cambia las fechas."
    case "reemplazo_incompleto":
      return "Para reemplazar una conciliación hay que mantener el mismo origen y el mismo periodo."
    case "cuenta_inactiva":
      return "Una de las cuentas del banco está inactiva."
    default:
      return motivo ? "El periodo no continúa la última conciliación de esta cuenta." : "El periodo no continúa la última conciliación."
  }
}
