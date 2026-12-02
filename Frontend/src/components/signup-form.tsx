import { errorTelefono, normalizarTelefono, soloTelefono } from "@/lib/validaciones"
import { useState } from "react"
import { Link, useNavigate } from "react-router"

import { CargandoFormulario } from "@/components/estados-carga"
import { PasosDespues } from "@/components/registro-layout"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useRegistroDisponible } from "@/hooks/use-registro-disponible"
import { ApiError, jsonBody, publicApi } from "@/lib/api"
import { registroInput } from "@/lib/registro"

type Campo = {
  key: string
  etiqueta: string
  /** Para qué sirve el dato y cómo escribirlo. */
  ayuda: string
  ejemplo: string
  max: number
  requerido?: boolean
  tipo?: "email" | "tel"
  autoComplete?: string
}

const DATOS_JUNTA: Campo[] = [
  { key: "juntaNombre", etiqueta: "Nombre de la junta", ayuda: "Como se le conoce en la comunidad.", ejemplo: "Junta de Agua El Carrizal", max: 150, requerido: true, autoComplete: "organization" },
  { key: "direccion", etiqueta: "Dirección de la junta", ayuda: "Barrio, aldea o colonia, y municipio.", ejemplo: "Barrio El Centro, Choluteca", max: 250, autoComplete: "street-address" },
  { key: "telefono", etiqueta: "Teléfono de la junta", ayuda: "Un número donde se pueda contactar a la junta.", ejemplo: "9999-9999", max: 20, tipo: "tel", autoComplete: "tel" },
  { key: "juntaCorreo", etiqueta: "Correo de la junta", ayuda: "Si la junta tiene un correo propio. Si no, déjalo vacío.", ejemplo: "junta@correo.com", max: 120, tipo: "email" },
]

const DATOS_SOLICITANTE: Campo[] = [
  { key: "primerNombre", etiqueta: "Primer nombre", ayuda: "", ejemplo: "María", max: 150, requerido: true, autoComplete: "given-name" },
  { key: "segundoNombre", etiqueta: "Segundo nombre", ayuda: "", ejemplo: "Elena", max: 150 },
  { key: "primerApellido", etiqueta: "Primer apellido", ayuda: "", ejemplo: "Martínez", max: 150, requerido: true, autoComplete: "family-name" },
  { key: "segundoApellido", etiqueta: "Segundo apellido", ayuda: "", ejemplo: "López", max: 150 },
  { key: "correo", etiqueta: "Tu correo", ayuda: "Aquí te enviaremos la respuesta. Usa un correo que revises con frecuencia.", ejemplo: "nombre@correo.com", max: 120, requerido: true, tipo: "email", autoComplete: "email" },
]

/** Del camino que reporta zod («junta.nombre») al campo del formulario. */
const CAMPO_DE_RUTA: Record<string, string> = {
  "junta.nombre": "juntaNombre", "junta.direccion": "direccion", "junta.telefono": "telefono", "junta.correo": "juntaCorreo",
  "solicitante.primerNombre": "primerNombre", "solicitante.segundoNombre": "segundoNombre", "solicitante.primerApellido": "primerApellido",
  "solicitante.segundoApellido": "segundoApellido", "solicitante.correo": "correo",
}

function mensajeDe(campo: Campo | undefined, codigo: string): string {
  if (!campo) return "Revisa este dato."
  if (codigo === "too_big") return `Máximo ${campo.max} caracteres.`
  if (codigo === "too_small") return "Este dato es obligatorio."
  if (campo.tipo === "email") return `Escribe un correo válido, por ejemplo ${campo.ejemplo}.`
  return "Revisa este dato."
}

function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-5 border-t pt-6">
      <legend className="sr-only">{titulo}</legend>
      <div aria-hidden="true">
        <p className="text-base font-semibold">{titulo}</p>
        <p className="text-sm text-muted-foreground">{descripcion}</p>
      </div>
      {children}
    </fieldset>
  )
}

