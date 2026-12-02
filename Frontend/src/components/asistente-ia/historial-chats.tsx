import { HistoryIcon, MoreHorizontalIcon, PanelLeftClose, PanelLeftOpen, PlusIcon, Trash2Icon, XIcon } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ApiError } from "@/lib/api"
import { borrarConversacionIA, listarConversacionesIA } from "@/lib/modulos/asistente-ia-api"
import type { ListaConversacionesIA } from "@/lib/modulos/contratos-asistente-ia"

type Chat = ListaConversacionesIA["items"][number]
type Props = {
  juntaId: number
  activa: string | null
  onAbrir: (conversacionId: string) => void
  onNuevo: () => void
  onBorrada: (conversacionId: string) => void
  plegado: boolean
  onAlternar: () => void
  recarga: number
}
const LIMIT = 30

function agrupar(items: Chat[]) {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const ayer = new Date(hoy)
  ayer.setDate(hoy.getDate() - 1)
  const semana = new Date(hoy)
  semana.setDate(hoy.getDate() - 6)
  const grupos = { Hoy: [] as Chat[], Ayer: [] as Chat[], "Últimos 7 días": [] as Chat[], Anteriores: [] as Chat[] }
  for (const chat of items) {
    const fecha = new Date(chat.actualizadaEn)
    const grupo = fecha >= hoy ? "Hoy" : fecha >= ayer ? "Ayer" : fecha >= semana ? "Últimos 7 días" : "Anteriores"
    grupos[grupo].push(chat)
  }
  return Object.entries(grupos)
}

