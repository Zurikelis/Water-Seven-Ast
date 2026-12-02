import { api, apiBlob } from "@/lib/api"

/**
 * Firma o sello de la junta para los recibos: una imagen PNG por junta, guardada en el servidor (el mismo sello en cualquier
 * equipo). Aquí viven la validación previa en el navegador (para dar el motivo al elegir el archivo; el servidor la repite),
 * las llamadas al API y el estado compartido entre el recibo, «Recibos emitidos» y el modal de carga.
 * La copia que antes se guardaba en este navegador (`localStorage`) solo se lee para ofrecer subirla al servidor.
 */
export const MAX_BYTES_SELLO = 1_048_576
/** Lado mayor tras reducir la imagen: basta para el recibo y mantiene pequeño lo que se sube. */
const MAX_LADO = 800
const FIRMA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Error con un mensaje que se puede mostrar tal cual a la persona. */
export class ErrorSello extends Error {}

export type SelloPreparado = { blob: Blob; vista: string }

/**
 * Valida y prepara la imagen: debe ser un PNG de verdad (se revisa la firma del archivo, no solo la extensión),
 * pesar hasta 1 MB y estar SIN FONDO: esquinas transparentes y buena parte de la imagen transparente. Devuelve un
 * PNG reducido (con su transparencia, RGBA de 8 bits) listo para subir y su vista previa en formato `data:`.
 */
export async function prepararSello(archivo: File): Promise<SelloPreparado> {
  if (archivo.type !== "image/png") throw new ErrorSello("El archivo debe ser una imagen PNG.")
  if (archivo.size > MAX_BYTES_SELLO) throw new ErrorSello("La imagen pesa más de 1 MB. Usa una más liviana.")
  const cabecera = new Uint8Array(await archivo.slice(0, 8).arrayBuffer())
  if (cabecera.length < 8 || FIRMA_PNG.some((byte, i) => cabecera[i] !== byte)) throw new ErrorSello("El archivo no es un PNG válido.")

  let mapa: ImageBitmap
  try { mapa = await createImageBitmap(archivo) } catch { throw new ErrorSello("No se pudo leer la imagen. Prueba con otro PNG.") }
  const escala = Math.min(1, MAX_LADO / Math.max(mapa.width, mapa.height))
  const ancho = Math.max(1, Math.round(mapa.width * escala))
  const alto = Math.max(1, Math.round(mapa.height * escala))
  const lienzo = document.createElement("canvas")
  lienzo.width = ancho
  lienzo.height = alto
  const ctx = lienzo.getContext("2d", { willReadFrequently: true })
  if (!ctx) throw new ErrorSello("Este navegador no puede procesar la imagen.")
  ctx.drawImage(mapa, 0, 0, ancho, alto)
  mapa.close()

  const { data } = ctx.getImageData(0, 0, ancho, alto)
  let transparentes = 0
  let visibles = 0
  for (let i = 3; i < data.length; i += 4) {
    if (data[i]! < 10) transparentes++
    else if (data[i]! >= 128) visibles++
  }
  const total = ancho * alto
  const alfaEn = (x: number, y: number) => data[(y * ancho + x) * 4 + 3]!
  const esquinasLibres = [alfaEn(0, 0), alfaEn(ancho - 1, 0), alfaEn(0, alto - 1), alfaEn(ancho - 1, alto - 1)].every((a) => a < 10)
  if (!esquinasLibres || transparentes / total < 0.1) throw new ErrorSello("La imagen tiene fondo. Carga un PNG sin fondo (transparente).")
  if (visibles / total < 0.002) throw new ErrorSello("La imagen está vacía: no se ve ninguna firma ni sello.")
  const blob = await new Promise<Blob | null>((resolve) => lienzo.toBlob(resolve, "image/png"))
  if (!blob) throw new ErrorSello("Este navegador no pudo preparar la imagen.")
  if (blob.size > MAX_BYTES_SELLO) throw new ErrorSello("La imagen pesa más de 1 MB. Usa una más liviana.")
  return { blob, vista: lienzo.toDataURL("image/png") }
}

