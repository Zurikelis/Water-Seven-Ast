import { z } from "zod"

/**
 * Validaciones de entrada compartidas (RULES §6.4: la validación del formulario es UX; el servidor decide). Cada función devuelve el mensaje
 * de error en español neutro o `null` si el dato es válido o aún no se escribió (un campo vacío lo reporta `required`, no esta capa).
 * Las reglas son las de Backend y del DBA: correo `z.email()` hasta 120, DNI de 13 dígitos, usuario `^[A-Za-z0-9_.-]{3,50}$`.
 */

/** Mismo esquema que Backend (`z.email()` de Zod 4 exige dominio con punto, a diferencia del `type="email"` del navegador, que acepta «a@b»). */
const correoSchema = z.string().trim().pipe(z.email().max(120))
export const PATRON_USUARIO = /^[A-Za-z0-9_.-]{3,50}$/
export const PATRON_DNI = /^\d{13}$/

export const errorCorreo = (texto: string) =>
  texto.trim() === "" || correoSchema.safeParse(texto).success ? null : "Escribe un correo válido, por ejemplo nombre@dominio.com."

export const errorDni = (texto: string) =>
  texto === "" || PATRON_DNI.test(texto) ? null : "El DNI tiene 13 dígitos, sin guiones ni espacios."

export const errorUsuario = (texto: string) =>
  texto.trim() === "" || PATRON_USUARIO.test(texto.trim()) ? null : "Usa de 3 a 50 caracteres: letras sin tilde, números, punto, guion o guion bajo."

/** Texto obligatorio: una cadena de solo espacios cuenta como vacía (el servidor la rechaza al recortarla). */
export const esTextoVacio = (texto: string) => texto.trim() === ""

/**
 * Teléfono de Honduras: 8 dígitos que empiezan con 2 (fijos) o con 3, 7, 8 o 9 (celulares), con guion o espacio opcional después de los
 * 4 primeros y prefijo de país 504 opcional (sin el «+» al mostrarlo, decisión del responsable). Se guarda normalizado como `9999-9999`.
 */
export const PATRON_TELEFONO = /^(?:\+?504[\s-]?)?([23789]\d{3})[\s-]?(\d{4})$/

export const errorTelefono = (texto: string) =>
  texto.trim() === "" || PATRON_TELEFONO.test(texto.trim()) ? null : "Escribe un teléfono de Honduras de 8 dígitos que empiece con 2, 3, 7, 8 o 9, por ejemplo 9999-9999."

/** `+504 9999 9999`, `99999999` o `9999-9999` → `9999-9999`; un texto que no es teléfono se devuelve recortado (lo señala `errorTelefono`). */
export const normalizarTelefono = (texto: string) => {
  const m = PATRON_TELEFONO.exec(texto.trim())
  return m ? `${m[1]}-${m[2]}` : texto.trim()
}

/** Filtros de tecleo: quitan lo que no puede ir en el campo (también al pegar). Los mensajes de error siguen señalando lo demás. */
export const soloDigitos = (texto: string) => texto.replace(/\D/g, "")
/** Dinero: dígitos, punto y coma; el signo «-» solo al inicio y solo si `negativo`. */
export const soloDinero = (texto: string, negativo = false) => {
  const limpio = texto.replace(/[^\d.,]/g, "")
  return negativo && texto.trimStart().startsWith("-") ? `-${limpio}` : limpio
}
/** Teléfono: dígitos, «+», espacio y guion. */
export const soloTelefono = (texto: string) => texto.replace(/[^\d+\s-]/g, "")

/** «Desde» posterior a «hasta» (fechas AAAA-MM-DD; vacío no cuenta): el servidor lo rechaza, así que se avisa junto al filtro. */
export const rangoInvertido = (desde: string, hasta: string) => desde !== "" && hasta !== "" && desde > hasta
export const MENSAJE_RANGO = "La fecha «desde» no puede ser posterior a «hasta»."
