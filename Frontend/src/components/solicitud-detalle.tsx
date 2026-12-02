import { errorDni, soloDigitos } from "@/lib/validaciones"
import * as React from "react"
import { BuildingIcon, CheckIcon, ClockIcon, MailIcon, MapPinIcon, PhoneIcon, UserIcon, XIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { useConfirmarDescarte } from "@/components/descartar-cambios"
import { CargandoFormulario } from "@/components/estados-carga"
import { Ficha, FichaAcciones, FichaDato, FichaDatos, FichaDrawer, FichaPie, FichaSeccion, FichaTitular } from "@/components/ficha"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useApiResource } from "@/hooks/use-api-resource"
import { api, jsonBody } from "@/lib/api"
import type { Solicitud } from "@/lib/registro"

export const ETIQUETA_SOLICITUD = { pendiente: "Pendiente", aprobada: "Aprobada", rechazada: "Rechazada" } as const
const ICONO_ESTADO = { pendiente: ClockIcon, aprobada: CheckIcon, rechazada: XIcon } as const
const VARIANTE_ESTADO = { pendiente: "secondary", aprobada: "default", rechazada: "destructive" } as const

export function EstadoSolicitud({ estado }: { estado: Solicitud["estado"] }) {
  const Icono = ICONO_ESTADO[estado]
  return <Badge variant={VARIANTE_ESTADO[estado]} className="gap-1"><Icono aria-hidden="true" />{ETIQUETA_SOLICITUD[estado]}</Badge>
}

export const nombreSolicitante = (s: Solicitud["solicitante"]) => [s.primerNombre, s.segundoNombre, s.primerApellido, s.segundoApellido].filter(Boolean).join(" ")
const fechaHora = (iso: string) => new Date(iso).toLocaleString("es-HN", { dateStyle: "long", timeStyle: "short" })
const vacio = (texto: string) => <span className="text-muted-foreground">{texto}</span>

