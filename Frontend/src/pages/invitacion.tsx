import { errorDni, errorUsuario, soloDigitos } from "@/lib/validaciones"
import { useEffect, useRef, useState } from "react"
import { Link, useParams } from "react-router"
import { CheckCheckIcon, MailCheckIcon } from "lucide-react"
import { z } from "zod"
import { FondoAuth } from "@/components/fondo-auth"
import { LogoWater7 } from "@/components/logo-water7"
import { PasswordInput } from "@/components/password-input"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError, jsonBody, publicApi } from "@/lib/api"
import { invitacionPublicaSchema } from "@/lib/modulos/contratos-invitaciones"
import { fechaHora } from "@/lib/modulos/formato"

type Info = z.infer<typeof invitacionPublicaSchema>
const aceptadaSchema = z.object({ aceptada: z.literal(true) })

export default function InvitacionPage() {
  const { token = "" } = useParams()
  return <Aceptacion key={token} token={token} />
}
function Aceptacion({ token }: { token: string }) {
  const [info, setInfo] = useState<Info | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [invalida, setInvalida] = useState(false)
  const [version, setVersion] = useState(0)
  const [lista, setLista] = useState(false)
  const [busy, setBusy] = useState(false)
  const [aceptada, setAceptada] = useState(false)
  const enviando = useRef(false)
  const vivo = useRef(true)
  const [datos, setDatos] = useState({ dni: "", firstName: "", middleName: "", lastName: "", secondLastName: "", username: "", password: "", confirmar: "" })
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  useEffect(() => {
    const abort = new AbortController()
    void publicApi(`/invitaciones/${encodeURIComponent(token)}`, { signal: abort.signal }).then(raw => {
      if (!abort.signal.aborted) { setInfo(invitacionPublicaSchema.parse(raw)); setError(null); setLista(true) }
    }).catch((e: unknown) => {
      if (abort.signal.aborted) return
      setInvalida(e instanceof ApiError && e.status === 404)
      setError(e instanceof Error ? e.message : "No se pudo consultar la invitación.")
      setLista(true)
    })
    return () => abort.abort()
  }, [token, version])
  const valido = /^\d{13}$/.test(datos.dni) && datos.firstName.trim() && datos.lastName.trim() && datos.username.trim() && !errorUsuario(datos.username) && datos.password.length >= 12 && datos.password.length <= 128 && datos.password === datos.confirmar
  const campos = [{ key: "dni", label: "DNI", max: 13, required: true }, { key: "firstName", label: "Primer nombre", max: 150, required: true }, { key: "middleName", label: "Segundo nombre", max: 150, required: false }, { key: "lastName", label: "Primer apellido", max: 150, required: true }, { key: "secondLastName", label: "Segundo apellido", max: 150, required: false }, { key: "username", label: "Nombre de usuario", max: 50, required: true }] as const
  return <FondoAuth className="flex min-h-svh flex-col p-6 md:p-10">
    <Link to="/" className="pointer-events-auto flex w-fit items-center gap-2 font-medium"><LogoWater7 className="size-6" /> Water Seven</Link>
    <main className="pointer-events-auto mx-auto flex w-full max-w-2xl flex-1 items-center py-8">
      <Card className="w-full motion-safe:motion-card-in">
        <CardHeader className="gap-3"><Badge variant="outline" className="w-fit"><MailCheckIcon aria-hidden="true" /> Invitación personal</Badge><CardTitle role="heading" aria-level={1} className="text-2xl">{aceptada ? "Tu cuenta está lista" : invalida ? "Invitación no disponible" : info ? `Bienvenido a ${info.juntaNombre}` : "Tu acceso a Water Seven"}</CardTitle><CardDescription>{aceptada ? "Ya puedes iniciar sesión con el usuario y la contraseña que elegiste." : invalida ? "Este enlace no está disponible. Pide una nueva invitación a la administración de tu junta." : "Crea tu cuenta para colaborar con tu junta de agua. Tu contraseña solo la conoces vos."}</CardDescription></CardHeader>
        <CardContent>
          {aceptada ? <div className="space-y-6"><CheckCheckIcon className="size-12 text-primary" aria-hidden="true" /><Button asChild><Link to="/login">Iniciar sesión</Link></Button></div> : invalida ? <Button variant="outline" asChild><Link to="/login">Ir a iniciar sesión</Link></Button> : !lista ? <div role="status" aria-label="Cargando invitación" className="space-y-3"><Skeleton className="h-10" /><Skeleton className="h-48" /></div> : !info ? <div className="space-y-3"><p role="alert" className="text-destructive">{error}</p><Button variant="outline" onClick={() => setVersion(v => v + 1)}>Reintentar</Button></div> : <form className="space-y-6" aria-busy={busy} onSubmit={async e => {
            e.preventDefault(); if (!valido || enviando.current) return
            enviando.current = true; setBusy(true); setError(null)
            const { confirmar: _confirmar, middleName, secondLastName, ...requeridos } = datos
            try {
              aceptadaSchema.parse(await publicApi(`/invitaciones/${encodeURIComponent(token)}/aceptacion`, { method: "POST", body: jsonBody({ ...requeridos, ...(middleName.trim() ? { middleName: middleName.trim() } : {}), ...(secondLastName.trim() ? { secondLastName: secondLastName.trim() } : {}) }) }))
              if (vivo.current) { setDatos(d => ({ ...d, password: "", confirmar: "" })); setAceptada(true) }
            } catch (reason) { if (vivo.current) { if (reason instanceof ApiError && reason.status === 404) setInvalida(true); else setError(reason instanceof Error ? reason.message : "No se pudo crear la cuenta.") } }
            finally { enviando.current = false; if (vivo.current) setBusy(false) }
          }}>
            <div className="space-y-2 rounded-lg border bg-muted/30 p-4 text-sm"><p>Invitación para <strong>{info.correoEnmascarado}</strong></p><div className="flex flex-wrap gap-2">{info.roles.map(r => <Badge key={r} variant="secondary">{r}</Badge>)}</div><p className="text-muted-foreground">Disponible hasta {fechaHora(info.expiraEn)}</p></div>
            <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">{campos.map(c => <Field key={c.key}><FieldLabel htmlFor={`aceptar-${c.key}`}>{c.label}</FieldLabel><Input id={`aceptar-${c.key}`} required={c.required} maxLength={c.max} inputMode={c.key === "dni" ? "numeric" : "text"} autoComplete={c.key === "username" ? "username" : "off"} aria-invalid={c.key === "dni" ? Boolean(errorDni(datos.dni)) : c.key === "username" ? Boolean(errorUsuario(datos.username)) : undefined} value={datos[c.key]} onChange={e => setDatos(d => ({ ...d, [c.key]: c.key === "dni" ? soloDigitos(e.target.value) : e.target.value }))} />{c.key === "dni" && (errorDni(datos.dni) ? <FieldDescription role="alert" className="text-destructive">{errorDni(datos.dni)}</FieldDescription> : <FieldDescription>Los 13 dígitos de tu documento.</FieldDescription>)}{c.key === "username" && errorUsuario(datos.username) && <FieldDescription role="alert" className="text-destructive">{errorUsuario(datos.username)}</FieldDescription>}</Field>)}<Field><FieldLabel htmlFor="aceptar-password">Contraseña</FieldLabel><PasswordInput id="aceptar-password" required minLength={12} maxLength={128} showStrength autoComplete="new-password" value={datos.password} onChange={e => setDatos(d => ({ ...d, password: e.target.value }))} /></Field><Field><FieldLabel htmlFor="aceptar-confirmar">Confirmar contraseña</FieldLabel><PasswordInput id="aceptar-confirmar" required maxLength={128} autoComplete="new-password" confirmationFor={datos.password} value={datos.confirmar} onChange={e => setDatos(d => ({ ...d, confirmar: e.target.value }))} /></Field></fieldset>
            {error && <p role="alert" className="text-destructive">{error}</p>}
            <Button type="submit" disabled={!valido || busy} className="w-full">{busy ? "Creando tu cuenta…" : "Crear mi cuenta"}</Button>
          </form>}
        </CardContent>
      </Card>
    </main>
  </FondoAuth>
}
