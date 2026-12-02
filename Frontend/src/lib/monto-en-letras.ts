const UNIDADES = [
  "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince",
  "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco",
  "veintiséis", "veintisiete", "veintiocho", "veintinueve",
]
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"]
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"]

/** 1–999 en letras. */
function menorQueMil(n: number): string {
  if (n === 100) return "cien"
  const centenas = Math.floor(n / 100)
  const resto = n % 100
  const partes: string[] = []
  if (centenas) partes.push(CENTENAS[centenas]!)
  if (resto) {
    if (resto < 30) partes.push(UNIDADES[resto]!)
    else {
      const unidad = resto % 10
      partes.push(unidad ? `${DECENAS[Math.floor(resto / 10)]} y ${UNIDADES[unidad]}` : DECENAS[Math.floor(resto / 10)]!)
    }
  }
  return partes.join(" ")
}

/** «uno» → «un» y «veintiuno» → «veintiún» cuando va antes de un sustantivo (mil, millones, lempiras). */
function apocopar(texto: string): string {
  if (texto.endsWith("veintiuno")) return `${texto.slice(0, -3)}ún`
  return texto.replace(/uno$/, "un")
}

/** Entero de 0 a 999 999 999 en letras. */
function enteroEnLetras(n: number): string {
  if (n === 0) return "cero"
  const millones = Math.floor(n / 1_000_000)
  const miles = Math.floor((n % 1_000_000) / 1000)
  const resto = n % 1000
  const partes: string[] = []
  if (millones) partes.push(millones === 1 ? "un millón" : `${apocopar(menorQueMil(millones))} millones`)
  if (miles) partes.push(miles === 1 ? "mil" : `${apocopar(menorQueMil(miles))} mil`)
  if (resto) partes.push(menorQueMil(resto))
  return partes.join(" ")
}

/**
 * Importe en lempiras escrito con letras, como en los recibos contables: «Cuatrocientos lempiras con 00/100».
 * Recibe el texto con dos decimales («1234.50»), nunca un `number`, para no operar dinero con coma flotante.
 */
export function montoEnLetras(monto: string): string {
  const coincide = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(monto.trim())
  if (!coincide) return ""
  const entero = Number(coincide[1])
  const centavos = (coincide[2] ?? "0").padEnd(2, "0")
  const letras = apocopar(enteroEnLetras(entero))
  const moneda = entero === 1 ? "lempira" : entero !== 0 && entero % 1_000_000 === 0 ? "de lempiras" : "lempiras"
  const texto = `${letras} ${moneda} con ${centavos}/100`
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}
