import { CalendarRangeIcon, CircleAlertIcon, CircleHelpIcon, CopyIcon, DropletIcon, MessageSquareWarningIcon, SendIcon, UsersIcon, WalletIcon } from "lucide-react"
import type { LucideIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { HistorialChats } from "@/components/asistente-ia/historial-chats"
import { MizuAnimado } from "@/components/asistente-ia/mizu-animado"
import { useAuth } from "@/components/auth-provider"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ApiError } from "@/lib/api"
import { avisar } from "@/lib/avisar"
import { consultarAsistenteIA, leerConversacionIA } from "@/lib/modulos/asistente-ia-api"
import { CAPACIDADES, MAX_PREGUNTA_IA, type CodigoCapacidad, type MensajeIA, type MotivoRechazo, type RespuestaIA } from "@/lib/modulos/contratos-asistente-ia"
import { lempiras } from "@/lib/modulos/dinero"

const ICONOS: Record<CodigoCapacidad, LucideIcon> = { "IA-00": CircleHelpIcon, "IA-01": UsersIcon, "IA-02": WalletIcon, "IA-03": CalendarRangeIcon, "IA-04": MessageSquareWarningIcon, "IA-05": DropletIcon }
const TITULOS_RECHAZO: Record<MotivoRechazo, string> = {
  fuera_de_alcance: "Consulta fuera de alcance",
  sin_permiso: "Sin permiso para esta consulta",
  argumentos_invalidos: "Datos de consulta inválidos",
}
const horaLocal = new Intl.DateTimeFormat("es-HN", { hour: "2-digit", minute: "2-digit" })
const CLAVE_HISTORIAL_PLEGADO = "water7.mizu.historialPlegado"

function leerHistorialPlegado() {
  try {
    return localStorage.getItem(CLAVE_HISTORIAL_PLEGADO) === "true"
  } catch {
    return false
  }
}

const fecha = (iso: string) => iso.split("-").reverse().join("/")
const ahora = () => new Date()
const chatNoEncontrado = (error: unknown) => error instanceof ApiError && error.status === 404 && error.code === "NOT_FOUND"

function mensajeError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === "NETWORK_ERROR") return "No se pudo conectar. Revisa tu conexión e inténtalo de nuevo."
    switch (error.status) {
      case 403: return "No tienes acceso al asistente de IA en esta junta."
      case 429: return "Demasiadas consultas, espera un minuto"
      case 502: return "Mizu no está disponible en este momento"
      case 503: return "Mizu no está configurado"
    }
  }
  return "No se pudo completar la consulta. Inténtalo de nuevo."
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string | number }) {
  return <div className="rounded-lg border bg-muted/40 p-3">
    <dt className="text-xs text-muted-foreground">{etiqueta}</dt>
    <dd className="text-xl font-semibold tabular-nums">{valor}</dd>
  </div>
}

