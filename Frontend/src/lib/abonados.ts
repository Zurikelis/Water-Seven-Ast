/**
 * DNI parcialmente oculto, con el mismo formato en todas las pantallas (igual que `maskDni` del servidor): se ven los 4
 * primeros dígitos (`0801-••••-•••••`); con 4 o menos se oculta todo. Si el servidor ya lo envió enmascarado, se deja igual.
 */
export const enmascararDni = (dni: string | null | undefined) => {
  if (!dni) return "—"
  if (dni.includes("•")) return dni
  return dni.length <= 4 ? "•".repeat(dni.length) : `${dni.slice(0, 4)}-••••-•••••`
}

/** Teléfono parcialmente oculto: solo se ven los 2 últimos dígitos */
export const enmascararTelefono = (telefono: string) =>
  telefono ? `••••-••${telefono.slice(-2)}` : "—"

export const iniciales = (nombre: string) =>
  nombre
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
