import type * as React from "react"

import { LogoWater7 } from "@/components/logo-water7"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"

/**
 * Ficha de detalle con aspecto de plantilla de correo: cabecera con la marca y el estado, titular, secciones de datos y,
 * al final de la misma ficha, las acciones. Es el cuerpo de todos los paneles de detalle (se abren al hacer clic en una fila).
 */
export function Ficha({ etiqueta, estado, children }: { etiqueta: string; estado?: React.ReactNode; children: React.ReactNode }) {
  return (
    <article aria-label={etiqueta} className="divide-y overflow-hidden rounded-xl border bg-card shadow-xs">
      <header className="flex items-center justify-between gap-3 bg-[repeating-linear-gradient(135deg,transparent_0_5px,color-mix(in_oklab,var(--foreground)_4%,transparent)_5px_6px)] px-5 py-3">
        <span className="flex items-center gap-2 text-sm font-semibold"><LogoWater7 className="size-5" />Water Seven</span>
        {estado}
      </header>
      {children}
    </article>
  )
}

export function FichaTitular({ sobre, titulo, texto }: { sobre?: React.ReactNode; titulo: string; texto?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 px-5 pt-5 pb-4">
      {sobre && <p className="text-xs text-muted-foreground">{sobre}</p>}
      <h2 className="text-xl leading-tight font-semibold tracking-tight">{titulo}</h2>
      {texto && <p className="text-sm text-muted-foreground">{texto}</p>}
    </div>
  )
}

export function FichaSeccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <section aria-label={titulo} className="px-5 py-4"><h3 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{titulo}</h3>{children}</section>
}

/** Lista de datos de una sección: cada fila con ícono, etiqueta pequeña y valor. */
export function FichaDatos({ children }: { children: React.ReactNode }) { return <dl className="divide-y">{children}</dl> }
export function FichaDato({ icono: Icono, etiqueta, children }: { icono?: React.ComponentType<{ className?: string }>; etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
      <dt className="flex items-center gap-2 text-xs text-muted-foreground">{Icono && <Icono className="size-3.5 shrink-0" aria-hidden="true" />}{etiqueta}</dt>
      <dd className="min-w-0 text-sm wrap-break-word">{children}</dd>
    </div>
  )
}

/** Zona de acciones al final de la ficha: los botones van aquí y no en la fila de la tabla. */
export function FichaAcciones({ titulo = "¿Qué quieres hacer?", children }: { titulo?: string; children: React.ReactNode }) {
  return (
    <section aria-label="Acciones" className="flex flex-col gap-4 bg-muted/30 px-5 py-5">
      <p className="text-sm font-medium">{titulo}</p>
      {children}
    </section>
  )
}

export function FichaPie({ children }: { children: React.ReactNode }) {
  return <footer className="px-5 py-3 text-xs text-muted-foreground">{children}</footer>
}

/** Panel lateral de detalle: título, ficha sobre fondo suave y botón de cerrar. */
export function FichaDrawer({ open, onOpenChange, titulo, descripcion, children, propsContenido, antes }: {
  open: boolean; onOpenChange: (open: boolean) => void; titulo: string; descripcion?: string; children: React.ReactNode
  propsContenido?: React.ComponentProps<typeof DrawerContent>; antes?: React.ReactNode
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} direction="right">
      {antes}
      <DrawerContent {...propsContenido} className="data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:sm:max-w-xl">
        <DrawerHeader><DrawerTitle>{titulo}</DrawerTitle>{descripcion && <DrawerDescription>{descripcion}</DrawerDescription>}</DrawerHeader>
        <div className="flex-1 overflow-y-auto bg-muted/40 p-4">{children}</div>
        <DrawerFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cerrar</Button></DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
