import { CalendarRangeIcon, CircleAlertIcon, CopyIcon, SendIcon, UsersIcon, WalletIcon } from "lucide-react"
import type { LucideIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { avisar } from "@/lib/avisar"
import { CAPACIDADES, CONVERSACION_EJEMPLO, type CodigoCapacidad, type MensajeIA, type RespuestaIA } from "@/lib/modulos/ia-mock"

// MAQUETADO: sin lógica. Todo lo que se ve sale de datos de ejemplo (lib/modulos/ia-mock.ts).
//
// Decisiones de diseño:
// - Proximidad: dentro de un mensaje, texto y tarjeta van pegados (gap-2); entre mensajes hay más aire (gap-6).
// - Semejanza: todas las tarjetas de respuesta comparten estructura; todas las preguntas sugeridas, el mismo botón.
// - Figura y fondo: lienzo → tarjeta de conversación (borde sutil) → burbujas (muted / primary) → tarjetas de dato.
// - Región común: conversación en una sola tarjeta; sugerencias en otra. Sin cabeceras redundantes.
// - Continuidad: avatar a la izquierda para el asistente, a la derecha para la persona; datos alineados en rejilla.
// - Hick/Miller: tres capacidades en acordeón (una abierta) con 4 preguntas como máximo cada una.
// - Fitts: botón Enviar grande, al lado del campo y al alcance del pulgar.
// - Tesler: el campo ya trae un ejemplo y las sugerencias se envían con un toque.

const ICONOS: Record<CodigoCapacidad, LucideIcon> = { "IA-01": UsersIcon, "IA-02": WalletIcon, "IA-03": CalendarRangeIcon }
const AVATAR_ASISTENTE = "/asistente-ia.png"

const fecha = (iso: string) => iso.split("-").reverse().join("/")
const lempiras = (monto: string) => `L ${Number(monto).toLocaleString("es-HN", { minimumFractionDigits: 2 })}`

function AvatarAsistente({ className }: { className?: string }) {
  return <Avatar className={className}><AvatarImage src={AVATAR_ASISTENTE} alt="Mizu, asistente IA" /><AvatarFallback>Mizu</AvatarFallback></Avatar>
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
        <CardTitle className="flex items-center gap-2 text-sm text-destructive"><CircleAlertIcon className="size-4" aria-hidden="true" />Consulta fuera de alcance</CardTitle>
        <CardDescription>{r.mensaje}</CardDescription>
      </CardHeader>
    </Card>
  }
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
        {r.tipo === "recaudacion" && <>
          <Dato etiqueta="Monto recaudado" valor={lempiras(r.monto)} />
          <Dato etiqueta="Pagos válidos" valor={r.pagosValidos} />
          <Dato etiqueta="Período" valor={`${fecha(r.desde)} – ${fecha(r.hasta)}`} />
        </>}
      </dl>
      <p className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{r.tipo === "cuentas" ? `Fecha de corte: ${fecha(r.fechaCorte)}` : r.tipo === "abonados" ? `Consultado el ${fecha(r.fechaConsulta)}` : "Pagos válidos registrados en el sistema"}</span>
        <span className="opacity-60">{r.codigo}</span>
      </p>
    </CardContent>
  </Card>
}

