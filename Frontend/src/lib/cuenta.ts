import { aDinero } from "@/lib/modulos/dinero"

/** Importe positivo escrito como texto, con la regla única de dinero (`aDinero`); sin convertirlo a Number ni calcular. */
export function normalizarImporte(value: string): string | null {
  const importe = aDinero(value)
  return importe !== null && /[1-9]/.test(importe) ? importe : null
}
