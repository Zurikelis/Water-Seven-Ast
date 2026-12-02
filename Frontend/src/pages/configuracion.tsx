import { CargandoFormulario } from "@/components/estados-carga"
import * as React from "react"
import { SaveIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useApiResource } from "@/hooks/use-api-resource"
import { api, jsonBody } from "@/lib/api"
import { aDinero } from "@/lib/modulos/dinero"
import { errorCorreo, errorTelefono, normalizarTelefono, soloDigitos, soloDinero, soloTelefono } from "@/lib/validaciones"
import { avisarExito } from "@/lib/avisar"
import type { ApiConfiguracion, ApiJunta } from "@/lib/operaciones-api"
import { TituloModulo } from "@/components/ayuda-tutorial"

/** Sección de la página: título y explicación a la izquierda, campos a la derecha; separadas por una línea, sin tarjeta. */
function Seccion({ titulo, descripcion, children }: { titulo: string; descripcion: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 border-t py-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-12">
      <div className="space-y-1.5">
        <h2 className="text-base font-semibold">{titulo}</h2>
        <p className="text-sm text-muted-foreground">{descripcion}</p>
      </div>
      <div className="max-w-xl">{children}</div>
    </section>
  )
}

/** Guardar con un solo envío a la vez; un error del servidor conserva lo escrito y se muestra junto al botón. */
function useGuardado(guardar: () => Promise<void>, alTerminar: () => void) {
  const [ocupado, setOcupado] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const enviando = React.useRef(false)
  async function enviar(evento: React.FormEvent) {
    evento.preventDefault()
    if (enviando.current) return
    enviando.current = true
    setOcupado(true)
    setError(null)
    try { await guardar(); alTerminar() } catch (razon) { setError((razon as Error).message) } finally { enviando.current = false; setOcupado(false) }
  }
  return { ocupado, error, enviar }
}

