import { useConfirmarDescarte } from "@/components/descartar-cambios"
import * as React from "react"
import { BanIcon } from "lucide-react"
import { avisarExito } from "@/lib/avisar"

import { useAuth } from "@/components/auth-provider"
import { EstadoModulo } from "@/components/modulo-estado"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { useAccionJunta, useModuloJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import { movimientoSchema } from "@/lib/modulos/contratos"
import { fechaCorta, lempiras } from "@/lib/modulos/formato"

const esquema = movimientoSchema.nullable()

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <div className="flex flex-col gap-0.5"><dt className="text-sm text-muted-foreground">{titulo}</dt><dd className="font-medium">{children}</dd></div>
}

/** Detalle de un movimiento del libro. Un gasto registrado se puede anular con motivo; un ingreso se anula anulando su pago. */
export function MovimientoDrawer({ movimientoId, open, onOpenChange }: { movimientoId: number; open: boolean; onOpenChange: (open: boolean) => void }) {
  const auth = useAuth()
  const detalle = useModuloJunta({ permiso: "finanzas.ver", sub: `/movimientos/${movimientoId}`, schema: esquema })
  const ejecutar = useAccionJunta()
  const [anulando, setAnulando] = React.useState(false)
  const [motivo, setMotivo] = React.useState("")
  const [ocupado, setOcupado] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const enviando = React.useRef(false)
  const m = detalle.data
  const puedeAnular = m !== null && m.estado === "registrado" && m.pagoId === null && auth.can("finanzas.editar")

  async function anular(evento: React.FormEvent) {
    evento.preventDefault()
    if (enviando.current || !motivo.trim()) return
    enviando.current = true
    setOcupado(true)
    setError(null)
    try {
      await ejecutar({
        real: (base) => api(`${base}/movimientos/${movimientoId}/anulacion`, { method: "POST", body: jsonBody({ motivo: motivo.trim() }) }),
      })
      avisarExito("Movimiento anulado")
      setAnulando(false)
      setMotivo("")
    } catch (razon) {
      setError((razon as Error).message)
    } finally {
      enviando.current = false
      setOcupado(false)
    }
  }

  // Cerrar con un motivo escrito y sin enviar pregunta antes de descartarlo.
  const descarte = useConfirmarDescarte(onOpenChange)
  return (
    <Drawer open={open} onOpenChange={(valor) => { if (!enviando.current) descarte.onOpenChange(valor) }} direction="right">
      {descarte.dialogo}
      <DrawerContent {...descarte.propsContenido} className="data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:sm:max-w-lg">
        <DrawerHeader>
          <DrawerTitle>{m ? `Movimiento #${m.movimientoId}` : "Detalle del movimiento"}</DrawerTitle>
          <DrawerDescription>{m ? m.descripcion : "Consulta del movimiento del libro."}</DrawerDescription>
        </DrawerHeader>
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          <EstadoModulo origen={detalle.origen} error={detalle.error} nombre="el movimiento" onReintentar={detalle.reload}>
            {m === null ? <p role="alert">No se encontró el movimiento en esta junta.</p> : (
              <div className="flex flex-col gap-4">
                <dl className="grid grid-cols-2 gap-4">
                  <Dato titulo="Tipo"><Badge variant={m.tipoMovimiento === "ingreso" ? "default" : "secondary"}>{m.tipoMovimiento === "ingreso" ? "Ingreso" : "Egreso"}</Badge></Dato>
                  <Dato titulo="Estado"><Badge variant={m.estado === "anulado" ? "destructive" : "outline"}>{m.estado === "anulado" ? "Anulado" : "Registrado"}</Badge></Dato>
                  <Dato titulo="Fecha">{fechaCorta(m.fecha)}</Dato>
                  <Dato titulo="Monto">{lempiras(m.monto)}</Dato>
                  <Dato titulo="Categoría">{m.categoria}</Dato>
                  <Dato titulo="Cuenta">{m.cuentaAlias ?? m.banco ?? "—"}</Dato>
                  <Dato titulo="Comprobante">{m.comprobanteRef ?? "—"}</Dato>
                  <Dato titulo="Origen">{m.pagoId ? `Pago #${m.pagoId}` : "Gasto registrado a mano"}</Dato>
                </dl>
                {m.anulado && <p className="rounded-md border border-destructive/40 p-3 text-sm">Anulado el {fechaCorta(m.anulado.en.slice(0, 10))}. Motivo: {m.anulado.motivo}</p>}
                {m.pagoId !== null && m.estado === "registrado" && <p className="text-sm text-muted-foreground">Este ingreso nace de un pago: para anularlo, anula el pago en Cobros → Caja.</p>}
                {anulando && (
                  <form id="anular-movimiento" onSubmit={anular} className="flex flex-col gap-3" aria-busy={ocupado}>
                    <Field>
                      <FieldLabel htmlFor="motivo-anulacion-movimiento">Motivo de la anulación</FieldLabel>
                      <Textarea id="motivo-anulacion-movimiento" value={motivo} maxLength={200} required disabled={ocupado} onChange={(e) => setMotivo(e.target.value)} />
                      {motivo !== "" && !motivo.trim() && <FieldDescription role="alert" className="text-destructive">Escribe el motivo: no puede quedar solo con espacios.</FieldDescription>}
                      <FieldDescription>El gasto deja de contar en el saldo de la cuenta y queda registrado en la bitácora.</FieldDescription>
                    </Field>
                    {error && <p role="alert" className="text-destructive">{error}</p>}
                  </form>
                )}
              </div>
            )}
          </EstadoModulo>
        </div>
        <DrawerFooter className="flex-row justify-between border-t">
          {anulando ? (
            <>
              <Button type="button" variant="outline" disabled={ocupado} onClick={() => { setAnulando(false); setError(null) }}>Volver</Button>
              <Button type="submit" form="anular-movimiento" variant="destructive" disabled={ocupado || !motivo.trim()}><BanIcon /> {ocupado ? "Anulando…" : "Confirmar anulación"}</Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cerrar</Button>
              {puedeAnular && <Button type="button" variant="destructive" onClick={() => setAnulando(true)}><BanIcon /> Anular gasto</Button>}
            </>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