function TarjetaRespuesta({ r }: { r: RespuestaIA }) {
  if (r.tipo === "rechazo") {
    return <Card size="sm" className="border-destructive/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm text-destructive"><CircleAlertIcon className="size-4" aria-hidden="true" />{TITULOS_RECHAZO[r.motivo]}</CardTitle>
        <CardDescription>{r.mensaje}</CardDescription>
      </CardHeader>
    </Card>
  }
  if (r.tipo === "ayuda") return null
  const Icono = ICONOS[r.codigo]
  const nombre = CAPACIDADES.find((c) => c.codigo === r.codigo)?.nombre
  return <Card size="sm">
    <CardHeader>
      <CardTitle className="flex items-center gap-2 text-sm"><Icono className="size-4 text-primary" aria-hidden="true" />{nombre}</CardTitle>
    </CardHeader>
    <CardContent>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {r.tipo === "abonados" && <>
          <Dato etiqueta="Total registrado" valor={r.total} />
          <Dato etiqueta="Activos" valor={r.activos} />
          <Dato etiqueta="Inactivos" valor={r.inactivos} />
        </>}
        {r.tipo === "cuentas" && <>
          <Dato etiqueta="Al día" valor={r.alDia} />
          <Dato etiqueta="En mora" valor={r.enMora} />
          <Dato etiqueta="Población" valor={r.poblacion} />
        </>}
        {r.tipo === "reclamos" && <>
          <Dato etiqueta="Abiertos" valor={r.abiertos} />
          <Dato etiqueta="En proceso" valor={r.enProceso} />
          <Dato etiqueta="Resueltos" valor={r.resueltos} />
          <Dato etiqueta="Rechazados" valor={r.rechazados} />
        </>}
        {r.tipo === "servicio" && <>
          <Dato etiqueta="Mantenimientos pendientes" valor={r.mantenimientosPendientes} />
          <Dato etiqueta="En proceso" valor={r.mantenimientosEnProceso} />
          <Dato etiqueta="Interrupciones activas" valor={r.interrupcionesActivas} />
        </>}
        {r.tipo === "recaudacion" && <>
          <Dato etiqueta="Monto recaudado" valor={lempiras(r.monto)} />
          <Dato etiqueta="Pagos válidos" valor={r.pagosValidos} />
          <Dato etiqueta="Período" valor={`${fecha(r.desde)} – ${fecha(r.hasta)}`} />
        </>}
      </dl>
      <p className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{r.tipo === "cuentas" ? `Fecha de corte: ${fecha(r.fechaCorte)}` : r.tipo === "recaudacion" ? "Pagos válidos registrados en el sistema" : `Consultado el ${fecha(r.fechaConsulta)}`}</span>
        <span>{r.codigo}</span>
      </p>
    </CardContent>
  </Card>
}

