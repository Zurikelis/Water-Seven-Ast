import { useSyncExternalStore } from "react"

/**
 * Cantidad de solicitudes de registro de juntas pendientes, compartida por todo lo que la muestra (menú de
 * administración, selector de juntas). Solo la actualiza `AvisoSolicitudes`, que consulta al servidor; `null` significa
 * «no aplica o aún no se sabe» (cuentas que no son superadministrador, registro no disponible o sin primera respuesta).
 */
let total: number | null = null
let refrescar: (() => void) | null = null
const oyentes = new Set<() => void>()

export function fijarSolicitudesPendientes(valor: number | null) {
  if (valor === total) return
  total = valor
  oyentes.forEach((oyente) => oyente())
}

/** Quien consulta registra aquí cómo volver a consultar ya; así otras pantallas piden la actualización al instante. */
export function registrarRefrescoSolicitudes(funcion: (() => void) | null) { refrescar = funcion }

/** Vuelve a consultar el contador sin esperar al siguiente ciclo (por ejemplo, tras aprobar o rechazar una solicitud). */
export const refrescarSolicitudesPendientes = () => refrescar?.()

const suscribir = (aviso: () => void) => { oyentes.add(aviso); return () => { oyentes.delete(aviso) } }

export const useSolicitudesPendientes = () => useSyncExternalStore(suscribir, () => total, () => null)