function PieDeFormulario({ ocupado, error, valido, etiqueta }: { ocupado: boolean; error: string | null; valido: boolean; etiqueta: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button type="submit" disabled={!valido || ocupado}><SaveIcon /> {ocupado ? "Guardando…" : etiqueta}</Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

function DatosJunta({ inicial, editable, alGuardar }: { inicial: ApiJunta; editable: boolean; alGuardar: () => void }) {
  const [form, setForm] = React.useState({
    nombre: inicial.nombre, direccion: inicial.direccion ?? "", personeriaJuridica: inicial.personeriaJuridica ?? "", telefono: inicial.telefono ?? "", correo: inicial.correo ?? "",
  })
  const campos = [
    { clave: "nombre", etiqueta: "Nombre de la junta *", max: 150 }, { clave: "direccion", etiqueta: "Dirección", max: 250 },
    { clave: "personeriaJuridica", etiqueta: "Personería jurídica", max: 100 }, { clave: "telefono", etiqueta: "Teléfono", max: 20 }, { clave: "correo", etiqueta: "Correo", max: 120 },
  ] as const
  const { ocupado, error, enviar } = useGuardado(async () => {
    await api(`/juntas/${inicial.id}`, { method: "PATCH", body: jsonBody({ ...form, nombre: form.nombre.trim(), telefono: normalizarTelefono(form.telefono) || null, correo: form.correo.trim() || null }) })
  }, () => { avisarExito("Datos de la junta guardados"); alGuardar() })
  return (
    <form onSubmit={enviar} aria-busy={ocupado}>
      <fieldset disabled={!editable || ocupado} className="contents">
        <FieldGroup>
          {campos.map((c) => (
            <Field key={c.clave}>
              <FieldLabel htmlFor={`junta-${c.clave}`}>{c.etiqueta}</FieldLabel>
              <Input id={`junta-${c.clave}`} type={c.clave === "correo" ? "email" : "text"} maxLength={c.max} aria-invalid={c.clave === "correo" ? Boolean(errorCorreo(form.correo)) : c.clave === "telefono" ? Boolean(errorTelefono(form.telefono)) : undefined} value={form[c.clave]} onChange={(e) => setForm({ ...form, [c.clave]: c.clave === "telefono" ? soloTelefono(e.target.value) : e.target.value })} />
              {c.clave === "telefono" && errorTelefono(form.telefono) && <FieldDescription role="alert" className="text-destructive">{errorTelefono(form.telefono)}</FieldDescription>}
              {c.clave === "correo" && errorCorreo(form.correo) && <FieldDescription role="alert" className="text-destructive">{errorCorreo(form.correo)}</FieldDescription>}
            </Field>
          ))}
          {editable && <PieDeFormulario ocupado={ocupado} error={error} valido={form.nombre.trim().length > 0 && !errorCorreo(form.correo) && !errorTelefono(form.telefono)} etiqueta="Guardar datos" />}
        </FieldGroup>
      </fieldset>
    </form>
  )
}

const ENTERO = /^\d+$/

function ReglasCobro({ inicial, juntaId, editable, alGuardar }: { inicial: ApiConfiguracion; juntaId: number; editable: boolean; alGuardar: () => void }) {
  const [form, setForm] = React.useState({
    mesesSuspension: String(inicial.mesesSuspension), diaVencimientoMes: String(inicial.diaVencimientoMes), costoReconexion: inicial.costoReconexion, costoPegue: inicial.costoPegue,
  })
  const mesesOk = ENTERO.test(form.mesesSuspension) && Number(form.mesesSuspension) >= 1 && Number(form.mesesSuspension) <= 32767
  const diaOk = ENTERO.test(form.diaVencimientoMes) && Number(form.diaVencimientoMes) >= 1 && Number(form.diaVencimientoMes) <= 28
  const reconexionOk = aDinero(form.costoReconexion) !== null
  const pegueOk = aDinero(form.costoPegue) !== null
  const { ocupado, error, enviar } = useGuardado(async () => {
    await api(`/juntas/${juntaId}/configuracion`, {
      method: "PUT",
      body: jsonBody({ mesesSuspension: Number(form.mesesSuspension), diaVencimientoMes: Number(form.diaVencimientoMes), moneda: inicial.moneda, costoReconexion: aDinero(form.costoReconexion) ?? form.costoReconexion, costoPegue: aDinero(form.costoPegue) ?? form.costoPegue }),
    })
  }, () => { avisarExito("Reglas de cobro guardadas"); alGuardar() })
  const invalido = (ok: boolean, tocado: string) => tocado !== "" && !ok
  return (
    <form onSubmit={enviar} aria-busy={ocupado}>
      <fieldset disabled={!editable || ocupado} className="contents">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="config-meses">Meses de mora para suspender *</FieldLabel>
            <Input id="config-meses" inputMode="numeric" maxLength={5} value={form.mesesSuspension} aria-invalid={invalido(mesesOk, form.mesesSuspension)} onChange={(e) => setForm({ ...form, mesesSuspension: soloDigitos(e.target.value) })} />
            {!mesesOk && <FieldDescription role="alert" className="text-destructive">{form.mesesSuspension === "" ? "Este dato es obligatorio." : "Escribe un número de meses entre 1 y 32767."}</FieldDescription>}
            <FieldDescription>
              Una conexión con {mesesOk ? form.mesesSuspension : "N"} {form.mesesSuspension === "1" ? "mes adeudado" : "meses adeudados"} pasa a «A suspender» en Abonados y en el Dashboard.
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="config-dia">Día de vencimiento mensual (1-28) *</FieldLabel>
            <Input id="config-dia" inputMode="numeric" maxLength={2} value={form.diaVencimientoMes} aria-invalid={invalido(diaOk, form.diaVencimientoMes)} onChange={(e) => setForm({ ...form, diaVencimientoMes: soloDigitos(e.target.value) })} />
            {!diaOk && <FieldDescription role="alert" className="text-destructive">{form.diaVencimientoMes === "" ? "Este dato es obligatorio." : "Escribe un día del 1 al 28."}</FieldDescription>}
            <FieldDescription>Las mensualidades vencen este día de cada mes; después de esa fecha cuentan como mora.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="config-moneda">Moneda</FieldLabel>
            <Input id="config-moneda" value={inicial.moneda} readOnly disabled />
          </Field>
          <Field>
            <FieldLabel htmlFor="config-costoReconexion">Costo de reconexión (L) *</FieldLabel>
            <Input id="config-costoReconexion" inputMode="decimal" maxLength={16} value={form.costoReconexion} aria-invalid={invalido(reconexionOk, form.costoReconexion)} onChange={(e) => setForm({ ...form, costoReconexion: soloDinero(e.target.value) })} />
            {!reconexionOk && <FieldDescription role="alert" className="text-destructive">{form.costoReconexion === "" ? "Este dato es obligatorio." : "Escribe un monto con hasta dos decimales, por ejemplo 150.00 (la coma solo separa miles)."}</FieldDescription>}
            <FieldDescription>Se carga al reconectar una conexión suspendida.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="config-costoPegue">Costo de pegue (L) *</FieldLabel>
            <Input id="config-costoPegue" inputMode="decimal" maxLength={16} value={form.costoPegue} aria-invalid={invalido(pegueOk, form.costoPegue)} onChange={(e) => setForm({ ...form, costoPegue: soloDinero(e.target.value) })} />
            {!pegueOk && <FieldDescription role="alert" className="text-destructive">{form.costoPegue === "" ? "Este dato es obligatorio." : "Escribe un monto con hasta dos decimales, por ejemplo 150.00 (la coma solo separa miles)."}</FieldDescription>}
            <FieldDescription>Cargo por conectar una conexión nueva. Hasta dos decimales.</FieldDescription>
          </Field>
          {editable && <PieDeFormulario ocupado={ocupado} error={error} valido={mesesOk && diaOk && reconexionOk && pegueOk} etiqueta="Guardar reglas" />}
        </FieldGroup>
      </fieldset>
    </form>
  )
}

/** Configuración de la junta de la sesión (hallazgo QA M-04): datos generales y reglas de cobro y mora. */
export default function ConfiguracionPage() {
  const auth = useAuth()
  const editable = auth.can("juntas.editar")
  const ruta = auth.juntaId ? `/juntas/${auth.juntaId}` : null
  const junta = useApiResource<ApiJunta>(ruta, auth.identityKey)
  const config = useApiResource<ApiConfiguracion>(ruta ? `${ruta}/configuracion` : null, auth.identityKey)
  const recargar = () => { junta.reload(); config.reload(); auth.reloadJuntas() }
  const cargando = junta.loading || config.loading
  const error = junta.error ?? config.error

  return (
    <div className="flex flex-1 flex-col gap-2 px-4 lg:px-6">
      <div className="space-y-1 pt-1 pb-4">
        <TituloModulo modulo="configuracion">Configuración de la junta</TituloModulo>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Los datos que se imprimen en los recibos y las reglas que gobiernan los cobros, la mora y las suspensiones.
          {!editable && " Tu cuenta puede consultarlos, pero no cambiarlos."}
        </p>
      </div>

      {cargando && <CargandoFormulario nombre="la configuración" campos={5} />}
      {!cargando && error && (
        <div role="alert" className="space-y-2">
          <p className="text-destructive">{error}</p>
          <Button variant="outline" onClick={recargar}>Volver a intentar</Button>
        </div>
      )}
      {!cargando && !error && junta.data && config.data && (
        <>
          <Seccion titulo="Datos de la junta" descripcion="Se imprimen en el encabezado de cada recibo de cobro.">
            <DatosJunta key={JSON.stringify(junta.data)} inicial={junta.data} editable={editable} alGuardar={recargar} />
          </Seccion>
          <Seccion titulo="Cobros y mora" descripcion="Reglas que se aplican a todas las conexiones de la junta.">
            <ReglasCobro key={JSON.stringify(config.data)} inicial={config.data} juntaId={junta.data.id} editable={editable} alGuardar={recargar} />
          </Seccion>
        </>
      )}
    </div>
  )
}