export function HistorialChats({ juntaId, activa, onAbrir, onNuevo, onBorrada, plegado, onAlternar, recarga }: Props) {
  const [movil, setMovil] = useState(false)
  const idListaEscritorio = useId()
  const [intento, setIntento] = useState(0)
  const [lista, setLista] = useState<{ clave: string; pagina?: ListaConversacionesIA & { offset: number } }>({ clave: "" })
  const [cargandoMas, setCargandoMas] = useState(false)
  const [errorMas, setErrorMas] = useState(false)
  const [porBorrar, setPorBorrar] = useState<Chat | null>(null)
  const [borrando, setBorrando] = useState(false)
  const [errorBorrar, setErrorBorrar] = useState(false)
  const carga = useRef<AbortController | null>(null)
  const borrado = useRef(false)
  const montado = useRef(false)
  const focoMenu = useRef<HTMLButtonElement | null>(null)
  const nuevoEscritorio = useRef<HTMLButtonElement>(null)
  const nuevoMovil = useRef<HTMLButtonElement>(null)
  const clave = `${juntaId}:${recarga}:${intento}`
  const actual = lista.clave === clave ? lista : null
  const datos = actual?.pagina
  const grupos = agrupar(datos?.items ?? [])
  const etiquetaAlternar = plegado ? "Mostrar historial" : "Ocultar historial"
  const IconoAlternar = plegado ? PanelLeftOpen : PanelLeftClose

  useEffect(() => {
    montado.current = true
    return () => { montado.current = false }
  }, [])

  useEffect(() => {
    const solicitud = new AbortController()
    carga.current = solicitud
    void listarConversacionesIA(juntaId, { limit: LIMIT, offset: 0 }, solicitud.signal).then(
      (datos) => {
        if (solicitud.signal.aborted) return
        setLista({ clave, pagina: { ...datos, offset: datos.items.length } })
        setErrorMas(false)
        setCargandoMas(false)
      },
      () => {
        if (!solicitud.signal.aborted) setLista({ clave })
      },
    )
    return () => solicitud.abort()
  }, [juntaId, clave])

  async function cargarMas() {
    const solicitud = carga.current
    if (!solicitud || !datos || cargandoMas) return
    setCargandoMas(true)
    setErrorMas(false)
    try {
      const pagina = await listarConversacionesIA(juntaId, { limit: LIMIT, offset: datos.offset }, solicitud.signal)
      if (solicitud.signal.aborted) return
      const items = new Map(datos.items.map((chat) => [chat.conversacionId, chat]))
      for (const chat of pagina.items) items.set(chat.conversacionId, chat)
      const offset = pagina.items.length ? datos.offset + pagina.items.length : pagina.total
      setLista({ clave, pagina: { items: [...items.values()], total: pagina.total, offset } })
    } catch {
      if (!solicitud.signal.aborted) setErrorMas(true)
    } finally {
      if (!solicitud.signal.aborted) setCargandoMas(false)
    }
  }

  async function confirmarBorrado() {
    if (!porBorrar || borrado.current) return
    borrado.current = true
    setBorrando(true)
    setErrorBorrar(false)
    try {
      try {
        await borrarConversacionIA(juntaId, porBorrar.conversacionId)
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404 && error.code === "NOT_FOUND")) throw error
      }
      if (!montado.current) return
      focoMenu.current = null
      setPorBorrar(null)
      onBorrada(porBorrar.conversacionId)
    } catch {
      if (montado.current) setErrorBorrar(true)
    } finally {
      borrado.current = false
      if (montado.current) setBorrando(false)
    }
  }

  function nuevoChat() {
    setMovil(false)
    onNuevo()
  }

  function panel(enMovil: boolean) {
    const compacto = !enMovil && plegado
    return <nav aria-label="Historial de chats" className={`flex min-h-0 flex-1 flex-col gap-4 pb-4 ${compacto ? "items-center px-2" : "px-4"}`}>
      {compacto ? <Tooltip>
        <TooltipTrigger asChild>
          <Button ref={nuevoEscritorio} type="button" variant="outline" size="icon" aria-label="Nuevo chat" onClick={nuevoChat}>
            <PlusIcon aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">Nuevo chat</TooltipContent>
      </Tooltip> : <Button ref={enMovil ? nuevoMovil : nuevoEscritorio} variant="outline" className="w-full justify-start" onClick={nuevoChat}>
        <PlusIcon /> Nuevo chat
      </Button>}
      <div id={enMovil ? undefined : idListaEscritorio} hidden={compacto}
        className="min-h-0 space-y-4 overflow-y-auto p-1" aria-busy={!actual || cargandoMas}>
        {!actual && <div role="status" className="space-y-2">
          <span className="sr-only">Cargando conversaciones…</span>
          {[1, 2, 3].map((fila) => <Skeleton key={fila} className="h-8 motion-reduce:animate-none" />)}
        </div>}
        {actual && !datos && <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">No se pudo cargar el historial.</p>
          <Button variant="outline" size="sm" onClick={() => setIntento((valor) => valor + 1)}>Reintentar</Button>
        </div>}
        {datos?.items.length === 0 && <p className="text-sm text-muted-foreground">Aún no tienes conversaciones</p>}
        {grupos.map(([titulo, chats]) => chats.length > 0 && <section key={titulo} className="space-y-1">
          <h3 className="px-2 text-xs font-medium text-muted-foreground">{titulo}</h3>
          <ul className="space-y-1">
            {chats.map((chat) => <li key={chat.conversacionId} className="flex items-center gap-1 rounded-md">
              <Button variant={activa === chat.conversacionId ? "secondary" : "ghost"}
                className="min-w-0 flex-1 justify-start px-2 font-normal aria-current:font-semibold"
                aria-current={activa === chat.conversacionId ? "true" : undefined} title={chat.titulo}
                onClick={() => { setMovil(false); onAbrir(chat.conversacionId) }}>
                <span className="truncate">{chat.titulo}</span>
              </Button>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Opciones de ${chat.titulo}`}
                    onFocus={(evento) => { focoMenu.current = evento.currentTarget }}>
                    <MoreHorizontalIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" onCloseAutoFocus={(evento) => {
                  if (porBorrar) evento.preventDefault()
                }}>
                  <DropdownMenuItem variant="destructive" onSelect={() => { setErrorBorrar(false); setPorBorrar(chat) }}>
                    <Trash2Icon /> Borrar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>)}
          </ul>
        </section>)}
        {datos && datos.offset < datos.total && <div className="space-y-2">
          {errorMas && <p role="alert" className="text-sm text-destructive">No se pudieron cargar más conversaciones.</p>}
          <Button variant="outline" size="sm" disabled={cargandoMas} onClick={() => void cargarMas()}>
            {cargandoMas ? "Cargando…" : errorMas ? "Reintentar" : "Cargar más"}
          </Button>
        </div>}
      </div>
    </nav>
  }

  return <>
    <Card className="hidden h-full min-h-0 min-w-0 gap-4 py-4 lg:flex">
      <div className={`flex items-center px-2 ${plegado ? "justify-center" : "justify-between"}`}>
        <h2 hidden={plegado} className="pl-2 text-sm font-semibold">Historial</h2>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={etiquetaAlternar}
              aria-expanded={!plegado} aria-controls={idListaEscritorio} onClick={onAlternar}>
              <IconoAlternar aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side={plegado ? "right" : "top"}>{etiquetaAlternar}</TooltipContent>
        </Tooltip>
      </div>
      {panel(false)}
    </Card>
    <Sheet open={movil} onOpenChange={setMovil}>
      <SheetTrigger asChild>
        <Button variant="outline" className="w-fit lg:hidden"><HistoryIcon /> Historial</Button>
      </SheetTrigger>
      <SheetContent side="left" showCloseButton={false}>
        <SheetHeader>
          <SheetTitle>Historial</SheetTitle>
          <SheetDescription className="sr-only">Conversaciones con Mizu</SheetDescription>
        </SheetHeader>
        <SheetClose asChild>
          <Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" aria-label="Cerrar historial"><XIcon /></Button>
        </SheetClose>
        {panel(true)}
      </SheetContent>
    </Sheet>
    <AlertDialog open={porBorrar !== null} onOpenChange={(abierto) => {
      if (!abierto && !borrado.current) setPorBorrar(null)
    }}>
      <AlertDialogContent onCloseAutoFocus={(evento) => {
        evento.preventDefault()
        const menu = focoMenu.current
        if (menu?.isConnected) menu.focus()
        else (movil ? nuevoMovil : nuevoEscritorio).current?.focus()
      }}>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Borrar conversación?</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            Se borrará «{porBorrar?.titulo}» y todos sus mensajes.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {errorBorrar && <p role="alert" className="text-sm text-destructive">No se pudo borrar la conversación. Inténtalo de nuevo.</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={borrando}>Cancelar</AlertDialogCancel>
          <Button variant="destructive" disabled={borrando} onClick={() => void confirmarBorrado()}>
            {borrando ? "Borrando…" : "Borrar"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>
}
