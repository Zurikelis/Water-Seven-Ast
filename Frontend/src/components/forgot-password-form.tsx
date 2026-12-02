import { errorCorreo } from "@/lib/validaciones"
import { cn } from "cn"
import { useState } from "react"
import { Link } from "react-router"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { forgotPassword } from "@/lib/api"

export function ForgotPasswordForm({ className, ...props }: React.ComponentProps<"form">) {
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  return <form {...props} className={cn("flex flex-col gap-6", className)} onSubmit={async (event) => {
    event.preventDefault()
    if (busy || errorCorreo(email)) return
    setBusy(true); setError(null); setMessage(null)
    try { setMessage((await forgotPassword(email)).message) }
    catch (reason) { setError((reason as Error).message) }
    finally { setBusy(false) }
  }}><FieldGroup>
    <div className="text-center"><h1 className="text-2xl font-bold">¿Olvidaste tu contraseña?</h1><p className="text-sm text-muted-foreground">Ingresa tu correo para recuperar el acceso.</p></div>
    <Field><FieldLabel htmlFor="email">Correo electrónico</FieldLabel><Input id="email" type="email" required maxLength={120} autoComplete="email" disabled={busy} aria-invalid={Boolean(errorCorreo(email))} aria-describedby={errorCorreo(email) ? "email-error" : undefined} value={email} onChange={(e) => setEmail(e.target.value)} />{errorCorreo(email) && <FieldDescription id="email-error" role="alert" className="text-destructive">{errorCorreo(email)}</FieldDescription>}</Field>
    {message && <FieldDescription role="status">{message}</FieldDescription>}
    {error && <FieldDescription role="alert" className="text-destructive">{error}</FieldDescription>}
    <Button type="submit" disabled={busy || Boolean(errorCorreo(email))}>{busy ? "Enviando…" : "Enviar enlace"}</Button>
    <FieldDescription className="text-center"><Link to="/login" className="underline underline-offset-4">Volver a iniciar sesión</Link></FieldDescription>
  </FieldGroup></form>
}
