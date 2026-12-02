import * as React from "react"
import { ArrowDownIcon, ArrowRightIcon, SaveIcon } from "lucide-react"
import { avisarError, avisarExito } from "@/lib/avisar"

import { EstadoModulo } from "@/components/modulo-estado"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { useMapeo } from "@/hooks/use-finanzas"
import { useAccionJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import type { Categoria, TipoCargo } from "@/lib/modulos/contratos"
import { ETIQUETA_TIPO_CARGO } from "@/lib/modulos/etiquetas"

const TIPOS_CARGO = Object.keys(ETIQUETA_TIPO_CARGO) as TipoCargo[]

/**
 * Destino contable de los cargos: cada tipo de cargo (izquierda) se une con una línea a la categoría de ingreso donde
 * se registra (derecha). Solo el superadmin cambia el destino; los demás lo consultan. Sin tarjetas: filas con divisores.
 */
export function DestinoCargosDialog({ open, onOpenChange, opciones, puedeEditar }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Categorías de ingreso activas que se pueden elegir como destino. */
  opciones: Categoria[]
  puedeEditar: boolean
}) {
  const mapeo = useMapeo()
  const ejecutar = useAccionJunta()
  const [eleccion, setEleccion] = React.useState<Partial<Record<TipoCargo, string>>>({})
  const [guardando, setGuardando] = React.useState(false)
  const actual = (tipo: TipoCargo) => String(mapeo.data?.find((m) => m.tipoCargo === tipo)?.categoriaId ?? "")
  const cambios = TIPOS_CARGO.filter((t) => eleccion[t] !== undefined && eleccion[t] !== actual(t))

  async function guardar() {
    if (guardando || cambios.length === 0) return
    setGuardando(true)
    try {
      for (const tipo of cambios) {
        const categoriaId = Number(eleccion[tipo])
        await ejecutar({
          real: (base) => api(`${base}/mapeo-cargo-categoria/${tipo}`, { method: "PUT", body: jsonBody({ categoriaId }) }),
        })
      }
      setEleccion({})
      avisarExito("Destino contable guardado")
    } catch (razon) {
      avisarError("No se pudo guardar el destino contable", razon)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] gap-0 overflow-y-auto p-0 sm:max-w-2xl">
        <DialogHeader className="p-6 pb-4">
          <DialogTitle>Destino contable de los cargos</DialogTitle>
          <DialogDescription>Cada pago genera sus ingresos en la categoría que corresponde al tipo de cargo que cubre.</DialogDescription>
        </DialogHeader>
        <Separator />
        <div className="px-6 py-2">
          <EstadoModulo origen={mapeo.origen} error={mapeo.error} nombre="el destino contable" onReintentar={mapeo.reload}>
            <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_minmax(2rem,4rem)_minmax(0,1fr)] items-center gap-3 pt-2 pb-1 text-xs text-muted-foreground sm:grid">
              <span>Tipo de cargo</span><span /><span>Se registra como ingreso en</span>
            </div>
            <ul className="flex flex-col">
              {TIPOS_CARGO.map((tipo, i) => (
                <li key={tipo}>
                  {i > 0 && <Separator />}
                  <div className="grid grid-cols-1 items-center gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(2rem,4rem)_minmax(0,1fr)] sm:gap-3">
                    <Label htmlFor={`mapeo-${tipo}`} className="font-medium">{ETIQUETA_TIPO_CARGO[tipo]}</Label>
                    {/* La línea punteada con flecha es decorativa: une visualmente el cargo con su categoría. */}
                    <span aria-hidden="true" className="hidden items-center text-muted-foreground sm:flex">
                      <span className="h-px flex-1 border-t border-dashed" /><ArrowRightIcon className="-ml-1 size-4 shrink-0" />
                    </span>
                    <ArrowDownIcon aria-hidden="true" className="size-4 text-muted-foreground sm:hidden" />
                    <Select value={eleccion[tipo] ?? actual(tipo)} onValueChange={(v) => setEleccion((e) => ({ ...e, [tipo]: v }))} disabled={!puedeEditar || guardando}>
                      <SelectTrigger id={`mapeo-${tipo}`} className="w-full"><SelectValue placeholder="Sin categoría" /></SelectTrigger>
                      <SelectContent>{opciones.map((c) => <SelectItem key={c.categoriaId} value={String(c.categoriaId)}>{c.nombre}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </li>
              ))}
            </ul>
          </EstadoModulo>
        </div>
        {puedeEditar && (
          <>
            <Separator />
            <DialogFooter className="items-center gap-2 p-6 pt-4 sm:justify-between">
              <p className="text-sm text-muted-foreground">Afecta a los ingresos de los pagos que se registren desde ahora.</p>
              <div className="flex gap-2">
                <Button variant="outline" disabled={cambios.length === 0 || guardando} onClick={() => setEleccion({})}>Restablecer</Button>
                <Button disabled={cambios.length === 0 || guardando} onClick={() => void guardar()}><SaveIcon /> {guardando ? "Guardando…" : "Guardar destino contable"}</Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
