import { useState } from "react"
import { useNavigate } from "react-router"
import { CheckIcon, DropletIcon, LockIcon, PaletteIcon, UserIcon } from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { FotoPerfilControl } from "@/components/foto-perfil"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { avisarError, avisarExito } from "@/lib/avisar"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import PreferencesPage from "@/pages/preferences"
import { Label } from "@/components/ui/label"
import { PasswordInput } from "@/components/password-input"
import { api, changePassword, jsonBody, syncProfile } from "@/lib/api"
import { isPasswordLengthValid, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy"

export default function MiPerfilPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const user = auth.session!.user
  const [names, setNames] = useState({firstName:user.firstName,middleName:user.middleName,lastName:user.lastName,secondLastName:user.secondLastName})
  const [password, setPassword] = useState({ actual: "", nueva: "", confirmar: "" })
  const [busy, setBusy] = useState(false)
  const setMessage = (texto: string | null) => { if (texto) avisarExito(texto) }
    const passwordValid = Boolean(password.actual) && isPasswordLengthValid(password.nueva) && password.nueva === password.confirmar
  return <div className="mx-auto w-full max-w-4xl space-y-6 px-4 lg:px-6">
    <div className="flex items-center gap-4"><FotoPerfilControl nombre={user.name} /><div className="min-w-0"><h1 className="truncate text-xl font-semibold">{user.name}</h1><p className="text-sm text-muted-foreground">Administra tu cuenta y tus preferencias.</p><div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><span>@{user.username}</span><Badge variant="secondary">{user.superadmin ? "Superadministrador" : "Cuenta activa"}</Badge></div></div></div>
    <Tabs defaultValue="perfil" className="gap-6">
      <TabsList className="grid h-10 w-full grid-cols-3">
        <TabsTrigger value="perfil" className="data-[state=active]:bg-foreground data-[state=active]:text-background"><UserIcon aria-hidden="true" />Perfil</TabsTrigger>
        <TabsTrigger value="seguridad" className="data-[state=active]:bg-foreground data-[state=active]:text-background"><LockIcon aria-hidden="true" />Seguridad</TabsTrigger>
        <TabsTrigger value="apariencia" className="data-[state=active]:bg-foreground data-[state=active]:text-background"><PaletteIcon aria-hidden="true" />Apariencia</TabsTrigger>
      </TabsList>
      <TabsContent value="perfil" className="space-y-6">
      <Card><CardContent><h2 className="mb-4 text-lg font-semibold">Datos del perfil</h2><form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault(); if (busy || (!names.firstName.trim() || !names.lastName.trim())) return
        setBusy(true)
        try { await api("/auth/me", { method: "PATCH", body: jsonBody(names) }); await syncProfile(); setMessage("Nombre actualizado") }
        catch (reason) { avisarError("No se pudo actualizar el perfil", reason) } finally { setBusy(false) }
      }}><div className="grid gap-4 md:grid-cols-2">
        {([{key:"firstName",label:"Primer nombre",required:true},{key:"middleName",label:"Segundo nombre",required:false},{key:"lastName",label:"Primer apellido",required:true},{key:"secondLastName",label:"Segundo apellido",required:false}] as const).map(field=><div key={field.key} className="space-y-2"><Label htmlFor={field.key}>{field.label}</Label><Input id={field.key} required={field.required} maxLength={150} disabled={busy} value={names[field.key]} onChange={e=>setNames({...names,[field.key]:e.target.value})} /></div>)}
        <div className="space-y-2"><Label htmlFor="correo">Correo</Label><Input id="correo" type="email" value={user.email} readOnly /></div>
        <div className="space-y-2"><Label htmlFor="usuario">Nombre de usuario</Label><Input id="usuario" value={user.username} readOnly /></div>
      </div><p className="text-sm text-muted-foreground">Los cambios de correo y nombre de usuario los gestiona un superadministrador.</p><div className="flex justify-end"><Button type="submit" disabled={busy || (!names.firstName.trim() || !names.lastName.trim()) || Object.entries(names).every(([key,value])=>value===user[key as keyof typeof names])}><CheckIcon />Guardar datos</Button></div></form></CardContent></Card>
      <Card><CardContent><h2 className="mb-4 text-lg font-semibold">Mis juntas y roles</h2>{user.superadmin ? <p className="text-sm text-muted-foreground">Acceso general a las juntas de la plataforma.</p> : <ul className="space-y-4">{auth.session!.juntas.map((junta) => <li key={junta.id} className="flex items-center gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted"><DropletIcon className="size-4 text-muted-foreground" aria-hidden="true" /></span><div className="min-w-0"><p className="text-sm font-medium">{junta.name}</p><p className="text-sm text-muted-foreground">{junta.roles.map((role) => role.name).join(", ")}</p></div></li>)}</ul>}</CardContent></Card>
      </TabsContent>
      <TabsContent value="seguridad" className="space-y-6">
      <Card><CardContent><h2 className="mb-4 text-lg font-semibold">Cambiar contraseña</h2><form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault(); if (busy || !passwordValid) return
        setBusy(true)
        try { const result = await changePassword(password.actual, password.nueva); navigate("/login", { replace: true, state: { notice: result.message } }) }
        catch (reason) { avisarError("No se pudo cambiar la contraseña", reason) } finally { setBusy(false) }
      }}><div className="grid gap-4 md:grid-cols-2">{([{ id: "actual", label: "Contraseña actual" }, { id: "nueva", label: "Nueva contraseña" }, { id: "confirmar", label: "Confirmar contraseña" }] as const).map((field) => <div key={field.id} className="space-y-2"><Label htmlFor={field.id}>{field.label}</Label><PasswordInput id={field.id} required disabled={busy} value={password[field.id]} onChange={(event) => setPassword((previous) => ({ ...previous, [field.id]: event.target.value }))} showStrength={field.id === "nueva"} confirmationFor={field.id === "confirmar" ? password.nueva : undefined} minLength={field.id === "actual" ? 1 : PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} autoComplete={field.id === "actual" ? "current-password" : "new-password"} /></div>)}</div><div className="flex justify-end"><Button type="submit" disabled={busy || !passwordValid}><LockIcon />Actualizar contraseña</Button></div></form></CardContent></Card>
      </TabsContent>
      <TabsContent value="apariencia" className="-mx-4 lg:-mx-6"><PreferencesPage /></TabsContent>
    </Tabs>
  </div>
}