/* ------------------------------------------------------------------ servidor */

export type DatosSello = { existe: true; actualizadaEn: string; ancho: number; alto: number; tamanoBytes: number } | { existe: false }
export type EstadoSello = {
  juntaId: number | null
  cargando: boolean
  /** Mensaje del servidor si no se pudo consultar el sello. */
  error: string | null
  existe: boolean
  /** Dirección local (`blob:`) de la imagen, para mostrarla y dibujarla en el recibo sin contaminar el lienzo. */
  url: string | null
}

const VACIO: EstadoSello = { juntaId: null, cargando: false, error: null, existe: false, url: null }
let estado: EstadoSello = VACIO
let consulta = 0
const oyentes = new Set<() => void>()

function publicar(siguiente: EstadoSello) {
  if (estado.url && estado.url !== siguiente.url) URL.revokeObjectURL(estado.url)
  estado = siguiente
  oyentes.forEach((oyente) => oyente())
}

export const suscribirSello = (oyente: () => void) => { oyentes.add(oyente); return () => { oyentes.delete(oyente) } }
export const estadoSello = () => estado

/** Olvida el sello en memoria (al cambiar de junta o de cuenta se descarta lo anterior). */
export function olvidarSello() {
  consulta++
  if (estado !== VACIO) publicar(VACIO)
}

/** Consulta el sello de la junta en el servidor. Una respuesta tardía de otra junta se descarta. */
export async function cargarSello(juntaId: number): Promise<void> {
  const mia = ++consulta
  publicar({ juntaId, cargando: true, error: null, existe: false, url: null })
  try {
    const datos = await api<DatosSello>(`/juntas/${juntaId}/sello-recibo`)
    const url = datos.existe ? URL.createObjectURL(await apiBlob(`/juntas/${juntaId}/sello-recibo/imagen`)) : null
    if (mia !== consulta) { if (url) URL.revokeObjectURL(url); return }
    publicar({ juntaId, cargando: false, error: null, existe: datos.existe, url })
  } catch (razon) {
    if (mia !== consulta) return
    publicar({ juntaId, cargando: false, error: razon instanceof Error ? razon.message : "No se pudo consultar el sello.", existe: false, url: null })
  }
}

/** Sube o reemplaza el sello. El servidor valida el PNG; si lo rechaza, el error trae su mensaje tal cual. */
export async function subirSello(juntaId: number, blob: Blob): Promise<void> {
  await api(`/juntas/${juntaId}/sello-recibo`, { method: "PUT", body: blob, headers: { "Content-Type": "image/png" } })
  consulta++
  publicar({ juntaId, cargando: false, error: null, existe: true, url: URL.createObjectURL(blob) })
}

/** Quita el sello de la junta (si no había, el servidor también responde bien). */
export async function quitarSelloServidor(juntaId: number): Promise<void> {
  await api(`/juntas/${juntaId}/sello-recibo`, { method: "DELETE" })
  consulta++
  publicar({ juntaId, cargando: false, error: null, existe: false, url: null })
}

/* ------------------------------------------------------------------ copia local anterior (solo para migrarla) */

const claveLocal = (juntaId: number) => `water7:sello-recibo:${juntaId}`

/** Sello que esta persona guardó antes en este navegador, si lo hay; sirve para ofrecer subirlo al servidor. */
export function leerSelloLocal(juntaId: number | null): string | null {
  if (!juntaId) return null
  try { return localStorage.getItem(claveLocal(juntaId)) } catch { return null }
}

export function descartarSelloLocal(juntaId: number) {
  try { localStorage.removeItem(claveLocal(juntaId)) } catch { /* sin almacenamiento: no hay nada que quitar */ }
}

/** Convierte la copia local (`data:image/png;base64,…`) en un archivo para subirlo. */
export function selloLocalComoBlob(url: string): Blob | null {
  const base64 = /^data:image\/png;base64,(.+)$/.exec(url)?.[1]
  if (!base64) return null
  try {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    return new Blob([bytes], { type: "image/png" })
  } catch { return null }
}
