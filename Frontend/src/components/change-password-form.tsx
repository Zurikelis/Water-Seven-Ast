import { cn } from "cn"
import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { PasswordInput } from "@/components/password-input"
import { useAuth } from "@/components/auth-provider"
import { changePassword, resetPassword } from "@/lib/api"
import { isPasswordLengthValid, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy"

export function ChangePasswordForm({ className, ...props }: React.ComponentProps<"form">) {
  const auth = useAuth()
  const [params, setParams] = useSearchParams()
  const [token] = useState(() => params.get("token"))
  const [current, setCurrent] = useState("")
  const [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  useEffect(() => {
    if (token) setParams((previous) => { previous.delete("token"); return previous }, { replace: true })
  }, [token, setParams])
  const reset = token !== null
  const available = reset ? /^[A-Za-z0-9_-]{43}$/.test(token!) : Boolean(auth.session)
  const valid = available && isPasswordLengthValid(password) && password === confirmation && (reset || current.length > 0)
  if (success) return <div className="space-y-4"><p role="status">{success}</p><Button asChild><Link to="/login">Iniciar sesión</Link></Button></div>
  return <form {...props} className={cn("flex flex-col gap-6", className)} onSubmit={async (event) => {
    event.preventDefault()
    if (!valid || busy) return
    setBusy(true); setError(null)
    try {
      const result = reset ? await resetPassword(token!, password) : await changePassword(current, password)
      setPassword(""); setConfirmation(""); setCurrent(""); setSuccess(result.message)
    } catch (reason) { setError((reason as Error).message) }
    finally { setBusy(false) }
  }}><FieldGroup>
    <div className="text-center"><h1 className="text-2xl font-bold">Cambiar contraseña</h1><p className="text-sm text-muted-foreground">{auth.session?.user.mustChangePassword && !reset ? "Actualiza tu contraseña temporal para continuar." : "Elige una contraseña nueva para tu cuenta."}</p></div>
    {!available && !auth.loading && <FieldDescription role="alert">{reset ? "El enlace de recuperación no es válido. Solicita uno nuevo." : "Inicia sesión o utiliza un enlace de recuperación para cambiar tu contraseña."}</FieldDescription>}
    {!reset && <Field><FieldLabel htmlFor="current-password">Contraseña actual</FieldLabel><PasswordInput id="current-password" required autoComplete="current-password" maxLength={128} value={current} disabled={busy} onChange={(e) => setCurrent(e.target.value)} /></Field>}
    <Field><FieldLabel htmlFor="password">Nueva contraseña</FieldLabel><PasswordInput id="password" required showStrength autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} /></Field>
    <Field><FieldLabel htmlFor="confirm-password">Confirmar contraseña</FieldLabel><PasswordInput id="confirm-password" required confirmationFor={password} autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} value={confirmation} disabled={busy} onChange={(e) => setConfirmation(e.target.value)} /></Field>
    {error && <FieldDescription role="alert" className="text-destructive">{error}</FieldDescription>}
    <Button type="submit" disabled={!valid || busy}>{busy ? "Guardando…" : "Cambiar contraseña"}</Button>
    <FieldDescription className="text-center"><Link to="/login" className="underline underline-offset-4">Volver a iniciar sesión</Link></FieldDescription>
  </FieldGroup></form>
}
