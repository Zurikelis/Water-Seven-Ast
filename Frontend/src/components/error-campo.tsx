import * as React from "react"

import { ApiError } from "@/lib/api"

type ErrorDeCampo = { campo: string; mensaje: string }
type Contexto = { error: ErrorDeCampo | null; registrados: React.RefObject<Set<string>>; limpiar: () => void }
const ErrorServidorContext = React.createContext<Contexto | null>(null)

/** Si el servidor señaló un campo concreto (409 por dato duplicado con `details.campo`), devuelve ese campo y su mensaje. */
function campoDe(razon: unknown): ErrorDeCampo | null {
  if (!(razon instanceof ApiError) || razon.status !== 409) return null
  const campo = (razon.details as { campo?: unknown } | undefined)?.campo
  return typeof campo === "string" ? { campo, mensaje: razon.message } : null
}

/**
 * Errores del servidor junto al campo. El formulario llama a `tratar(error)`: si el error trae un campo que el formulario
 * muestra (un `ErrorCampo` con ese nombre), se señala allí y devuelve `true`; si no, devuelve `false` y el formulario
 * conserva su aviso general. Se envuelve el contenido con `<ErrorServidor valor={...}>`.
 */
export function useErrorServidor() {
  const [error, setError] = React.useState<ErrorDeCampo | null>(null)
  const registrados = React.useRef(new Set<string>())
  const limpiar = React.useCallback(() => setError(null), [])
  const valor = React.useMemo<Contexto>(() => ({ error, registrados, limpiar }), [error, limpiar])
  const tratar = (razon: unknown) => {
    const encontrado = campoDe(razon)
    if (!encontrado || !registrados.current.has(encontrado.campo)) return false
    setError(encontrado)
    return true
  }
  /** Se esparce en el `<form>`: al editar cualquier campo se quita el aviso del servidor (con el evento de React, no uno nativo). */
  const propsFormulario = { onInput: limpiar }
  return { valor, tratar, limpiar, propsFormulario }
}

export function ErrorServidor({ valor, children }: { valor: Contexto; children: React.ReactNode }) {
  return <ErrorServidorContext.Provider value={valor}>{children}</ErrorServidorContext.Provider>
}

/**
 * Se coloca dentro del `Field` del campo (`campo` es el nombre que usa el servidor, p. ej. «email»). Cuando el servidor
 * rechaza ese dato muestra el mensaje debajo, marca el campo como inválido y le lleva el foco; al editarlo, el aviso se quita.
 */
export function ErrorCampo({ campo }: { campo: string }) {
  const contexto = React.useContext(ErrorServidorContext)
  const ancla = React.useRef<HTMLSpanElement>(null)
  const id = React.useId()
  const mensaje = contexto?.error?.campo === campo ? contexto.error.mensaje : null

  React.useEffect(() => {
    const registrados = contexto?.registrados.current
    registrados?.add(campo)
    return () => { registrados?.delete(campo) }
  }, [contexto, campo])

  React.useEffect(() => {
    if (!mensaje || !contexto) return
    const control = ancla.current?.closest("[data-slot=field]")?.querySelector<HTMLElement>("input, textarea, select, [role=combobox]")
    if (!control) return
    control.setAttribute("aria-invalid", "true")
    control.setAttribute("aria-describedby", id)
    control.focus()
    return () => {
      control.removeAttribute("aria-invalid")
      control.removeAttribute("aria-describedby")
    }
  }, [mensaje, contexto, id])

  return (
    <>
      <span ref={ancla} hidden />
      {mensaje && <p id={id} role="alert" className="text-sm text-destructive">{mensaje}</p>}
    </>
  )
}
