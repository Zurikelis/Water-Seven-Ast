import { CargandoLogo } from "@/components/cargando-logo"
import * as React from "react"
import { Navigate, Outlet, useLocation, useSearchParams } from "react-router"
import { Button } from "@/components/ui/button"
import { ApiError, getSession, getSessionRevision, refreshSession, subscribeSession, syncProfile, type Session, type JuntaSummary } from "@/lib/api"
import { useApiResource } from "@/hooks/use-api-resource"

type AuthContextValue = {
  session: Session | null; loading: boolean; error: string | null; retry: () => void;
  juntas: JuntaSummary[]; juntaId: number | null; selectJunta: (id: number) => void;
  can: (permission: string) => boolean; reloadJuntas: () => void; contextLoading: boolean; identityKey: string
}
const AuthContext = React.createContext<AuthContextValue | null>(null)
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState(getSession)
  const [loading, setLoading] = React.useState(!getSession())
  const [error, setError] = React.useState<string | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  const [params, setParams] = useSearchParams()
  const [preferred, setPreferred] = React.useState(() => {
    try { return Number(localStorage.getItem("water7.activeJunta")) || null } catch { return null }
  })
  React.useEffect(() => {
    let active = true
    const unsubscribe = subscribeSession((value) => { setSession(value); setError(null); setLoading(false) })
    refreshSession().catch((reason) => {
      if (active && !(reason instanceof ApiError && reason.status === 401)) setError(reason.message)
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false; unsubscribe() }
  }, [attempt])
  React.useEffect(() => {
    const sync = () => { if (getSession()) void syncProfile().catch(() => {}) }
    window.addEventListener("focus", sync)
    return () => window.removeEventListener("focus", sync)
  }, [])
  const identityKey = `${session?.user.id ?? "anonymous"}:${getSessionRevision()}`
  const resource = useApiResource<JuntaSummary[]>(session && !session.user.mustChangePassword ? "/juntas" : null, identityKey)
  const juntas = resource.data ?? []
  const requested = Number(params.get("junta")) || preferred
  const juntaId = juntas.find((j) => j.id === requested && j.active)?.id ?? juntas.find((j) => j.active)?.id ?? null
  const selectJunta = (id: number) => {
    if (!juntas.some((j) => j.id === id && j.active)) return
    setPreferred(id)
    try { localStorage.setItem("water7.activeJunta", String(id)) } catch { /* Preferencia opcional. */ }
    setParams((previous) => { previous.set("junta", String(id)); return previous }, { replace: true })
  }
  const can = (permission: string) => Boolean(session?.user.superadmin || session?.juntas.find((j) => j.id === juntaId)?.permissions.includes(permission))
  return <AuthContext.Provider value={{ session, loading, error: error ?? resource.error, retry: () => { setLoading(true); setError(null); setAttempt((n) => n + 1) }, juntas, juntaId, selectJunta, can, reloadJuntas: resource.reload, contextLoading: resource.loading, identityKey }}>{children}</AuthContext.Provider>
}
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const value = React.useContext(AuthContext)
  if (!value) throw new Error("useAuth requiere AuthProvider")
  return value
}
/** Guardia de la administración general: solo superadministradores. El servidor vuelve a verificarlo en cada petición. */
export function RequireSuperadmin() {
  const auth = useAuth()
  if (auth.loading) return <CargandoLogo nombre="la sesión" />
  if (!auth.session?.user.superadmin) return <div className="p-6" role="alert">Solo el superadministrador puede entrar a la administración general.</div>
  return <Outlet />
}
/**
 * Guardia del dashboard y de los módulos operativos de una junta (abonados, conexiones, reclamos, suspensiones, tarifa por conexión,
 * cobros y finanzas): el superadministrador NO entra. Puede entrar a la junta y ver su parte administrativa (usuarios, invitaciones,
 * roles, configuración, catálogos y bitácora), pero no la operación. Si llega por un enlace, un marcador o la barra de
 * direcciones, se le devuelve a «Mis juntas». Es una barrera de la interfaz: el servidor sigue verificando cada petición.
 */
export function BloquearSuperadmin() {
  const auth = useAuth()
  if (auth.loading) return <CargandoLogo nombre="la sesión" />
  if (auth.session?.user.superadmin) return <Navigate to="/juntas" replace />
  return <Outlet />
}
export function RequireAuth({ permission }: { permission?: string }) {
  const auth = useAuth()
  const location = useLocation()
  if (auth.loading) return <CargandoLogo nombre="la sesión" />
  if (auth.error && !auth.session) return <div className="space-y-3 p-6"><p role="alert">{auth.error}</p><Button onClick={auth.retry}>Reintentar conexión</Button></div>
  if (!auth.session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (auth.session.user.mustChangePassword) return <Navigate to="/cambiar-contrasena" replace />
  if (permission && auth.contextLoading) return <CargandoLogo nombre="la junta" />
  if (permission && !auth.can(permission)) return <div className="p-6" role="alert">No tienes permisos para acceder a esta sección en la junta seleccionada.</div>
  return <Outlet />
}
