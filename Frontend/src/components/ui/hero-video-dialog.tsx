import type { ComponentProps, ReactNode } from "react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { PlayIcon, XIcon } from "lucide-react"

import { cn } from "@/lib/utils"

type HeroVideoDialogProps = Omit<ComponentProps<"div">, "children"> & {
  /** Video a reproducir en el diálogo (archivo propio: MP4/WebM). */
  videoSrc: string
  /** Portada del video del diálogo y miniatura por omisión. */
  thumbnailSrc: string
  /** Texto accesible del botón que abre el video. */
  thumbnailAlt: string
  /** Lo que se muestra en lugar de la miniatura (por ejemplo, el mismo video en bucle y sin sonido). */
  children?: ReactNode
}

/**
 * Miniatura (o contenido propio) con botón de reproducción que abre el video en un diálogo, con controles y sonido
 * (estilo Magic UI «Hero Video Dialog»). Usa el primitivo de Radix: foco atrapado, Escape y clic fuera para cerrar.
 */
export function HeroVideoDialog({ videoSrc, thumbnailSrc, thumbnailAlt, children, className, ...props }: HeroVideoDialogProps) {
  return (
    <div className={cn("relative", className)} {...props}>
      <DialogPrimitive.Root>
        <DialogPrimitive.Trigger asChild>
          <button type="button" aria-label={thumbnailAlt} className="group relative block w-full cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            {children ?? <img src={thumbnailSrc} alt="" className="block w-full" />}
            <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-background/0 transition-colors duration-200 group-hover:bg-background/10 group-focus-visible:bg-background/10">
              <span className="flex size-16 items-center justify-center rounded-full border bg-background/80 text-foreground opacity-0 shadow-lg backdrop-blur-sm transition duration-200 group-hover:scale-105 group-hover:opacity-100 group-focus-visible:opacity-100">
                <PlayIcon className="size-6 translate-x-0.5 fill-current" />
              </span>
            </span>
          </button>
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 outline-none duration-200 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            <DialogPrimitive.Title className="sr-only">{thumbnailAlt}</DialogPrimitive.Title>
            <video
              src={videoSrc}
              poster={thumbnailSrc}
              controls
              autoPlay
              playsInline
              className="block h-auto max-h-[85svh] w-auto max-w-[calc(100vw-2rem)] rounded-xl bg-black object-contain shadow-2xl"
            />
            <DialogPrimitive.Close className="absolute -top-3 -right-3 flex size-9 cursor-pointer items-center justify-center rounded-full border bg-background text-foreground shadow-md outline-none transition hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
              <XIcon className="size-4" />
              <span className="sr-only">Cerrar video</span>
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  )
}
