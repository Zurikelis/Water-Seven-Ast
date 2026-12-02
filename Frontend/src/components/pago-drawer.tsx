import { soloDinero } from "@/lib/validaciones"
import { CampoFecha } from "@/components/campo-fecha"
import * as React from "react"
import { z } from "zod"
import { toast } from "sonner"
import { useAuth } from "@/components/auth-provider"
import { CampoEstado, FormDrawer } from "@/components/catalogo-drawers"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useIntentoCobro } from "@/hooks/use-intento-cobro"
import { normalizarImporte } from "@/lib/cuenta"
import { metodoPagoSchema, type MetodoPago } from "@/lib/modulos/contratos"
import type { ConexionDetalleApi } from "@/lib/modulos/contratos-operacion"
import { ETIQUETA_METODO } from "@/lib/modulos/etiquetas"
import { hoyLocal } from "@/lib/operaciones-api"
import { lempiras } from "@/lib/modulos/formato"

const inputSchema = z.strictObject({
  conexionId: z.number().int().positive(), monto: z.string().regex(/^\d{1,10}\.\d{2}$/).refine(value => /[1-9]/.test(value)),
  metodo: metodoPagoSchema, fecha: z.iso.date(), referenciaComprobante: z.string().trim().min(1).max(60).optional(), anticipar: z.boolean(),
}).refine(value => value.metodo === "efectivo" || Boolean(value.referenciaComprobante), "Este método exige referencia o comprobante")

export function PagoDrawer({ open, onOpenChange, conexion, onRegistrado }: {
  open: boolean; onOpenChange: (open: boolean) => void; conexion: ConexionDetalleApi; onRegistrado: (pagoId: number) => void
}) {
  const auth = useAuth()
  const intento = useIntentoCobro()
  const [hoy] = React.useState(hoyLocal)
  const [monto, setMonto] = React.useState("")
  const [fecha, setFecha] = React.useState(hoy)
  const [metodo, setMetodo] = React.useState<MetodoPago>("efectivo")
  const [referencia, setReferencia] = React.useState("")
  const [anticipar, setAnticipar] = React.useState(false)
  const importe = normalizarImporte(monto)
  const input = { conexionId: conexion.conexionId, monto: importe, fecha, metodo, referenciaComprobante: referencia.trim() || undefined, anticipar }
  const valido = inputSchema.safeParse(input).success && fecha <= hoy && auth.can("cobros.editar")
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo="Registrar pago"
      descripcion={`Conexión ${conexion.codigo}. El servidor aplica el pago a los cargos más antiguos.`}

      etiquetaGuardar="Registrar pago"
      valido={valido || intento.incierto}
      onSubmit={async () => {
        const pago = await intento.registrar(inputSchema.parse(input))
        toast.success(`Pago registrado: recibo ${pago.numeroRecibo}`)
        onRegistrado(pago.pagoId)
      }}
    >
      {intento.incierto && <p role="status">El cobro está pendiente de confirmar. Reintenta para recuperar el mismo recibo.</p>}
      <fieldset disabled={intento.incierto} className="contents">
      <FieldDescription>Saldo pendiente: {lempiras(conexion.saldoPendiente)}</FieldDescription>
      <Field data-invalid={Boolean(monto && !importe)}>
        <FieldLabel htmlFor="pago-monto">Monto</FieldLabel>
        <InputGroup>
          <InputGroupAddon>
            <InputGroupText>L</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput
            id="pago-monto"
            autoFocus
            inputMode="decimal"
            value={monto}
            onChange={e => setMonto(soloDinero(e.target.value))}
            aria-invalid={Boolean(monto && !importe)}
          />
        </InputGroup>
        {monto && !importe && <FieldDescription>Escribe un importe positivo con hasta dos decimales.</FieldDescription>}
      </Field>
      <Field>
        <FieldLabel htmlFor="pago-fecha">Fecha del pago</FieldLabel>
        <CampoFecha id="pago-fecha" required max={hoy} value={fecha} onChange={setFecha} />
      </Field>
      <Field>
        <FieldLabel htmlFor="pago-metodo">Método de pago</FieldLabel>
        <Select value={metodo} onValueChange={value => setMetodo(metodoPagoSchema.parse(value))}>
          <SelectTrigger id="pago-metodo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>{Object.entries(ETIQUETA_METODO).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectGroup>
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor="pago-referencia">Referencia del comprobante</FieldLabel>
        <Input
          id="pago-referencia"
          maxLength={60}
          required={metodo !== "efectivo"}
          value={referencia}
          onChange={e => setReferencia(e.target.value)}
        />
        <FieldDescription>{metodo === "efectivo" ? "Opcional para efectivo." : "Este método exige referencia. El pago queda pendiente de verificar."}</FieldDescription>
      </Field>
      {conexion.estado !== "cancelada" && <CampoEstado
        id="pago-anticipar"
        etiqueta="Pagar mensualidades anticipadas"
        checked={anticipar}
        onChange={setAnticipar}
      />}
      </fieldset>
    </FormDrawer>
  )
}
