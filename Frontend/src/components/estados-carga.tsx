import type * as React from "react"
import { Skeleton as SkeletonBase } from "@/components/ui/skeleton"
import { TableCell, TableRow } from "@/components/ui/table"

/**
 * Estados de carga con la forma de lo que va a aparecer (tabla, lista, formulario, página), hechos solo con el
 * `Skeleton` de shadcn. Todos anuncian «Cargando …» a los lectores de pantalla con `role="status"` y marcan `aria-busy`.
 */

/** `Skeleton` de shadcn con un gris algo más marcado que el acento del tema, que en claro casi no se distingue. */
function Skeleton({ className = "", ...props }: React.ComponentProps<"div">) {
  return <SkeletonBase className={`bg-foreground/10 ${className}`} {...props} />
}

const veces = (n: number) => Array.from({ length: n }, (_, i) => i)
/** Anchos variados para que las líneas no parezcan una rejilla artificial. */
const ANCHOS = ["w-3/4", "w-1/2", "w-2/3", "w-5/6", "w-2/5", "w-3/5"]
const ancho = (i: number) => ANCHOS[i % ANCHOS.length]

function Aviso({ nombre, texto }: { nombre: string; texto?: string }) {
  return <span className="sr-only">{texto ?? `Cargando ${nombre}…`}</span>
}

