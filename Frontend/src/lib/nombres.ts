/** Nombre sin distinguir mayúsculas, acentos ni espacios repetidos, para comparar si dos nombres son el mismo. */
export const normalizarNombre = (texto: string) =>
  texto.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").toLowerCase()

/** ¿Ya hay otro elemento con ese nombre? `excluirId` deja fuera al que se está editando. */
export const nombreRepetido = <T extends { id: string }>(lista: T[], nombre: string, nombreDe: (item: T) => string, excluirId?: string) =>
  nombre.trim() !== "" && lista.some((x) => x.id !== excluirId && normalizarNombre(nombreDe(x)) === normalizarNombre(nombre))
