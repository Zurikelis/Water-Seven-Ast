import * as React from "react"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"

const CAMPOS = "input, textarea, select, [role=switch], [role=checkbox], [role=radio], [role=combobox]"

/** Lo que la persona ve de un campo: su valor, si está marcado o lo que muestra un selector. */
function valorDe(el: Element): string {
  if (el instanceof HTMLInputElement) {
    if (el.type === "file") return Array.from(el.files ?? [], (f) => `${f.name}:${f.size}`).join(",")
    if (el.type === "checkbox" || el.type === "radio") return String(el.checked)
    return el.value
  }
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return el.value
  const rol = el.getAttribute("role")
  return rol === "combobox" ? (el.textContent ?? "") : (el.getAttribute("aria-checked") ?? "")
}

/**
 * Pide confirmación antes de descartar lo escrito en un panel lateral, sin tocar cada formulario. Cada campo se «anota»
 * con su valor justo antes de la primera interacción (teclado o puntero) en la que aparece; hay cambios si algún campo
 * presente ya no tiene ese valor. Así escribir y volver al valor original no cuenta, y los campos que aparecen después
 * (por ejemplo, el motivo de una anulación) parten de su valor inicial.
 *
 * Uso: `onOpenChange` va en el `Drawer` y en los botones «Cancelar»/cerrar; `propsContenido` se esparce en `DrawerContent`;
 * `dialogo` se renderiza dentro del `Drawer`. Al guardar con éxito se llama directamente al `onOpenChange` original.
 */
export function useConfirmarDescarte(alCerrar: (abierto: boolean) => void) {
  const [preguntando, setPreguntando] = React.useState(false)
  const raiz = React.useRef<HTMLElement | null>(null)
  const iniciales = React.useRef(new WeakMap<Element, string>())

  const anotar = (evento: React.SyntheticEvent<HTMLElement>) => {
    raiz.current = evento.currentTarget
    evento.currentTarget.querySelectorAll(CAMPOS).forEach((el) => { if (!iniciales.current.has(el)) iniciales.current.set(el, valorDe(el)) })
  }
  const hayCambios = () => {
    if (!raiz.current?.isConnected) return false
    return Array.from(raiz.current.querySelectorAll(CAMPOS)).some((el) => iniciales.current.has(el) && iniciales.current.get(el) !== valorDe(el))
  }

  const onOpenChange = (abierto: boolean) => {
    if (abierto) return alCerrar(true)
    if (hayCambios()) setPreguntando(true)
    else alCerrar(false)
  }

  const dialogo = (
    <AlertDialog open={preguntando} onOpenChange={setPreguntando}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Descartar los cambios?</AlertDialogTitle>
          <AlertDialogDescription>Tienes cambios sin guardar. Si sales ahora, se perderán.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Seguir editando</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => { setPreguntando(false); alCerrar(false) }}>Descartar cambios</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )

  return { onOpenChange, dialogo, propsContenido: { onPointerDownCapture: anotar, onKeyDownCapture: anotar, onFocusCapture: anotar } }
}