function Burbuja({ m, estado }: { m: MensajeIA; estado: "reposo" | "alegre" | "confundido" }) {
  const esUsuario = m.rol === "usuario"
  return <div className={`flex gap-3 ${esUsuario ? "flex-row-reverse" : ""}`}>
    {esUsuario
      ? <Avatar className="size-9"><AvatarFallback>Tú</AvatarFallback></Avatar>
      : <MizuAnimado tamano="sm" estado={estado} />}
    <div className={`flex min-w-0 flex-col gap-2 ${esUsuario ? "max-w-[85%] items-end" : "w-full max-w-lg items-start"}`}>
      {!(m.rol === "asistente" && m.respuesta?.tipo === "rechazo" && m.texto === m.respuesta.mensaje) &&
        <div className={`rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap wrap-anywhere ${esUsuario ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{m.texto}</div>}
      {m.rol === "asistente" && m.respuesta && <div className="w-full"><TarjetaRespuesta r={m.respuesta} /></div>}
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        <time dateTime={m.hora.toISOString()}>{horaLocal.format(m.hora)}</time>
        {/* Copiar en todos los mensajes: en los de Mizu copia el resumen en texto (útil para pegarlo en un informe o chat). */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon-xs" aria-label={esUsuario ? "Copiar mensaje" : "Copiar respuesta"}
              onClick={() => {
                void navigator.clipboard.writeText(m.texto).then(() => avisar.exito(esUsuario ? "Mensaje copiado" : "Respuesta copiada"), () => avisar.error("No se pudo copiar"))
              }}>
              <CopyIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{esUsuario ? "Copiar mensaje" : "Copiar respuesta"}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  </div>
}

export default function AsistenteIAPage() {
  const auth = useAuth()
  if (auth.juntaId === null) return null
  return <AsistenteIAContenido key={`${auth.identityKey}:${auth.juntaId}`} juntaId={auth.juntaId} />
}

function AsistenteIAContenido({ juntaId }: { juntaId: number }) {
  // El saludo usa el primer nombre de la cuenta activa; ya viene en la sesión, no requiere cambios en Backend.
  const auth = useAuth()
  const nombre = auth.session?.user.name.trim().split(/\s+/)[0] ?? ""
  // Solo sugiere lo que el rol puede consultar; el servidor vuelve a comprobar cada permiso (V76).
  const capacidades = CAPACIDADES.filter((c) => c.permiso === null || auth.can(c.permiso))
  const [pregunta, setPregunta] = useState("")
  const [mensajes, setMensajes] = useState<MensajeIA[]>([])
  const [activa, setActiva] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const [lectura, setLectura] = useState<"cargando" | "error" | null>(null)
  const [historialPlegado, setHistorialPlegado] = useState(leerHistorialPlegado)
  const [enviando, setEnviando] = useState(false)
  const [turnoPendiente, setTurnoPendiente] = useState<MensajeIA | null>(null)
  const [error, setError] = useState<{ pregunta: string; mensaje: string } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [reaccion, setReaccion] = useState<"reposo" | "alegre" | "confundido">("reposo")
  const campoPregunta = useRef<HTMLTextAreaElement>(null)
  const historial = useRef<HTMLDivElement>(null)
  const envio = useRef<AbortController | null>(null)
  const detalle = useRef<AbortController | null>(null)
  const chatActual = useRef<string | null>(null)
  const siguienteId = useRef(0)
  const ultimoMensaje = mensajes.at(-1)
  const estadoMizu = enviando ? "pensando" : error || aviso || lectura === "error" ? "confundido" : reaccion
  const bienvenida = activa === null && !turnoPendiente
  const envioBloqueado = enviando || lectura !== null
  const actualizarHistorial = () => setRecarga((valor) => valor + 1)

  useEffect(() => () => {
    envio.current?.abort()
    detalle.current?.abort()
  }, [])
  useEffect(() => {
    const lista = historial.current
    if (lista && (mensajes.length > 0 || turnoPendiente)) lista.scrollTop = lista.scrollHeight
  }, [mensajes.length, turnoPendiente, enviando, error])

  function alternarHistorial() {
    const plegado = !historialPlegado
    setHistorialPlegado(plegado)
    try {
      localStorage.setItem(CLAVE_HISTORIAL_PLEGADO, String(plegado))
    } catch {
      // El panel sigue funcionando si el navegador bloquea el almacenamiento.
    }
  }

  function seleccionar(id: string | null) {
    envio.current?.abort()
    detalle.current?.abort()
    envio.current = null
    detalle.current = null
    chatActual.current = id
    setActiva(id)
    setMensajes([])
    setTurnoPendiente(null)
    setPregunta("")
    setError(null)
    setAviso(null)
    setReaccion("reposo")
    setEnviando(false)
    setLectura(null)
  }

  async function abrirChat(id: string) {
    if (chatActual.current === id && lectura !== "error") return
    seleccionar(id)
    const solicitud = new AbortController()
    detalle.current = solicitud
    setLectura("cargando")
    try {
      const chat = await leerConversacionIA(juntaId, id, solicitud.signal)
      if (solicitud.signal.aborted) return
      setMensajes(chat.mensajes.map(({ mensajeId, rol, texto, respuesta, creadoEn }): MensajeIA => ({
        id: mensajeId, rol, texto, respuesta, hora: new Date(creadoEn),
      })))
      setLectura(null)
    } catch (causa) {
      if (solicitud.signal.aborted) return
      if (chatNoEncontrado(causa)) {
        seleccionar(null)
        setAviso("Esta conversación ya no está disponible. Puedes iniciar un nuevo chat.")
        actualizarHistorial()
      } else {
        setLectura("error")
      }
    } finally {
      if (detalle.current === solicitud) detalle.current = null
    }
  }

  async function enviar(borrador: string) {
    const texto = borrador.trim()
    if (envio.current || detalle.current || lectura || !texto || texto.length > MAX_PREGUNTA_IA) return

    const solicitud = new AbortController()
    envio.current = solicitud
    const id = chatActual.current
    const mensaje: MensajeIA = { id: `local-${++siguienteId.current}`, rol: "usuario", texto, hora: ahora() }
    setEnviando(true)
    setError(null)
    setAviso(null)
    setTurnoPendiente(mensaje)
    setPregunta("")

    try {
      const { conversacionId, ...resultado } = await consultarAsistenteIA(juntaId, texto, id, solicitud.signal)
      if (solicitud.signal.aborted) return
      const respuesta: MensajeIA = { id: `local-${++siguienteId.current}`, rol: "asistente", hora: ahora(), ...resultado }
      chatActual.current = conversacionId
      setActiva(conversacionId)
      setMensajes((actuales) => [...actuales, mensaje, respuesta])
      setTurnoPendiente(null)
      setReaccion(resultado.respuesta.tipo === "rechazo" ? "confundido" : "alegre")
      actualizarHistorial()
    } catch (causa) {
      if (solicitud.signal.aborted) return
      setPregunta(borrador)
      if (id && chatNoEncontrado(causa)) {
        seleccionar(null)
        setPregunta(borrador)
        setAviso("Esta conversación ya no está disponible. Tu pregunta quedó en el campo para enviarla en un nuevo chat.")
        actualizarHistorial()
        campoPregunta.current?.focus()
      } else {
        setError({ pregunta: borrador, mensaje: mensajeError(causa) })
      }
    } finally {
      if (!solicitud.signal.aborted) {
        envio.current = null
        setEnviando(false)
        campoPregunta.current?.focus()
      }
    }
  }

  return <div className="@container flex min-w-0 flex-1 flex-col gap-6 px-4 lg:px-6">
    <div className="flex items-center gap-4 pt-1">
      <MizuAnimado tamano="sm" estado={estadoMizu} className="size-14" />
      <div className="space-y-0.5">
        <h1 className="text-2xl font-semibold tracking-tight">Mizu <span className="text-base font-normal text-muted-foreground">· Asistente IA</span></h1>
        <p className="text-sm text-muted-foreground">Pregunta sobre abonados, cuentas y recaudación de tu junta. Solo consulta, no modifica datos.</p>
      </div>
    </div>

    <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-4 transition-[grid-template-columns] duration-200 motion-reduce:transition-none lg:grid-cols-[var(--ancho-historial)_minmax(0,1fr)] lg:grid-rows-[max(30rem,calc(100svh-14rem))_auto] lg:gap-6 xl:@min-[64rem]:grid-cols-[var(--ancho-historial)_minmax(0,1fr)_20rem] xl:@min-[64rem]:grid-rows-[max(30rem,calc(100svh-14rem))] ${historialPlegado ? "[--ancho-historial:3.5rem]" : "[--ancho-historial:18rem]"}`}>
      <HistorialChats juntaId={juntaId} activa={activa} recarga={recarga} onAbrir={(id) => void abrirChat(id)}
        plegado={historialPlegado} onAlternar={alternarHistorial}
        onNuevo={() => seleccionar(null)} onBorrada={(id) => {
          if (chatActual.current === id) seleccionar(null)
          actualizarHistorial()
        }} />
      <Card className="flex h-[calc(100svh-14rem)] min-h-[24rem] min-w-0 flex-col gap-0 py-0 lg:h-full lg:min-h-0">
        <div ref={historial} className="flex flex-1 flex-col gap-6 overflow-y-auto p-5">
          {aviso && <p role="alert" className="rounded-lg border bg-muted px-4 py-3 text-sm">{aviso}</p>}
          {lectura === "cargando" && <div role="status" className="space-y-3">
            <span className="sr-only">Cargando mensajes…</span>
            <Skeleton className="h-10 w-2/3 motion-reduce:animate-none" />
            <Skeleton className="h-24 w-4/5 motion-reduce:animate-none" />
          </div>}
          {lectura === "error" && activa && <Card size="sm" className="border-destructive/40">
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <p role="alert" className="text-sm text-destructive">No se pudo cargar la conversación.</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void abrirChat(activa)}>Reintentar</Button>
            </CardContent>
          </Card>}
          {bienvenida && <section className="flex flex-col items-center gap-3 text-center" aria-label="Bienvenida">
            <MizuAnimado tamano="lg" estado={estadoMizu} />
            <div className="space-y-1">
              <h2 className="text-xl font-medium tracking-tight">{nombre ? `Hola, ${nombre}` : "Hola"}</h2>
              <p className="text-sm text-muted-foreground">¿Cómo puedo ayudarte hoy?</p>
            </div>
          </section>}
          <div className="flex flex-col gap-6" role="log" aria-live="polite" aria-label="Mensajes de Mizu">
            {mensajes.map((m) => <Burbuja key={m.id} m={m} estado={m === ultimoMensaje ? reaccion : "reposo"} />)}
            {turnoPendiente && <Burbuja m={turnoPendiente} estado="reposo" />}
            {enviando && <div>
              <span className="sr-only">Mizu está preparando una respuesta.</span>
              <div className="flex items-start gap-3" aria-hidden="true">
                <MizuAnimado tamano="sm" estado="pensando" />
                <div className="flex w-64 flex-col gap-2 rounded-2xl bg-muted/40 px-4 py-2.5">
                  <Skeleton className="h-4 w-full motion-reduce:animate-none" />
                  <Skeleton className="h-4 w-2/3 motion-reduce:animate-none" />
                </div>
              </div>
            </div>}
          </div>
          {error && <Card size="sm" className="border-destructive/40">
            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <p role="alert" className="text-sm text-destructive">{error.mensaje}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void enviar(error.pregunta)}>Reintentar</Button>
            </CardContent>
          </Card>}
        </div>
        <form className="border-t bg-muted/30 p-4" onSubmit={(e) => { e.preventDefault(); void enviar(pregunta) }}>
          <label htmlFor="ia-pregunta" className="sr-only">Escribe tu consulta</label>
          <div className="flex items-end gap-3">
            <Textarea ref={campoPregunta} id="ia-pregunta" rows={2} maxLength={MAX_PREGUNTA_IA} readOnly={envioBloqueado} className="min-h-12 flex-1 resize-none bg-background" placeholder="Pregunta sobre abonados, mora o recaudación…" value={pregunta} onChange={(e) => setPregunta(e.target.value)} aria-describedby="ia-envio-ayuda"
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return
                e.preventDefault()
                if (!e.repeat) e.currentTarget.form?.requestSubmit()
              }} />
            <Button type="submit" size="lg" className="h-12 px-4 sm:px-6" disabled={envioBloqueado || !pregunta.trim()}><SendIcon /> Enviar</Button>
          </div>
          <p id="ia-envio-ayuda" className="mt-2 text-sm text-muted-foreground">Tu pregunta se procesa con un servicio de IA externo; no escribas datos personales.</p>
        </form>
      </Card>

      <Card role="region" aria-label="Preguntas sugeridas" className="min-w-0 lg:col-start-2 lg:row-start-2 xl:@min-[64rem]:col-start-3 xl:@min-[64rem]:row-start-1">
        <CardHeader>
          <CardTitle className="text-base">Preguntas sugeridas</CardTitle>
          <CardDescription>Toca una para enviarla.</CardDescription>
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible defaultValue={capacidades[0]?.codigo}>
            {capacidades.map((c) => {
              const Icono = ICONOS[c.codigo]
              return <AccordionItem key={c.codigo} value={c.codigo}>
                <AccordionTrigger><span className="flex items-center gap-2"><Icono className="size-4 shrink-0 text-primary" aria-hidden="true" />{c.nombre}</span></AccordionTrigger>
                <AccordionContent>
                  <ul className="flex flex-col gap-2">
                    {c.preguntas.map((p) => <li key={p}>
                      <Button type="button" variant="outline" className="h-auto w-full justify-start whitespace-normal py-2 text-left font-normal"
                        disabled={envioBloqueado} onClick={() => void enviar(p)}>{p}</Button>
                    </li>)}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            })}
          </Accordion>
        </CardContent>
      </Card>
    </div>
  </div>
}
