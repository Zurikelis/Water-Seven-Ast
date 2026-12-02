import { CargandoImagen } from "@/components/estados-carga"
import * as React from "react"
import { ImageIcon, UploadIcon, XIcon } from "lucide-react"
import { FormDrawer } from "@/components/catalogo-drawers"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { api, apiBlob, ApiError, jsonBody } from "@/lib/api"
import { avisarExito } from "@/lib/avisar"
import { categoriasReclamo, estadosReclamo, reclamoSchema, tiposReclamo, type ReclamoApi } from "@/lib/modulos/contratos-reclamos"
import { fechaHora } from "@/lib/modulos/formato"

type Base = { open: boolean; onOpenChange: (open: boolean) => void; base: string; onGuardado: () => void }
const errorFoto = (f: File | null) => f && (!["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size === 0 || f.size > 2097152) ? "Elige una imagen JPEG, PNG o WebP de hasta 2 MiB." : null

/** URL temporal exclusiva del drawer y de su junta; nunca se expone bearer en el src. */
function FotoReclamo({ base, reclamo }: { base: string; reclamo: ReclamoApi }) {
  const [intento, setIntento] = React.useState(0)
  const [foto, setFoto] = React.useState<{ key: string; url: string | null; error: string | null } | null>(null)
  const key = `${base}/${reclamo.reclamoId}:${intento}`
  React.useEffect(() => {
    if (!reclamo.tieneFoto) return
    const controller = new AbortController()
    let url: string | null = null
    void apiBlob(`${base}/${reclamo.reclamoId}/foto`, { signal: controller.signal }).then(blob => {
      if (controller.signal.aborted) return
      url = URL.createObjectURL(blob)
      setFoto({ key, url, error: null })
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setFoto({ key, url: null, error: error instanceof ApiError && error.status === 404 ? "La foto ya no está disponible." : error instanceof Error ? error.message : "No se pudo cargar la foto." })
    })
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
  }, [base, reclamo.reclamoId, reclamo.tieneFoto, key])
  if (!reclamo.tieneFoto) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><ImageIcon className="size-4" /> Sin foto adjunta</p>
  if (foto?.key !== key) return <CargandoImagen nombre="foto" />
  if (foto.error) return <div><p role="alert" className="text-destructive">{foto.error}</p><Button type="button" variant="outline" onClick={() => setIntento(i => i + 1)}>Reintentar foto</Button></div>
  return <img src={foto.url!} alt="Foto del reclamo" className="max-h-64 rounded-md border object-contain" />
}

export function NuevoReclamoDrawer({ open, onOpenChange, base, onGuardado, conexionId, conexionCodigo, reclamo = null }: Base & { conexionId: number; conexionCodigo: string; reclamo?: ReclamoApi | null }) {
  const [actual, setActual] = React.useState(reclamo)
  const [categoria, setCategoria] = React.useState<ReclamoApi["categoria"]>(reclamo?.categoria ?? "reclamo")
  const [tipo, setTipo] = React.useState<ReclamoApi["tipo"]>(reclamo?.tipo ?? "fuga")
  const [descripcion, setDescripcion] = React.useState(reclamo?.descripcion ?? "")
  const [archivo, setArchivo] = React.useState<File | null>(null)
  const [persistido, setPersistido] = React.useState(false)
  const [fotoError, setFotoError] = React.useState<string | null>(null)
  const entrada = React.useRef<HTMLInputElement>(null)
  const [preview, setPreview] = React.useState<string | null>(null)
  React.useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  return <FormDrawer open={open} onOpenChange={onOpenChange} titulo={reclamo ? "Editar reclamo" : "Nuevo reclamo"} descripcion="Registra un reclamo, una solicitud o una consulta del abonado."
    etiquetaGuardar={persistido ? "Reintentar foto" : reclamo ? "Guardar cambios" : "Registrar reclamo"}
    valido={Boolean(descripcion.trim()) && !fotoError && (persistido ? Boolean(archivo) && (actual?.estado === "abierto" || actual?.estado === "en_proceso") : !reclamo || actual?.estado === "abierto")}
    onSubmit={async () => {
      let guardado = actual
      try {
        if (!persistido) {
          guardado = reclamoSchema.parse(await api(`${base}${reclamo ? `/${reclamo.reclamoId}` : ""}`, { method: reclamo ? "PATCH" : "POST", body: jsonBody({ categoria, tipo, descripcion: descripcion.trim(), conexionId }) }))
          setActual(guardado); setPersistido(true)
        }
        if (archivo && guardado) reclamoSchema.parse(await api(`${base}/${guardado.reclamoId}/foto`, { method: "PUT", headers: { "Content-Type": archivo.type }, body: archivo }))
        onGuardado(); avisarExito(reclamo ? "Reclamo actualizado" : "Reclamo registrado")
      } catch (error) {
        if (error instanceof ApiError && error.status === 409 && guardado) {
          try { setActual(reclamoSchema.parse(await api(`${base}/${guardado.reclamoId}`))) } catch { /* Conservar edición y error original. */ }
          onGuardado()
        }
        throw error
      }
    }}>
    {persistido && <p role="status" className="text-sm text-muted-foreground">Reclamo #{actual?.reclamoId} guardado. Solo queda adjuntar la foto; reintenta sin registrar otro reclamo.</p>}
    {actual && actual.estado !== "abierto" && <p role="alert" className="text-destructive">Estado actual: {estadosReclamo[actual.estado]}. La edición se conserva. {persistido && actual.estado === "en_proceso" ? "Puedes reintentar únicamente la foto." : "Este reclamo ya no admite cambios."}</p>}
    <fieldset disabled={persistido} className="flex min-w-0 flex-col gap-6">
      <Field><FieldLabel id="rec-categoria-label">Categoría</FieldLabel><RadioGroup orientation="horizontal" aria-labelledby="rec-categoria-label" value={categoria} onValueChange={v => setCategoria(v as ReclamoApi["categoria"])} className="flex flex-wrap gap-6">{Object.entries(categoriasReclamo).map(([v, t]) => <div key={v} className="flex items-center gap-2"><RadioGroupItem value={v} id={`rec-categoria-${v}`} /><Label htmlFor={`rec-categoria-${v}`}>{t}</Label></div>)}</RadioGroup></Field>
      <Field><FieldLabel htmlFor="rec-tipo">Tipo de problema</FieldLabel><Select value={tipo} onValueChange={v => setTipo(v as ReclamoApi["tipo"])} disabled={persistido}><SelectTrigger id="rec-tipo"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(tiposReclamo).map(([v, t]) => <SelectItem key={v} value={v}>{t}</SelectItem>)}</SelectContent></Select></Field>
      <Field><FieldLabel htmlFor="rec-conexion">Conexión</FieldLabel><Input id="rec-conexion" value={conexionCodigo} readOnly /></Field>
      <Field><FieldLabel htmlFor="rec-descripcion">Descripción</FieldLabel><Textarea id="rec-descripcion" required maxLength={500} value={descripcion} onChange={e => setDescripcion(e.target.value)} aria-invalid={descripcion !== "" && !descripcion.trim()} />{descripcion !== "" && !descripcion.trim() && <FieldDescription role="alert" className="text-destructive">Escribe la descripción: no puede quedar solo con espacios.</FieldDescription>}</Field>
    </fieldset>
    <Field><FieldLabel htmlFor="rec-foto">Foto (opcional)</FieldLabel><FieldDescription>Una imagen JPEG, PNG o WebP de hasta 2 MiB. La nueva foto reemplaza la anterior.</FieldDescription>
      <input id="rec-foto" ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => { const f = e.target.files?.[0]; if (!f) return; const error = errorFoto(f); setFotoError(error); if (!error) { setArchivo(f); setPreview(URL.createObjectURL(f)) } else e.target.value = "" }} />
      <Button type="button" variant="outline" className="border-dashed" onClick={() => entrada.current?.click()}><UploadIcon /> {archivo || actual?.tieneFoto ? "Cambiar foto" : "Adjuntar foto"}</Button>
      {fotoError && <><p role="alert" className="text-destructive">{fotoError}</p><Button type="button" variant="outline" onClick={() => { setArchivo(null); setPreview(null); setFotoError(null); if (entrada.current) entrada.current.value = "" }}>Descartar foto</Button></>}
      {archivo && preview && <div className="relative w-fit"><img src={preview} alt="Foto adjunta" className="size-16 rounded-md border object-cover" /><Button type="button" variant="secondary" size="icon" className="absolute -top-2 -right-2 size-5 rounded-full" onClick={() => { setArchivo(null); setPreview(null); setFotoError(null); if (entrada.current) entrada.current.value = "" }}><XIcon /><span className="sr-only">Quitar foto seleccionada</span></Button></div>}
    </Field>
  </FormDrawer>
}

export function GestionarReclamoDrawer({ open, onOpenChange, base, onGuardado, reclamo, puedeResponder, puedeFoto }: Base & { reclamo: ReclamoApi; puedeResponder: boolean; puedeFoto: boolean }) {
  const [actual, setActual] = React.useState(reclamo)
  const [estado, setEstado] = React.useState<"en_proceso" | "resuelto" | "rechazado">(reclamo.estado === "abierto" ? "en_proceso" : "resuelto")
  const [respuesta, setRespuesta] = React.useState(reclamo.respuesta ?? "")
  const [archivo, setArchivo] = React.useState<File | null>(null)
  const final = actual.estado === "resuelto" || actual.estado === "rechazado"
  const opciones: ("en_proceso" | "resuelto" | "rechazado")[] = actual.estado === "abierto" ? ["en_proceso", "resuelto", "rechazado"] : ["resuelto", "rechazado"]
  return <FormDrawer open={open} onOpenChange={onOpenChange} titulo={`${categoriasReclamo[actual.categoria]} #${actual.reclamoId}`} descripcion={final ? "Este reclamo finalizó y ya no se puede modificar." : "Actualiza el estado y registra la respuesta al abonado."} etiquetaGuardar={archivo ? "Guardar foto" : "Guardar respuesta"}
    valido={!final && !errorFoto(archivo) && (archivo ? puedeFoto : puedeResponder && opciones.includes(estado) && (estado === "en_proceso" || Boolean(respuesta.trim())))}
    onSubmit={async () => {
      try {
        const value = archivo ? await api(`${base}/${actual.reclamoId}/foto`, { method: "PUT", headers: { "Content-Type": archivo.type }, body: archivo }) : await api(`${base}/${actual.reclamoId}/respuesta`, { method: "POST", body: jsonBody({ estado, ...(respuesta.trim() ? { respuesta: respuesta.trim() } : {}) }) })
        reclamoSchema.parse(value); onGuardado(); avisarExito(archivo ? "Foto guardada" : "Respuesta registrada")
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          try { setActual(reclamoSchema.parse(await api(`${base}/${actual.reclamoId}`))) } catch { /* Conservar formulario y error original. */ }
          onGuardado()
        }
        throw error
      }
    }}>
    <div className="flex flex-col gap-1"><p className="text-sm text-muted-foreground">Descripción</p><p className="text-sm">{actual.descripcion}</p><p className="text-sm text-muted-foreground">{tiposReclamo[actual.tipo]} · {fechaHora(actual.fecha)} · Registrado por usuario #{actual.usuarioId}</p></div>
    <FotoReclamo base={base} reclamo={actual} />
    <div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Estado actual</span><Badge variant={actual.estado === "resuelto" ? "default" : actual.estado === "en_proceso" ? "secondary" : "outline"}>{estadosReclamo[actual.estado]}</Badge></div>
    {actual.respuesta && <p className="text-sm">Respuesta registrada: {actual.respuesta}{actual.fechaRespuesta && ` · ${fechaHora(actual.fechaRespuesta)}`}</p>}
    {puedeResponder && !final && <><Field><FieldLabel htmlFor="rec-estado">Estado</FieldLabel><Select value={estado} onValueChange={v => setEstado(v as typeof estado)}><SelectTrigger id="rec-estado"><SelectValue /></SelectTrigger><SelectContent>{opciones.map(e => <SelectItem key={e} value={e}>{estadosReclamo[e]}</SelectItem>)}</SelectContent></Select></Field><Field><FieldLabel htmlFor="rec-respuesta">Respuesta</FieldLabel><Textarea id="rec-respuesta" maxLength={500} value={respuesta} onChange={e => setRespuesta(e.target.value)} aria-required={estado !== "en_proceso"} aria-invalid={estado !== "en_proceso" && !respuesta.trim()} />{estado !== "en_proceso" && !respuesta.trim() && <FieldDescription role="alert" className="text-destructive">{respuesta === "" ? "La respuesta es obligatoria para resolver o rechazar." : "Escribe la respuesta: no puede quedar solo con espacios."}</FieldDescription>}<FieldDescription>Obligatoria para resolver o rechazar.</FieldDescription></Field></>}
    {final && respuesta && <Field><FieldLabel htmlFor="rec-respuesta-conservada">Respuesta</FieldLabel><Textarea id="rec-respuesta-conservada" value={respuesta} readOnly /></Field>}
    {puedeFoto && !final && <Field><FieldLabel htmlFor="rec-reemplazo">Cambiar foto</FieldLabel><Input id="rec-reemplazo" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setArchivo(e.target.files?.[0] ?? null)} /><FieldDescription>Guarda la foto antes de responder. Una imagen de hasta 2 MiB.</FieldDescription>{errorFoto(archivo) && <p role="alert" className="text-destructive">{errorFoto(archivo)}</p>}</Field>}
  </FormDrawer>
}
