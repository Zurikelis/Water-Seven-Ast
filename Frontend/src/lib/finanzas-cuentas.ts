import type { Cuenta } from "@/lib/modulos/contratos"
import { ETIQUETA_TIPO_CUENTA } from "@/lib/modulos/etiquetas"

type DatosCuenta = Pick<Cuenta, "alias" | "banco" | "tipo" | "numeroCuenta">

/** Nombre con el que se reconoce una cuenta: su nombre corto, o el banco, o su tipo. */
export const nombreDeCuenta = (c: DatosCuenta) => c.alias?.trim() || c.banco?.trim() || ETIQUETA_TIPO_CUENTA[c.tipo]

/** Solo los últimos cuatro dígitos: el número completo nunca se muestra. */
export const numeroEnmascarado = (numero: string | null) => (numero ? `•••• ${numero.slice(-4)}` : null)

/** Tipo y últimos cuatro dígitos («Corriente · •••• 1234»): distingue dos cuentas con el mismo nombre. */
export const detalleDeCuenta = (c: DatosCuenta) => [ETIQUETA_TIPO_CUENTA[c.tipo], numeroEnmascarado(c.numeroCuenta)].filter(Boolean).join(" · ")

/** Nombre, tipo y últimos cuatro dígitos en una sola línea, para listas desplegables. */
export const etiquetaDeCuenta = (c: DatosCuenta) => `${nombreDeCuenta(c)} · ${detalleDeCuenta(c)}`

export { normalizarNombre } from "@/lib/nombres"
