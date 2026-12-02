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
import { Separator } from "@/components/ui/separator"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useAccionJunta, useModuloJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import { cargoDetalleSchema } from "@/lib/modulos/contratos"
import { ETIQUETA_ESTADO_CARGO, ETIQUETA_TIPO_CARGO, VARIANTE_ESTADO_CARGO } from "@/lib/modulos/etiquetas"
import { fechaCorta, lempiras, periodoCorto } from "@/lib/modulos/formato"

const esquemaDetalle = cargoDetalleSchema.nullable()

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{titulo}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}

/** Detalle de un cargo con sus aplicaciones de pago y la anulación (con motivo). */
export function CargoDrawer({ cargoId, open, onOpenChange }: {
  cargoId: number
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const auth = useAuth()
  const detalle = useModuloJunta({ permiso: "cobros.ver", sub: `/cargos/${cargoId}`, schema: esquemaDetalle })
  const ejecutar = useAccionJunta()
  const [anulando, setAnulando] = React.useState(false)
  const [motivo, setMotivo] = React.useState("")
  const [ocupado, setOcupado] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const enviando = React.useRef(false)
  const cargo = detalle.data
  const puedeAnular = auth.can("cobros.anular") && cargo !== null && cargo.estado !== "anulado"

  async function anular(evento: React.FormEvent) {
    evento.preventDefault()
    if (enviando.current || !motivo.trim()) return
    enviando.current = true
    setOcupado(true)
    setError(null)
    try {
      await ejecutar({
        real: (base) => api(`${base}/cargos/${cargoId}/anulacion`, { method: "POST", body: jsonBody({ motivo: motivo.trim() }) }),
      })
      avisarExito("Cargo anulado")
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
          <DrawerTitle>{cargo ? `Cargo #${cargo.cargoId} · ${ETIQUETA_TIPO_CARGO[cargo.tipo]}` : "Detalle del cargo"}</DrawerTitle>
          <DrawerDescription>{cargo ? `${cargo.conexionCodigo} · ${cargo.abonadoNombre}` : "Consulta del cargo y sus pagos aplicados."}</DrawerDescription>
        </DrawerHeader>
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          <EstadoModulo origen={detalle.origen} error={detalle.error} nombre="el cargo" onReintentar={detalle.reload}>
            {cargo === null ? <p role="alert">No se encontró el cargo en esta junta.</p> : (
              <div className="flex flex-col gap-4">
                <dl className="grid grid-cols-2 gap-4">
                  <Dato titulo="Estado"><Badge variant={VARIANTE_ESTADO_CARGO[cargo.estado]}>{ETIQUETA_ESTADO_CARGO[cargo.estado]}</Badge></Dato>
                  <Dato titulo="Período">{cargo.periodo ? periodoCorto(cargo.periodo) : "—"}</Dato>
                  <Dato titulo="Monto">{lempiras(cargo.monto)}</Dato>
                  <Dato titulo="Saldo">{lempiras(cargo.saldo)}</Dato>
                  <Dato titulo="Emisión">{fechaCorta(cargo.fechaEmision)}</Dato>
                  <Dato titulo="Vencimiento">{fechaCorta(cargo.fechaVencimiento)}</Dato>
                  {cargo.descripcion && <div className="col-span-2"><Dato titulo="Descripción">{cargo.descripcion}</Dato></div>}
                </dl>
                {cargo.anulado && (
                  <p className="rounded-md border border-destructive/40 p-3 text-sm">
                    Anulado el {fechaCorta(cargo.anulado.en.slice(0, 10))}. Motivo: {cargo.anulado.motivo}
                  </p>
                )}
                <Separator />
                <section aria-labelledby="aplicaciones-titulo" className="flex flex-col gap-2">
                  <h3 id="aplicaciones-titulo" className="font-medium">Pagos aplicados</h3>
                  {cargo.aplicaciones.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Este cargo todavía no tiene pagos aplicados.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow><TableHead>Recibo</TableHead><TableHead>Fecha</TableHead><TableHead className="text-right">Aplicado</TableHead></TableRow>
                      </TableHeader>
                      <TableBody>
                        {cargo.aplicaciones.map((a) => (
                          <TableRow key={a.pagoId}>
                            <TableCell>{a.numeroRecibo}</TableCell>
                            <TableCell>{fechaCorta(a.fechaPago)}</TableCell>
                            <TableCell className="text-right tabular-nums">{lempiras(a.montoAplicado)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </section>
                {anulando && (
                  <form id="anular-cargo" onSubmit={anular} className="flex flex-col gap-3" aria-busy={ocupado}>
                    <Field>
                      <FieldLabel htmlFor="motivo-anulacion">Motivo de la anulación</FieldLabel>
                      <Textarea id="motivo-anulacion" value={motivo} maxLength={200} required disabled={ocupado} onChange={(e) => setMotivo(e.target.value)} />
                      {motivo !== "" && !motivo.trim() && <FieldDescription role="alert" className="text-destructive">Escribe el motivo: no puede quedar solo con espacios.</FieldDescription>}
                      <FieldDescription>Queda registrado en la bitácora. Un cargo con pagos aplicados no se puede anular: anula primero el pago.</FieldDescription>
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
              <Button type="submit" form="anular-cargo" variant="destructive" disabled={ocupado || !motivo.trim()}>
                <BanIcon /> {ocupado ? "Anulando…" : "Confirmar anulación"}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cerrar</Button>
              {puedeAnular && <Button type="button" variant="destructive" onClick={() => setAnulando(true)}><BanIcon /> Anular cargo</Button>}
            </>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
