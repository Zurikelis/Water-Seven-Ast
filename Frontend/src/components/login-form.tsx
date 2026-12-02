import { cn } from "cn"
import { useState } from "react"
import { Link, Navigate, useLocation, useNavigate } from "react-router"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/password-input"
import { useAuth } from "@/components/auth-provider"
import { login } from "@/lib/api"

export function LoginForm({ className, ...props }: React.ComponentProps<"form">) {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [loginName, setLoginName] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (auth.session && !auth.loading) return <Navigate to={auth.session.user.mustChangePassword ? "/cambiar-contrasena" : "/juntas"} replace />
  return (
    <form {...props} className={cn("flex flex-col gap-6", className)} onSubmit={async (event) => {
      event.preventDefault()
      if (busy) return
      setBusy(true); setError(null)
      try {
        const session = await login(loginName, password)
        setPassword("")
        navigate(session.user.mustChangePassword ? "/cambiar-contrasena" : "/juntas", { replace: true })
      } catch (reason) { setError((reason as Error).message) }
      finally { setBusy(false) }
    }}>
      <FieldGroup>
        <div className="text-center"><h1 className="text-2xl font-bold">Iniciar sesión</h1><p className="text-sm text-muted-foreground">Ingresa con tu usuario o correo electrónico.</p></div>
        {location.state?.registrationManaged && <FieldDescription>Las cuentas son creadas por un administrador de tu junta.</FieldDescription>}
        {location.state?.notice && <FieldDescription role="status">{location.state.notice}</FieldDescription>}
        <Field><FieldLabel htmlFor="login">Usuario o correo</FieldLabel><Input id="login" autoComplete="username" required maxLength={120} disabled={busy} value={loginName} onChange={(e) => setLoginName(e.target.value)} /></Field>
        <Field><div className="flex items-center justify-between gap-2"><FieldLabel htmlFor="password">Contraseña</FieldLabel><Link to="/olvide-contrasena" className="text-sm underline underline-offset-4">¿La olvidaste?</Link></div>
          <PasswordInput id="password" autoComplete="current-password" required maxLength={128} disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {(error || auth.error) && <FieldDescription role="alert" className="text-destructive">{error || auth.error}</FieldDescription>}
        <Button type="submit" disabled={busy || auth.loading}>{busy ? "Ingresando…" : "Iniciar sesión"}</Button>
      </FieldGroup>
    </form>
  )
}