function Burbuja({ m }: { m: MensajeIA }) {
  const esUsuario = m.rol === "usuario"
  return <div className={`flex gap-3 ${esUsuario ? "flex-row-reverse" : ""}`}>
    {esUsuario
      ? <Avatar className="size-9"><AvatarFallback>Tú</AvatarFallback></Avatar>
      : <AvatarAsistente className="size-9" />}
    <div className={`flex flex-col gap-2 ${esUsuario ? "max-w-[85%] items-end" : "w-full max-w-lg items-start"}`}>
      <div className={`rounded-2xl px-4 py-2.5 text-sm ${esUsuario ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{m.texto}</div>
      {m.rol === "asistente" && <div className="w-full"><TarjetaRespuesta r={m.respuesta} /></div>}
      <div className="flex items-center gap-1 text-xs text-muted-foreground">
        <span>{m.hora}</span>
        {/* Copiar en todos los mensajes: en los de Mizu copia el resumen en texto (útil para pegarlo en un informe o chat). */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon-xs" aria-label={esUsuario ? "Copiar mensaje" : "Copiar respuesta"}
              onClick={() => { void navigator.clipboard.writeText(m.texto).then(() => avisar.exito(esUsuario ? "Mensaje copiado" : "Respuesta copiada"), () => avisar.error("No se pudo copiar")) }}>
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
  // El saludo usa el primer nombre de la cuenta activa; ya viene en la sesión, no requiere cambios en Backend.
  const auth = useAuth()
  const nombre = auth.session?.user.name.trim().split(/\s+/)[0] ?? ""
  return <div className="flex flex-1 flex-col gap-6 px-4 lg:px-6">
    <div className="flex items-center gap-4 pt-1">
      <AvatarAsistente className="size-14" />
      <div className="space-y-0.5">
        <h1 className="text-2xl font-semibold tracking-tight">Mizu <span className="text-base font-normal text-muted-foreground">· Asistente IA</span></h1>
        <p className="text-sm text-muted-foreground">Pregunta sobre abonados, cuentas y recaudación de tu junta. Solo consulta, no modifica datos.</p>
      </div>
    </div>

    <div className="grid flex-1 items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <Card className="flex h-[calc(100svh-14rem)] min-h-[30rem] flex-col gap-0 py-0">
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-5" role="log" aria-live="polite" aria-label="Mensajes de Mizu">
          {/* Bienvenida: con el chat funcional es el estado inicial (sin mensajes); aquí se muestra arriba de la conversación de ejemplo. */}
          <section className="flex flex-col items-center gap-3 border-b pb-6 text-center" aria-label="Bienvenida">
            <AvatarAsistente className="size-20" />
            <div className="space-y-1">
              <h2 className="text-xl font-medium tracking-tight">{nombre ? `Hola, ${nombre}` : "Hola"}</h2>
              <p className="text-sm text-muted-foreground">¿Cómo puedo ayudarte hoy?</p>
            </div>
            <ul className="mt-1 flex flex-wrap justify-center gap-2">
              {CAPACIDADES.map((c) => <li key={c.codigo}><Button type="button" variant="outline" size="sm" className="h-auto whitespace-normal py-1.5 font-normal">{c.preguntas[0]}</Button></li>)}
            </ul>
          </section>
          {CONVERSACION_EJEMPLO.map((m) => <Burbuja key={m.id} m={m} />)}
          {/* Estado de carga de ejemplo: se mostraría mientras el backend responde. */}
          <div className="flex gap-3" aria-hidden="true">
            <AvatarAsistente className="size-9" />
            <div className="flex w-64 flex-col gap-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /></div>
          </div>
        </div>
        <form className="flex items-end gap-3 border-t bg-muted/30 p-4" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="ia-pregunta" className="sr-only">Escribe tu consulta</label>
          <Textarea id="ia-pregunta" rows={2} maxLength={500} className="min-h-12 flex-1 resize-none bg-background" placeholder="Pregunta sobre abonados, mora o recaudación…" />
          <Button type="submit" size="lg" className="h-12 px-6" disabled><SendIcon /> Enviar</Button>
        </form>
      </Card>

      <Card aria-label="Preguntas sugeridas">
        <CardHeader>
          <CardTitle className="text-base">Preguntas sugeridas</CardTitle>
          <CardDescription>Toca una para enviarla.</CardDescription>
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible defaultValue={CAPACIDADES[0].codigo}>
            {CAPACIDADES.map((c) => {
              const Icono = ICONOS[c.codigo]
              return <AccordionItem key={c.codigo} value={c.codigo}>
                <AccordionTrigger><span className="flex items-center gap-2"><Icono className="size-4 text-primary" aria-hidden="true" />{c.nombre}</span></AccordionTrigger>
                <AccordionContent>
                  <ul className="flex flex-col gap-2">
                    {c.preguntas.map((p) => <li key={p}><Button type="button" variant="outline" className="h-auto w-full justify-start whitespace-normal py-2 text-left font-normal">{p}</Button></li>)}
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