/** Filas de relleno para el cuerpo de una tabla que ya muestra sus encabezados. */
export function FilasCargando({ nombre, columnas, filas = 5 }: { nombre: string; columnas: number; filas?: number }) {
  return (
    <>
      {veces(filas).map((fila) => (
        <TableRow key={fila} aria-busy="true" className="hover:bg-transparent">
          {veces(columnas).map((col) => (
            <TableCell key={col}>
              {fila === 0 && col === 0 && <span role="status" className="sr-only">Cargando {nombre}…</span>}
              <Skeleton className={`h-4 ${col === 0 ? ancho(fila) : "w-4/5"}`} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  )
}

/** Tabla completa en su caja habitual: título, encabezado y filas. */
export function CargandoTabla({ nombre, columnas = 4, filas = 6 }: { nombre: string; columnas?: number; filas?: number }) {
  return (
    <div role="status" aria-busy="true" className="overflow-hidden rounded-xl border bg-card">
      <Aviso nombre={nombre} />
      <div className="flex items-center gap-2 border-b px-4 py-3"><Skeleton className="h-4 w-28" /><Skeleton className="h-4 w-6" /></div>
      <div className="flex gap-4 border-b px-4 py-3">
        {veces(columnas).map((col) => <Skeleton key={col} className={`h-3 ${col === 0 ? "w-1/4" : "w-1/6"}`} />)}
      </div>
      <div className="divide-y">
        {veces(filas).map((fila) => (
          <div key={fila} className="flex items-center gap-4 px-4 py-3.5">
            {veces(columnas).map((col) => <Skeleton key={col} className={`h-4 ${col === 0 ? "w-1/4" : "w-1/6"}`} />)}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Lista de filas con un círculo y dos líneas (personas, juntas, invitaciones). */
export function CargandoLista({ nombre, filas = 5 }: { nombre: string; filas?: number }) {
  return (
    <ul role="status" aria-busy="true" className="divide-y overflow-hidden rounded-xl border bg-card">
      <Aviso nombre={nombre} />
      {veces(filas).map((fila) => (
        <li key={fila} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2"><Skeleton className={`h-4 ${ancho(fila)}`} /><Skeleton className="h-3 w-1/3" /></div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </li>
      ))}
    </ul>
  )
}

/** Campos de un formulario o ficha: etiqueta corta y caja. */
export function CargandoFormulario({ nombre, campos = 4, texto }: { nombre: string; campos?: number; texto?: string }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-5">
      <Aviso nombre={nombre} texto={texto} />
      {veces(campos).map((campo) => (
        <div key={campo} className="flex flex-col gap-2"><Skeleton className="h-3 w-28" /><Skeleton className="h-9 w-full" /></div>
      ))}
    </div>
  )
}

/** Unas pocas líneas de texto o casillas dentro de un campo. */
export function CargandoLineas({ nombre, lineas = 3 }: { nombre: string; lineas?: number }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-2">
      <Aviso nombre={nombre} />
      {veces(lineas).map((i) => <Skeleton key={i} className={`h-4 ${ancho(i)}`} />)}
    </div>
  )
}

/** Página completa mientras se decide el acceso o se carga el contexto: título, indicadores y tabla. */
export function CargandoPagina({ nombre, texto }: { nombre: string; texto?: string }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-6 p-4 lg:p-6">
      <Aviso nombre={nombre} texto={texto} />
      <div className="flex flex-col gap-2"><Skeleton className="h-7 w-56" /><Skeleton className="h-4 w-80 max-w-full" /></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {veces(4).map((i) => <div key={i} className="flex flex-col gap-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-7 w-32" /></div>)}
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  )
}

/** Imagen o bloque con proporción fija (foto de un reclamo). */
export function CargandoImagen({ nombre }: { nombre: string }) {
  return (
    <div role="status" aria-busy="true">
      <Aviso nombre={nombre} />
      <Skeleton className="h-40 w-full max-w-xs rounded-md" />
    </div>
  )
}

/** Filas de invitaciones: círculo, correo con fecha, estado con puntos de rol y una línea de mensaje (como `ItemLista`). */
export function ItemsInvitacionCargando({ filas = 6 }: { filas?: number }) {
  return (
    <div className="flex flex-col p-3 pt-0">
      {veces(filas).map((fila) => (
        <div key={fila} className="flex items-start gap-3 rounded-md p-3">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex items-center gap-3"><Skeleton className={`h-4 ${ancho(fila)}`} /><Skeleton className="ml-auto h-3 w-10" /></div>
            <div className="flex items-center gap-3"><Skeleton className="h-3 w-24" /><span className="ml-auto flex gap-1"><Skeleton className="size-1.5 rounded-full" /><Skeleton className="size-1.5 rounded-full" /></span></div>
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Lista de Invitaciones mientras carga: barra de búsqueda con sus botones y las filas. */
export function ListaInvitacionesCargando() {
  return (
    <>
      <div className="border-b px-3 py-3"><div className="flex items-center gap-2"><Skeleton className="h-9 flex-1 rounded-md" /><Skeleton className="h-9 w-24 rounded-md" /><Skeleton className="size-9 rounded-md" /></div></div>
      <div className="min-h-0 flex-1 overflow-hidden"><ItemsInvitacionCargando filas={5} /></div>
    </>
  )
}

/** Detalle de una invitación mientras carga: persona, acciones y línea de tiempo. */
export function DetalleInvitacionCargando() {
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col gap-6 p-8">
      <div className="flex items-center gap-4"><Skeleton className="size-14 shrink-0 rounded-full" /><div className="flex flex-1 flex-col gap-2"><Skeleton className="h-5 w-64 max-w-full" /><Skeleton className="h-4 w-40" /></div></div>
      <div className="flex gap-2"><Skeleton className="h-9 w-28 rounded-md" /><Skeleton className="h-9 w-28 rounded-md" /></div>
      <div className="flex flex-col gap-5 border-t pt-6">
        {veces(4).map((i) => <div key={i} className="flex gap-4"><Skeleton className="mt-1 size-3 shrink-0 rounded-full" /><div className="flex flex-1 flex-col gap-2"><Skeleton className="h-4 w-48" /><Skeleton className="h-3 w-32" /></div></div>)}
      </div>
    </div>
  )
}

/** Pantalla completa de Invitaciones: lista a la izquierda (título, pestañas, búsqueda, filas) y detalle a la derecha. */
export function CargandoInvitaciones() {
  return (
    <div role="status" aria-busy="true" className="-mx-4 -mt-4 -mb-4 md:-mt-6 md:-mb-6 lg:-mx-6">
      <Aviso nombre="invitaciones" />
      <div className="flex h-[calc(100dvh-var(--header-height)-1rem)] min-h-[32rem] overflow-hidden bg-background">
        <div className="flex min-h-0 w-full flex-col gap-3 border-r lg:w-[24rem] lg:shrink-0 xl:w-[28rem]">
          <div className="flex items-center gap-3 p-3 pb-0"><Skeleton className="h-6 w-32" /><Skeleton className="ml-auto h-8 w-36 rounded-md" /></div>
          <div className="px-3"><Skeleton className="h-9 w-56 rounded-lg" /></div>
          <ListaInvitacionesCargando />
        </div>
        <div className="hidden min-w-0 flex-1 lg:flex"><DetalleInvitacionCargando /></div>
      </div>
    </div>
  )
}

/** Estado de cuenta de una conexión: tres cifras y una tabla corta (como `EstadoCuentaAbonado`). */
export function EsqueletoEstadoCuenta() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-6 border-b pb-4">
        {veces(3).map((i) => <div key={i} className="flex flex-col gap-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-24" /></div>)}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex gap-4 border-b px-4 py-3"><Skeleton className="h-3 w-1/3" /><Skeleton className="ml-auto h-3 w-12" /><Skeleton className="h-3 w-14" /></div>
        <div className="divide-y">
          {veces(5).map((fila) => (
            <div key={fila} className="flex items-center gap-4 px-4 py-3.5">
              <div className="flex flex-1 flex-col gap-2"><Skeleton className={`h-4 ${ancho(fila)}`} /><Skeleton className="h-3 w-1/2" /></div>
              <Skeleton className="h-4 w-14" /><Skeleton className="h-5 w-16 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
