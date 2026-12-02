import { soloDinero } from "@/lib/validaciones"
import { ErrorCampo } from "@/components/error-campo"
import { CampoFecha } from "@/components/campo-fecha"
import * as React from "react"
import { avisarExito } from "@/lib/avisar"

import { FormDrawer } from "@/components/catalogo-drawers"
import { EstadoModulo } from "@/components/modulo-estado"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useCategorias, useCuentas } from "@/hooks/use-finanzas"
import { useAccionJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import { etiquetaDeCuenta } from "@/lib/finanzas-cuentas"
import { aCentavos, aDinero, lempiras } from "@/lib/modulos/formato"
import { hoyLocal } from "@/lib/operaciones-api"

/**
 * Registro de un gasto: solo con categorías de egreso y cuentas activas. Los ingresos nacen de los pagos.
 * Con `cuentaIdFija` (el detalle de una cuenta) la cuenta ya viene elegida y no se puede cambiar.
 */
export function GastoDrawer({ open, onOpenChange, cuentaIdFija }: { open: boolean; onOpenChange: (open: boolean) => void; cuentaIdFija?: number }) {
  const ejecutar = useAccionJunta()
  const [hoy] = React.useState(hoyLocal)
  const categorias = useCategorias("egreso", "activo")
  const cuentas = useCuentas("activo")
  const [categoriaId, setCategoriaId] = React.useState("")
  const [cuentaId, setCuentaId] = React.useState(cuentaIdFija === undefined ? "" : String(cuentaIdFija))
  const [fecha, setFecha] = React.useState(hoy)
  const [monto, setMonto] = React.useState("")
  const [descripcion, setDescripcion] = React.useState("")
  const [comprobante, setComprobante] = React.useState("")
  const montoTexto = aDinero(monto)
  const cuentaElegida = cuentas.data?.find((c) => String(c.cuentaId) === cuentaId)
  // El efectivo de una caja no puede quedar en negativo: se bloquea. En una cuenta bancaria solo se avisa (admite sobregiro).
  const excede = Boolean(cuentaElegida && montoTexto !== null && aCentavos(montoTexto) > aCentavos(cuentaElegida.saldoCalculado))
  const cajaSinEfectivo = excede && cuentaElegida?.tipo === "caja"
  const errorMonto = monto.trim() === "" ? null : montoTexto === null ? "Escribe un monto válido: solo números y máximo 2 decimales." : aCentavos(montoTexto) <= 0 ? "El monto debe ser mayor que 0." : cajaSinEfectivo ? `El efectivo no alcanza: la caja tiene ${lempiras(cuentaElegida!.saldoCalculado)}. Registra un monto menor.` : null
  const valido = categorias.origen === "api" && cuentas.origen === "api" && categoriaId !== "" && cuentaId !== "" && montoTexto !== null && aCentavos(montoTexto) > 0 && !cajaSinEfectivo && fecha !== "" && fecha <= hoy && descripcion.trim() !== ""
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo="Registrar gasto"
      descripcion="Salida de dinero de una cuenta o caja de la junta."
      etiquetaGuardar="Registrar gasto"
      valido={valido}
      onSubmit={async () => {
        await ejecutar({
          real: (base) => api(`${base}/movimientos`, {
            method: "POST",
            body: jsonBody({ categoriaId: Number(categoriaId), cuentaId: Number(cuentaId), fecha, monto: montoTexto, descripcion: descripcion.trim(), comprobanteRef: comprobante.trim() || undefined }),
          }),
        })
        avisarExito("Gasto registrado")
      }}
    >
      <EstadoModulo origen={categorias.origen} error={categorias.error} nombre="las categorías de gasto" onReintentar={categorias.reload}>
      <Field>
        <FieldLabel htmlFor="categoria-gasto">Categoría</FieldLabel>
        <Select value={categoriaId} onValueChange={setCategoriaId}>
          <SelectTrigger id="categoria-gasto"><SelectValue placeholder="Elige una categoría" /></SelectTrigger>
          <SelectContent>{categorias.data?.map((c) => <SelectItem key={c.categoriaId} value={String(c.categoriaId)}>{c.nombre}</SelectItem>)}</SelectContent>
        </Select>
        {categorias.data?.length === 0 && <FieldDescription>No hay categorías de egreso activas.</FieldDescription>}
      </Field>
      </EstadoModulo>
      <EstadoModulo origen={cuentas.origen} error={cuentas.error} nombre="las cuentas disponibles" onReintentar={cuentas.reload}>
      <Field>
        <FieldLabel htmlFor="cuenta-gasto">Cuenta de donde sale</FieldLabel>
        <Select value={cuentaId} onValueChange={setCuentaId} disabled={cuentaIdFija !== undefined}>
          <SelectTrigger id="cuenta-gasto"><SelectValue placeholder="Elige una cuenta" /></SelectTrigger>
          <SelectContent>{cuentas.data?.map((c) => <SelectItem key={c.cuentaId} value={String(c.cuentaId)}>{etiquetaDeCuenta(c)}</SelectItem>)}</SelectContent>
        </Select>
        {cuentas.data?.length === 0 && <FieldDescription>No hay cuentas activas en esta junta.</FieldDescription>}
      </Field>
      </EstadoModulo>
      <Field>
        <FieldLabel htmlFor="monto-gasto">Monto</FieldLabel>
        <Input id="monto-gasto" inputMode="decimal" maxLength={16} placeholder="0.00" value={monto} onChange={(e) => setMonto(soloDinero(e.target.value))} aria-invalid={Boolean(errorMonto)} aria-describedby={errorMonto ? "monto-gasto-error" : excede ? "monto-gasto-aviso" : undefined} />
        {errorMonto && <FieldError id="monto-gasto-error">{errorMonto}</FieldError>}
        <ErrorCampo campo="monto" />
        {!errorMonto && excede && cuentaElegida && <FieldDescription id="monto-gasto-aviso" role="status" className="text-warning">Este gasto deja la cuenta en negativo (sobregiro): ahora tiene {lempiras(cuentaElegida.saldoCalculado)}.</FieldDescription>}
      </Field>
      <Field>
        <FieldLabel htmlFor="fecha-gasto">Fecha</FieldLabel>
        <CampoFecha id="fecha-gasto" required max={hoy} value={fecha} onChange={setFecha} />
      </Field>
      <Field>
        <FieldLabel htmlFor="descripcion-gasto">Descripción</FieldLabel>
        <Textarea id="descripcion-gasto" maxLength={250} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} aria-invalid={descripcion !== "" && descripcion.trim() === ""} />
        {descripcion !== "" && descripcion.trim() === "" && <FieldDescription role="alert" className="text-destructive">Escribe la descripción del gasto: no puede quedar solo con espacios.</FieldDescription>}
      </Field>
      <Field>
        <FieldLabel htmlFor="comprobante-gasto">Referencia del comprobante (opcional)</FieldLabel>
        <Input id="comprobante-gasto" maxLength={60} value={comprobante} onChange={(e) => setComprobante(e.target.value)} />
        <FieldDescription>Número de factura, planilla o vale.</FieldDescription>
      </Field>
    </FormDrawer>
  )
}
