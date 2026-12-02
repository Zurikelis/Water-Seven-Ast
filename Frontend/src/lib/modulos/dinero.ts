/** Dinero como texto decimal y centavos enteros (RULES §7.2). Sin dependencias: lo importan también las pruebas de Backend. */

/** «110.00» → «L 110.00»; «1234567.5» no llega: el contrato entrega siempre dos decimales. Sin aritmética con Number. */
export const lempiras = (valor: string) => {
  const negativo = valor.startsWith("-")
  const [enteros, decimales = "00"] = valor.replace("-", "").split(".")
  const miles = enteros.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return `${negativo ? "-" : ""}L ${miles}.${decimales.padEnd(2, "0").slice(0, 2)}`
}

/** Enteros que caben en las columnas del DBA: numeric(12,2) = 10 (montos, tarifas, costos) y numeric(14,2) = 12 (saldos de cuenta). */
export const ENTEROS_MONTO = 10
export const ENTEROS_SALDO = 12

/**
 * Texto decimal de un importe escrito por la persona («1500», «1,500.5», «12.30») o null si no es válido. Es la única regla de dinero
 * del Frontend. El punto es el decimal; la coma solo separa miles y en su sitio («1,500» sí; «150,50» no, porque se leería como 15 050
 * en vez de 150.50). Sin signo salvo `negativo`; hasta `enteros` cifras enteras y dos decimales.
 */
export const aDinero = (texto: string, { negativo = false, enteros = ENTEROS_MONTO }: { negativo?: boolean; enteros?: number } = {}) => {
  let limpio = texto.trim()
  const menos = negativo && limpio.startsWith("-")
  if (menos) limpio = limpio.slice(1)
  if (!/^\d+(\.\d{1,2})?$/.test(limpio) && !/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(limpio)) return null
  const [parteEntera, decimales = ""] = limpio.replace(/,/g, "").split(".")
  const entera = parteEntera.replace(/^0+(?=\d)/, "")
  if (entera.length > enteros) return null
  const valor = `${entera}.${decimales.padEnd(2, "0")}`
  return menos && valor !== "0.00" ? `-${valor}` : valor
}

/** Importe de dos decimales («110.00») → centavos enteros (11000), sin aritmética de coma flotante. */
export const aCentavos = (valor: string) => BigInt(valor.replace(".", ""))

/** Suma de importes en texto, en centavos enteros. */
export const sumarDinero = (valores: string[]) => valores.reduce((total, v) => total + aCentavos(v), 0n)

export const centavosATexto = (centavos: bigint) => {
  const abs = centavos < 0n ? -centavos : centavos
  return `${centavos < 0n ? "-" : ""}${abs / 100n}.${String(abs % 100n).padStart(2, "0")}`
}

/** Porcentaje de importes enteros; redondeo exacto y texto para presentación. */
export const porcentajeDinero = (parte: bigint, total: bigint, decimales = 0) => {
  if (total <= 0n) return "0"
  const escala = 10n ** BigInt(decimales)
  const redondeado = (parte * 100n * escala + total / 2n) / total
  if (decimales === 0) return String(redondeado)
  const fraccion = String(redondeado % escala).padStart(decimales, "0").replace(/0+$/, "")
  return `${redondeado / escala}${fraccion ? `.${fraccion}` : ""}`
}
