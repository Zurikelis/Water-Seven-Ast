import * as React from "react"
import { useAuth } from "@/components/auth-provider"
import { useApiResource } from "@/hooks/use-api-resource"
import type { ApiRole, Permission } from "@/lib/api"

type RolesContextValue = {
  roles: ApiRole[]; allowedRoles: ApiRole[]; superadminRoles: ApiRole[]; permissions: Permission[]; loading: boolean; error: string | null; reload: () => void
}
const RolesContext = React.createContext<RolesContextValue | null>(null)
export function RolesProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth()
  const root = Boolean(auth.session?.user.superadmin)
  const enabled = auth.session && !auth.session.user.mustChangePassword
  const allowed = useApiResource<ApiRole[]>(enabled && auth.juntaId && auth.can("roles.ver") ? `/juntas/${auth.juntaId}/roles` : null, auth.identityKey)
  const global = useApiResource<ApiRole[]>(enabled && root ? "/roles" : null, auth.identityKey)
  const permissions = useApiResource<Permission[]>(enabled && auth.can("roles.ver") ? "/permisos" : null, auth.identityKey)
  // El rol superadmin es de la plataforma, no de una junta: nunca se lista ni se ofrece para asignar dentro de una junta.
  const deJunta = (lista: ApiRole[] | null) => (lista ?? []).filter(role => role.code !== "superadmin")
  return <RolesContext.Provider value={{ roles: root ? deJunta(global.data) : deJunta(allowed.data), allowedRoles: deJunta(allowed.data).filter(role => role.active),
    // Solo para la administración general: el rol superadmin de cada junta, con el que se nombra a otro superadministrador.
    superadminRoles: root ? (global.data ?? []).filter(role => role.code === "superadmin") : [], permissions: permissions.data ?? [],
    loading: allowed.loading || global.loading || permissions.loading, error: allowed.error || global.error || permissions.error,
    reload: () => { allowed.reload(); global.reload(); permissions.reload() } }}>{children}</RolesContext.Provider>
}
// eslint-disable-next-line react-refresh/only-export-components
export function useRoles() {
  const value = React.useContext(RolesContext)
  if (!value) throw new Error("useRoles requiere RolesProvider")
  return value
}