/** Detalle de una solicitud de registro: ficha con los datos y, dentro de ella, aprobar o rechazar con su confirmación. */
export function SolicitudDetalle({ id, onClose, onSaved }: { id: number; onClose: () => void; onSaved: (message: string) => void }) {
  const auth = useAuth()
  const resource = useApiResource<Solicitud>(`/solicitudes-registro/${id}`, auth.identityKey)
  const [mode, setMode] = React.useState<"aprobacion" | "rechazo" | null>(null)
  const [dni, setDni] = React.useState("")
  const [motivo, setMotivo] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const row = resource.data
  const descarte = useConfirmarDescarte((open) => { if (!open) onClose() })
  const iniciales = row ? `${row.solicitante.primerNombre[0] ?? ""}${row.solicitante.primerApellido[0] ?? ""}`.toUpperCase() : ""

  const resolver = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy || !mode) return
    setBusy(true); setError(null)
    try {
      const result = await api<{ correoEnviado?: boolean }>(`/solicitudes-registro/${id}/${mode}`, { method: "POST", body: jsonBody(mode === "aprobacion" ? { dni } : { motivo: motivo.trim() }) })
      onSaved(mode === "rechazo" ? "Solicitud rechazada" : result.correoEnviado === false ? "Junta aprobada. Correo pendiente: usa el reinicio administrativo de contraseña." : "Junta aprobada. Se intentó enviar el correo de acceso.")
      onClose()
    } catch (reason) { setError((reason as Error).message) } finally { setBusy(false) }
  }

  return (
    <FichaDrawer open onOpenChange={(open) => { if (!busy) descarte.onOpenChange(open) }} titulo={`Solicitud de registro #${id}`} descripcion="Revisión exclusiva del superadministrador." propsContenido={descarte.propsContenido} antes={descarte.dialogo}>
      {resource.loading && <CargandoFormulario nombre="solicitud" campos={4} />}
      {resource.error && <div role="alert" className="flex flex-col items-start gap-2"><p className="text-destructive">{resource.error}</p><Button variant="outline" onClick={resource.reload}>Reintentar</Button></div>}
      {row && (
        <Ficha etiqueta={`Ficha de la solicitud ${id}`} estado={<EstadoSolicitud estado={row.estado} />}>
          <FichaTitular sobre={`Solicitud n.º ${row.solicitudId} · Recibida el ${fechaHora(row.fechaSolicitud)}`} titulo={`Quieren registrar la junta «${row.junta.nombre}»`} texto="Revisa los datos. Al aprobar se crean la junta y su administrador; al rechazar no se crea nada." />
          <FichaSeccion titulo="Junta">
            <FichaDatos>
              <FichaDato icono={BuildingIcon} etiqueta="Nombre">{row.junta.nombre}</FichaDato>
              <FichaDato icono={MapPinIcon} etiqueta="Dirección">{row.junta.direccion ?? vacio("Sin dirección")}</FichaDato>
              <FichaDato icono={PhoneIcon} etiqueta="Teléfono">{row.junta.telefono ?? vacio("Sin teléfono")}</FichaDato>
              <FichaDato icono={MailIcon} etiqueta="Correo de la junta">{row.junta.correo ?? vacio("Sin correo")}</FichaDato>
            </FichaDatos>
          </FichaSeccion>
          <FichaSeccion titulo="Persona solicitante">
            <div className="flex items-center gap-3 pt-1">
              <Avatar className="size-11"><AvatarFallback>{iniciales || <UserIcon aria-hidden="true" />}</AvatarFallback></Avatar>
              <div className="min-w-0"><p className="truncate font-medium">{nombreSolicitante(row.solicitante)}</p><p className="truncate text-sm text-muted-foreground">{row.solicitante.correo}</p></div>
            </div>
          </FichaSeccion>
          <FichaSeccion titulo="Seguimiento">
            <FichaDatos>
              <FichaDato etiqueta="Desde la IP">{row.ipSolicitud ?? vacio("No conservada")}</FichaDato>
              {row.resueltoEn && <FichaDato etiqueta="Resuelta">{fechaHora(row.resueltoEn)} · usuario n.º {row.resueltoPor}</FichaDato>}
              {row.motivoRechazo && <FichaDato etiqueta="Motivo del rechazo">{row.motivoRechazo}</FichaDato>}
            </FichaDatos>
          </FichaSeccion>
          {row.estado === "pendiente" && (
            <FichaAcciones titulo="¿Qué quieres hacer con esta solicitud?">
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy} variant={mode === "aprobacion" ? "default" : "outline"} aria-pressed={mode === "aprobacion"} onClick={() => { setMode("aprobacion"); setError(null) }}><CheckIcon />Aprobar solicitud</Button>
                <Button disabled={busy} variant={mode === "rechazo" ? "destructive" : "outline"} aria-pressed={mode === "rechazo"} onClick={() => { setMode("rechazo"); setError(null) }}><XIcon />Rechazar solicitud</Button>
              </div>
              {mode && (
                <form className="flex flex-col gap-4 border-t pt-4" onSubmit={resolver}>
                  <FieldDescription>{mode === "aprobacion" ? "Confirma la aprobación: se crean la junta y su administrador, con cambio obligatorio de contraseña. La clave temporal se envía por correo." : "Confirma el rechazo indicando un motivo. No se crea ninguna cuenta ni junta."}</FieldDescription>
                  {mode === "aprobacion"
                    ? <Field><FieldLabel htmlFor="aprobacion-dni">DNI del administrador</FieldLabel><Input id="aprobacion-dni" aria-invalid={Boolean(errorDni(dni))} required inputMode="numeric" pattern="[0-9]{13}" maxLength={13} disabled={busy} value={dni} onChange={(e) => setDni(soloDigitos(e.target.value))} />{errorDni(dni) ? <FieldDescription role="alert" className="text-destructive">{errorDni(dni)}</FieldDescription> : <FieldDescription>13 dígitos, sin guiones.</FieldDescription>}</Field>
                    : <Field><FieldLabel htmlFor="rechazo-motivo">Motivo del rechazo</FieldLabel><Textarea id="rechazo-motivo" required maxLength={200} disabled={busy} value={motivo} onChange={(e) => setMotivo(e.target.value)} /><FieldDescription>{motivo.length}/200</FieldDescription></Field>}
                  {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" variant={mode === "rechazo" ? "destructive" : "default"} disabled={busy || (mode === "aprobacion" ? !/^\d{13}$/.test(dni) : !motivo.trim())}>{busy ? "Resolviendo…" : mode === "aprobacion" ? "Confirmar aprobación" : "Confirmar rechazo"}</Button>
                    <Button type="button" variant="ghost" disabled={busy} onClick={() => { setMode(null); setError(null) }}>Volver</Button>
                  </div>
                </form>
              )}
            </FichaAcciones>
          )}
          <FichaPie>Este resumen es solo para el equipo de Water Seven. Los datos de la persona solicitante no se comparten.</FichaPie>
        </Ficha>
      )}
    </FichaDrawer>
  )
}
