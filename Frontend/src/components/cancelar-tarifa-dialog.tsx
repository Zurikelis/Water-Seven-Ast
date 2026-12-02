import * as React from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"

const MAX_MOTIVO = 200

/**
 * Confirmación para cancelar una tarifa cargada por error. Pide el motivo (obligatorio, hasta 200 caracteres) y avisa que
 * es definitivo. Si el servidor rechaza —por ejemplo porque la tarifa ya tiene cargos emitidos— muestra su mensaje y
 * conserva el motivo escrito.
 */
export function CancelarTarifaDialog({ open, onOpenChange, descripcion, onConfirmar }: {
  open: boolean
  onOpenChange: (abierto: boolean) => void
  /** Qué tarifa se cancela, p. ej. «L 150.00 desde 01 ene 2027». */
  descripcion: string
  onConfirmar: (motivo: string) => Promise<void>
}) {
  const [motivo, setMotivo] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [ocupado, setOcupado] = React.useState(false)
  const enCurso = React.useRef(false)
  const limpio = motivo.trim()

  async function confirmar() {
    if (enCurso.current || limpio === "") return
    enCurso.current = true
    setOcupado(true)
    setError(null)
    try { await onConfirmar(limpio); onOpenChange(false) }
    catch (razon) { setError((razon as Error).message) }
    finally { enCurso.current = false; setOcupado(false) }
  }

  return (
    <Dialog open={open} onOpenChange={(valor) => { if (!enCurso.current) onOpenChange(valor) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancelar tarifa</DialogTitle>
          <DialogDescription>
            {descripcion}. Solo se puede cancelar si aún no tiene cargos emitidos. Es definitivo: una tarifa cancelada no se reactiva ni se edita; si hace falta ese precio, se crea una nueva.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="tarifa-motivo">Motivo de la cancelación *</FieldLabel>
          <Textarea id="tarifa-motivo" value={motivo} maxLength={MAX_MOTIVO} disabled={ocupado} onChange={(e) => setMotivo(e.target.value)} />
          {motivo !== "" && limpio === "" && <FieldDescription role="alert" className="text-destructive">Escribe el motivo: no puede quedar solo con espacios.</FieldDescription>}
          <FieldDescription>{motivo.length}/{MAX_MOTIVO}. Queda registrado en el historial de precios.</FieldDescription>
        </Field>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={ocupado} onClick={() => onOpenChange(false)}>Volver</Button>
          <Button type="button" variant="destructive" disabled={limpio === "" || ocupado} onClick={() => void confirmar()}>{ocupado ? "Cancelando…" : "Cancelar tarifa"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