export function SignupForm() {
  const availability = useRegistroDisponible()
  const navigate = useNavigate()
  const [form, setForm] = useState<Record<string, string>>({})
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  if (availability.state === "loading") return <CargandoFormulario nombre="el formulario" campos={5} texto="Comprobando disponibilidad…" />
  if (availability.state === "unavailable" || unavailable) {
    return <FieldGroup><p role="status">El registro de nuevas juntas no está disponible por ahora</p><Link to="/login" className="underline">Iniciar sesión</Link></FieldGroup>
  }
  if (availability.state === "error") return <FieldGroup><p role="alert">{availability.error}</p><Button onClick={availability.retry}>Reintentar</Button></FieldGroup>

  const opcional = (key: string) => form[key]?.trim() || undefined
  const todos = [...DATOS_JUNTA, ...DATOS_SOLICITANTE]

  const campo = (c: Campo) => {
    const id = `registro-${c.key}`
    const msg = errores[c.key]
    return (
      <Field key={c.key}>
        <FieldLabel htmlFor={id}>{c.etiqueta}{c.requerido ? " *" : <span className="font-normal text-muted-foreground"> (opcional)</span>}</FieldLabel>
        <Input
          id={id}
          type={c.tipo ?? "text"}
          inputMode={c.tipo === "tel" ? "tel" : undefined}
          autoComplete={c.autoComplete}
          maxLength={c.max}
          required={c.requerido}
          disabled={busy}
          placeholder={`Ej.: ${c.ejemplo}`}
          value={form[c.key] ?? ""}
          aria-invalid={msg ? true : undefined}
          aria-describedby={[c.ayuda ? `${id}-ayuda` : "", msg ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined}
          onChange={(e) => { setForm((previo) => ({ ...previo, [c.key]: c.key === "telefono" ? soloTelefono(e.target.value) : e.target.value })); if (msg) setErrores((previo) => { const { [c.key]: _, ...resto } = previo; return resto }) }}
        />
        {c.ayuda && <FieldDescription id={`${id}-ayuda`}>{c.ayuda}</FieldDescription>}
        {msg && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{msg}</p>}
      </Field>
    )
  }

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault()
        if (busy) return
        setError(null)
        const parsed = registroInput.safeParse({
          junta: { nombre: form.juntaNombre ?? "", direccion: opcional("direccion"), telefono: opcional("telefono"), correo: opcional("juntaCorreo") },
          solicitante: { primerNombre: form.primerNombre ?? "", segundoNombre: opcional("segundoNombre"), primerApellido: form.primerApellido ?? "", segundoApellido: opcional("segundoApellido"), correo: form.correo ?? "" },
        })
        const telefonoMal = errorTelefono(opcional("telefono") ?? "")
        if (!parsed.success || telefonoMal) {
          const nuevos: Record<string, string> = {}
          if (telefonoMal) nuevos.telefono = telefonoMal
          for (const issue of parsed.success ? [] : parsed.error.issues) {
            const key = CAMPO_DE_RUTA[issue.path.join(".")]
            if (key && !nuevos[key]) nuevos[key] = mensajeDe(todos.find((c) => c.key === key), issue.code)
          }
          setErrores(nuevos)
          setError("Revisa los datos marcados antes de enviar.")
          return
        }
        setErrores({})
        setBusy(true)
        try {
          await publicApi<{ message: string }>("/registro-juntas", { method: "POST", body: jsonBody({ ...parsed.data, junta: { ...parsed.data.junta, telefono: parsed.data.junta.telefono ? normalizarTelefono(parsed.data.junta.telefono) : undefined } }) })
          navigate("/registro/enviada", { state: { correo: parsed.data.solicitante.correo } })
        } catch (reason) {
          if (reason instanceof ApiError && reason.status === 404) setUnavailable(true)
          else setError((reason as Error).message)
        } finally { setBusy(false) }
      }}
    >
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Solicitar registro de junta</h1>
        <p className="text-sm text-muted-foreground">
          Cuéntanos de tu junta y de quién hace la solicitud. Los campos con * son obligatorios; el resto puedes dejarlo vacío y completarlo después.
        </p>
      </div>

      <Seccion titulo="Datos de la junta" descripcion="Cómo se llama la junta y dónde se encuentra.">
        {DATOS_JUNTA.map(campo)}
      </Seccion>
      <Seccion titulo="Datos de quien solicita" descripcion="La persona que representa a la junta y recibirá la respuesta.">
        {DATOS_SOLICITANTE.map(campo)}
      </Seccion>

      <section aria-labelledby="despues-titulo" className="flex flex-col gap-2 border-t pt-6">
        <h2 id="despues-titulo" className="text-base font-semibold">Qué pasará después de enviar</h2>
        <PasosDespues />
        <p className="text-xs text-muted-foreground">No se crea ninguna cuenta ni junta hasta que se apruebe la solicitud.</p>
      </section>

      <div className="flex flex-col gap-3">
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={busy}>{busy ? "Enviando…" : "Enviar solicitud"}</Button>
        <p className="text-sm text-muted-foreground">¿Ya tienes cuenta? <Link to="/login" className="underline">Iniciar sesión</Link></p>
      </div>
    </form>
  )
}
