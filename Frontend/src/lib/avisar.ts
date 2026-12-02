import { toast } from "sonner"

/**
 * Avisos al usuario: dicen si una acción se ejecutó o no. Las pantallas usan estas funciones y no la librería
 * directamente. Los textos van en español y sin datos sensibles; los errores del servidor ya llegan
 * con un mensaje seguro (formato `{error:{code,message}}`).
 *
 * El título de un aviso debe ser corto (cabe en una sola línea). Si llega un texto largo sin detalle,
 * se parte solo: «Pago registrado: recibo 0012» → título «Pago registrado», detalle «recibo 0012».
 */
const MAX_TITULO = 28
const SEPARADORES = [". ", ": ", " ("]

function normalizar(titulo: string, descripcion: string | undefined, respaldo: string) {
  if (descripcion || titulo.length <= MAX_TITULO) return { title: titulo, description: descripcion }
  for (const sep of SEPARADORES) {
    const i = titulo.indexOf(sep)
    if (i > 0 && i <= MAX_TITULO) return { title: titulo.slice(0, i), description: titulo.slice(i + sep.length).replace(/\)\s*$/, "").replace(/^./, (c) => c.toUpperCase()) }
  }
  return { title: respaldo, description: titulo }
}

export const avisar = {
  exito: (titulo: string, descripcion?: string) => { const { title, description } = normalizar(titulo, descripcion, "Listo"); return toast.success(title, { description }) },
  error: (titulo: string, descripcion?: string) => { const { title, description } = normalizar(titulo, descripcion, "No se pudo completar"); return toast.error(title, { description, duration: 9000 }) },
  aviso: (titulo: string, descripcion?: string) => { const { title, description } = normalizar(titulo, descripcion, "Atención"); return toast.warning(title, { description }) },
  info: (titulo: string, descripcion?: string) => { const { title, description } = normalizar(titulo, descripcion, "Información"); return toast.info(title, { description }) },
  /** Aviso de «cargando» que pasa a éxito o error cuando la promesa termina. */
  promesa: <T,>(promesa: Promise<T> | (() => Promise<T>), textos: { cargando: string; exito: string | ((dato: T) => string); error: string }) =>
    toast.promise(promesa, {
      loading: textos.cargando,
      success: (dato) => (typeof textos.exito === "function" ? textos.exito(dato) : textos.exito),
      error: (motivo) => ({ message: textos.error, description: motivo instanceof Error ? motivo.message : undefined }),
    }),
}

/** «Usuario registrado. Deberá cambiar su contraseña.» → título «Usuario registrado» y detalle con el resto. */
export const avisarExito = (texto: string) => avisar.exito(texto.replace(/\.$/, ""))

/** Convierte un error capturado en aviso: título de la acción y mensaje seguro del servidor como detalle. */
export const avisarError = (titulo: string, motivo: unknown) => avisar.error(titulo, motivo instanceof Error ? motivo.message : typeof motivo === "string" ? motivo : undefined)
