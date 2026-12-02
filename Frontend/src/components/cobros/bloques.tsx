import type * as React from "react"
import { SearchIcon, SlidersHorizontalIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

/** Tarjeta de indicador: título, valor grande y una línea de detalle. */
export function Indicador({ titulo, valor, detalle, icono: Icono, alerta = false }: {
  titulo: string
  valor: string
  detalle: string
  icono: React.ComponentType<{ className?: string }>
  alerta?: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{titulo}</CardDescription>
        <CardTitle className={`text-2xl tabular-nums ${alerta ? "text-destructive" : ""}`}>{valor}</CardTitle>
        <CardAction><Icono className="size-5 text-muted-foreground" aria-hidden="true" /></CardAction>
      </CardHeader>
      <p className="px-6 pb-6 text-sm text-muted-foreground">{detalle}</p>
    </Card>
  )
}

/**
 * Franja de resumen sin tarjeta: las cifras que piden una decisión (máximo 2) y una frase de apoyo, en una fila
 * separada por una línea inferior a todo el ancho (va dentro de una página con padding `px-4 lg:px-6`). Una cifra en `alerta` se pinta en rojo solo cuando hay algo que atender.
 */
export function FranjaResumen({ etiqueta, cifras, children }: {
  etiqueta: string
  cifras: { titulo: string; valor: string; detalle?: string; alerta?: boolean }[]
  children?: React.ReactNode
}) {
  return (
    <section aria-label={etiqueta} className="-mx-4 flex flex-wrap items-center gap-x-6 gap-y-3 border-b px-4 pb-4 lg:-mx-6 lg:px-6">
      {cifras.map((cifra, i) => (
        <div key={cifra.titulo} className="flex items-center gap-6">
          {i > 0 && <Separator orientation="vertical" className="hidden h-10 sm:block" />}
          <div>
            <p className="text-xs text-muted-foreground">{cifra.titulo}</p>
            <p className={`text-2xl leading-tight font-semibold tabular-nums ${cifra.alerta ? "text-destructive" : ""}`}>{cifra.valor}</p>
            {cifra.detalle && <p className="text-xs text-muted-foreground">{cifra.detalle}</p>}
          </div>
        </div>
      ))}
      {children && <div className="min-w-56 flex-1 text-sm text-muted-foreground sm:text-right">{children}</div>}
    </section>
  )
}

/** «Más filtros»: guarda los filtros secundarios en un popover y muestra cuántos hay activos. */
export function MasFiltros({ activos, onLimpiar, children }: {
  activos: number
  onLimpiar: () => void
  children: React.ReactNode
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="bg-background">
          <SlidersHorizontalIcon aria-hidden="true" /> Más filtros
          {activos > 0 && <Badge className="ml-1 px-1.5" aria-label={`${activos} filtros activos`}>{activos}</Badge>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-72 flex-col gap-3">
        {children}
        {activos > 0 && <Button variant="ghost" size="sm" className="self-start" onClick={onLimpiar}>Limpiar filtros</Button>}
      </PopoverContent>
    </Popover>
  )
}

export function Buscador({ etiqueta, placeholder, valor, onCambio, className, enfocar }: {
  etiqueta: string
  placeholder: string
  valor: string
  onCambio: (valor: string) => void
  className?: string
  /** Pone el foco en el campo al montarse (por ejemplo, para el siguiente cobro). */
  enfocar?: boolean
}) {
  return (
    <InputGroup className={cn("min-w-56 flex-1 sm:max-w-sm", className)}>
      <InputGroupAddon><SearchIcon aria-hidden="true" /></InputGroupAddon>
      <InputGroupInput aria-label={etiqueta} maxLength={100} autoFocus={enfocar} placeholder={placeholder} value={valor} onChange={(e) => onCambio(e.target.value)} />
    </InputGroup>
  )
}

const POR_PAGINA = ["8", "20", "50"]

/** Pie de tabla: «Mostrando 1–8 de N», filas por página y navegación. */
export function PiePaginacion({ total, pagina, porPagina, nombre, onPagina, onPorPagina, className }: {
  className?: string
  total: number
  pagina: number
  porPagina: number
  nombre: string
  onPagina: (pagina: number) => void
  onPorPagina: (porPagina: number) => void
}) {
  const desde = total > 0 ? pagina * porPagina + 1 : 0
  const hasta = Math.min(total, (pagina + 1) * porPagina)
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm", className)}>
      <p role="status" className="text-muted-foreground">
        {total === 0 ? "Sin resultados" : `Mostrando ${desde}–${hasta} de ${total} ${nombre}`}
      </p>
      <div className="flex items-center gap-2">
        <span className="text-muted-foreground">Por página</span>
        <Select value={String(porPagina)} onValueChange={(v) => { onPorPagina(Number(v)); onPagina(0) }}>
          <SelectTrigger size="sm" aria-label={`${nombre} por página`}><SelectValue /></SelectTrigger>
          <SelectContent>{POR_PAGINA.map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
        </Select>
        <Button variant="outline" size="sm" disabled={pagina === 0} onClick={() => onPagina(pagina - 1)}>Anterior</Button>
        <Button variant="outline" size="sm" disabled={hasta >= total} onClick={() => onPagina(pagina + 1)}>Siguiente</Button>
      </div>
    </div>
  )
}
