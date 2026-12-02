export type Account = {
  id: number; dni: string; username: string; email: string; name: string; active: boolean; juntaId: number;
  firstName: string; middleName: string; lastName: string; secondLastName: string;
  superadmin: boolean; mustChangePassword: boolean
}
export type Membership = { id: number; name: string; roles: { id: number; name: string }[]; permissions: string[] }
export type Session = { accessToken: string; expiresIn: number; user: Account; juntas: Membership[] }
export type JuntaSummary = { id: number; name: string; active: boolean }
export type ApiRole = { id: number; code: string; name: string; description: string | null; permissions: string[]; juntaId: number; active: boolean }
export type Permission = { id: number; code: string; description: string | null }
export type Member = Omit<Account, "superadmin"> & { roleIds: number[] }

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  /** `error.details` de la respuesta (p. ej. `{ campo }` en un 409 por dato duplicado). */
  readonly details?: unknown
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}
const base = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "")
let session: Session | null = null
let expiresAt = 0
let generation = 0
let refreshFlight: Promise<Session> | null = null
const withRefreshLock = <T,>(work: () => Promise<T>) => navigator.locks ? navigator.locks.request("water7-refresh", work) : work()
const listeners = new Set<(value: Session | null) => void>()
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("water7-auth")
if (import.meta.hot) {
  // Fast Refresh puede conservar componentes suscritos a la instancia anterior.
  // Reiniciar el documento vuelve a unir cliente y contexto; la cookie restaura la sesión.
  import.meta.hot.dispose(() => channel?.close())
  import.meta.hot.accept(() => window.location.reload())
}
export const getSession = () => session
export const getSessionRevision = () => generation
export const subscribeSession = (listener: (value: Session | null) => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
function publish(value: Session | null) {
  session = value
  expiresAt = value ? Date.now() + value.expiresIn * 1000 : 0
  for (const listener of listeners) listener(value)
}
export function clearSession(broadcast = false) {
  generation++
  publish(null)
  if (broadcast) channel?.postMessage("session-changed")
}
channel?.addEventListener("message", () => clearSession())

async function raw<T>(path: string, options: RequestInit = {}, format: "json" | "blob" = "json"): Promise<T> {
  let response: Response
  try {
    const headers = new Headers(options.headers)
    if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json")
    response = await fetch(`${base}${path}`, {
      ...options, credentials: "include", cache: "no-store",
      headers,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error
    throw new ApiError(0, "NETWORK_ERROR", "No se pudo conectar. Revisa tu conexión a internet e inténtalo de nuevo.")
  }
  if (response.ok && format === "blob") return await response.blob() as T
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, body?.error?.code ?? "HTTP_ERROR", body?.error?.message ?? "No se pudo completar la operación", body?.error?.details)
  return body as T
}
export function refreshSession(): Promise<Session> {
  if (!refreshFlight) {
    const revision = generation
    const previousUser = session?.user.id
    const rotate = () => raw<Session>("/auth/refresh", { method: "POST" })
    refreshFlight = withRefreshLock(rotate)
      .then((value) => {
        if (revision !== generation) throw new ApiError(401, "UNAUTHORIZED", "La sesión cambió. Inicia sesión nuevamente.")
        if (previousUser && value.user.id !== previousUser) {
          clearSession()
          throw new ApiError(401, "UNAUTHORIZED", "La cuenta cambió en otra ventana. Inicia sesión nuevamente.")
        }
        publish(value)
        return value
      })
      .catch((error) => {
        if (error instanceof ApiError && error.status === 401 && revision === generation) clearSession()
        throw error
      })
      .finally(() => { refreshFlight = null })
  }
  return refreshFlight
}
export async function api<T>(path: string, options: RequestInit = {}, retry = true, format: "json" | "blob" = "json"): Promise<T> {
  if (!session) throw new ApiError(401, "UNAUTHORIZED", "Inicia sesión para continuar")
  const revision = generation
  if (Date.now() >= expiresAt - 30_000) await refreshSession()
  try {
    if (revision !== generation || !session) throw new ApiError(401, "UNAUTHORIZED", "La sesión cambió")
    const headers = new Headers(options.headers)
    headers.set("Authorization", `Bearer ${session.accessToken}`)
    const result = await raw<T>(path, { ...options, headers }, format)
    if (revision !== generation) throw new ApiError(401, "UNAUTHORIZED", "La sesión cambió")
    return result
  } catch (error) {
    if (revision !== generation) throw error
    if (retry && error instanceof ApiError && error.status === 401) {
      await refreshSession()
      return api<T>(path, options, false, format)
    }
    if (retry === false && error instanceof ApiError && error.status === 401 && path !== "/auth/change-password") clearSession()
    throw error
  }
}
/** Binario autenticado con la misma rotación, cancelación y revisión de sesión que JSON. */
export const apiBlob = (path: string, options: RequestInit = {}) => api<Blob>(path, options, true, "blob")
export const publicApi = raw
export const jsonBody = (value: unknown) => JSON.stringify(value)
export async function login(loginName: string, password: string) {
  const value = await withRefreshLock(() => raw<Session>("/auth/login", { method: "POST", body: jsonBody({ login: loginName, password }) }))
  generation++
  publish(value)
  channel?.postMessage("session-changed")
  return value
}
export async function logout() {
  if (session) await api("/auth/logout", { method: "POST" })
  clearSession(true)
}
export async function syncProfile() {
  const profile = await api<{ user: Account; juntas: Membership[] }>("/auth/me")
  if (session) {
    session = { ...session, ...profile }
    for (const listener of listeners) listener(session)
  }
  return profile
}
export const forgotPassword = (email: string) => raw<{ message: string }>("/auth/forgot-password", { method: "POST", body: jsonBody({ email }) })
export async function resetPassword(token: string, newPassword: string) {
  const value = await raw<{ message: string }>("/auth/reset-password", { method: "POST", body: jsonBody({ token, newPassword }) })
  clearSession(true)
  return value
}
export async function changePassword(currentPassword: string, newPassword: string) {
  const value = await api<{ message: string }>("/auth/change-password", { method: "POST", body: jsonBody({ currentPassword, newPassword }) }, false)
  clearSession(true)
  return value
}
