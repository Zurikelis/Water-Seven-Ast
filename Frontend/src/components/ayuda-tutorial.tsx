import * as React from "react"
import { CircleHelpIcon, VideoOffIcon } from "lucide-react"

import { Backlight } from "@/components/ui/backlight"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { idDeYoutube, TUTORIALES, type ModuloTutorial } from "@/lib/tutoriales"

/**
 * Botón «?» que abre un modal con el tutorial en video del módulo (YouTube). El video solo se carga al abrir el modal:
 * se usa el dominio sin cookies de YouTube y la imagen de portada da el resplandor de fondo (el reproductor no se duplica).
 */
export function AyudaTutorial({ modulo }: { modulo: ModuloTutorial }) {
  const { titulo, video } = TUTORIALES[modulo]
  const id = idDeYoutube(video)
  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" size="icon-sm" className="rounded-full" aria-label={`Ver el tutorial de ${titulo}`}>
              <CircleHelpIcon aria-hidden="true" />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>Ver tutorial</TooltipContent>
      </Tooltip>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tutorial: {titulo}</DialogTitle>
          <DialogDescription>Un video corto para aprender a usar este módulo.</DialogDescription>
        </DialogHeader>
        {id ? (
          <Backlight blur={40} className="w-full" glow={<img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" className="mx-auto aspect-video w-full object-cover" />}>
            <iframe
              className="mx-auto aspect-video w-full rounded-lg"
              src={`https://www.youtube-nocookie.com/embed/${id}?rel=0`}
              title={`Tutorial de ${titulo}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </Backlight>
        ) : (
          <div role="status" className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 text-center">
            <VideoOffIcon className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium">El tutorial de este módulo aún no está disponible.</p>
            <p className="text-sm text-muted-foreground">Cuando se publique, lo verás aquí mismo.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Título de una pantalla (`h1`) con su botón de tutorial al lado. */
export function TituloModulo({ modulo, className = "text-2xl font-semibold tracking-tight", children }: { modulo: ModuloTutorial; className?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <h1 className={className}>{children}</h1>
      <AyudaTutorial modulo={modulo} />
    </div>
  )
}
