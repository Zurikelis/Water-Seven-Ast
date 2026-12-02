export type Sector = {
  id: string
  nombre: string
  calles: number
  conexiones: number
  activo: boolean
}

export type Calle = {
  id: string
  nombre: string
  /** null = calle sin sector asignado */
  sectorId: string | null
  conexiones: number
  activa: boolean
}

export type TipoTarifa = {
  /** Código interno del tipo (p. ej. «TT_11ff…»): las listas de otros módulos lo traen en lugar del nombre. */
  codigo?: string
  requiereTerceraEdad?: boolean
  requiereCisterna?: boolean
  id: string
  nombre: string
  descripcion: string
  conexiones: number
  activo: boolean
}

export type Tarifa = {
  id: string
  tipoId: string
  monto: number
  /** fecha ISO (AAAA-MM-DD) */
  desde: string
  /** fecha ISO; null = tarifa vigente, sin fecha final */
  hasta: string | null
  /** una tarifa cancelada (cargada por error) no se usa para cobrar ni se puede editar */
  estado?: "activa" | "cancelada"
  motivoCancelacion?: string | null
}

/** Lo que el formulario de tarifa entrega al guardar: `hasta` solo se edita al corregir una existente. */
export type TarifaFormulario = { tipoId: string; monto: number; desde: string; hasta: string | null }

export const SIN_SECTOR = "sin-sector"

export const moneda = (monto: number) =>
  `L ${monto.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

export const fechaCorta = (iso: string) => {
  const [a, m, d] = iso.split("-")
  return `${d}/${m}/${a}`
}

/** Día anterior a una fecha ISO, en formato ISO */
export const diaAnterior = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() - 1)
  const dos = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`
}
