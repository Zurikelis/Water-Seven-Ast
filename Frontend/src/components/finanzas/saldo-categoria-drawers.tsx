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
import { useCuentas } from "@/hooks/use-finanzas"
import { useAccionJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import type { Categoria } from "@/lib/modulos/contratos"
import { etiquetaDeCuenta } from "@/lib/finanzas-cuentas"
import { aDinero, ENTEROS_SALDO, fechaCorta, lempiras } from "@/lib/modulos/formato"
import { hoyLocal } from "@/lib/operaciones-api"

/** Registro de un saldo de corte: el saldo real de una cuenta en una fecha (extracto o arqueo). Uno por cuenta y fecha. */
export function SaldoDrawer({ open, onOpenChange, cuentaInicial, fechaInicial }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cuentaInicial?: number
  fechaInicial?: string
}) {
  const ejecutar = useAccionJunta()
  const [hoy] = React.useState(hoyLocal)
  const cuentas = useCuentas("activo")
  const [cuentaId, setCuentaId] = React.useState(cuentaInicial ? String(cuentaInicial) : "")
  const [fecha, setFecha] = React.useState(fechaInicial ?? hoy)
  const [saldo, setSaldo] = React.useState("")
  const saldoNormalizado = aDinero(saldo, { negativo: true, enteros: ENTEROS_SALDO })
  const saldoValido = saldoNormalizado !== null
  const nombreCuenta = (() => { const c = cuentas.data?.find((x) => String(x.cuentaId) === cuentaId); return c ? etiquetaDeCuenta(c) : "la cuenta" })()
  // Errores junto a su campo: aparecen cuando el dato escrito ya es inválido.
  const errorFecha = fecha === "" ? "Elige la fecha de corte." : fecha > hoy ? "La fecha de corte no puede ser futura." : null
  const errorSaldo = saldo !== "" && !saldoValido ? "Escribe un monto válido, por ejemplo 1234.50 (máximo 2 decimales)." : null
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo="Registrar cierre de cuenta"
      descripcion="El saldo real de una cuenta en una fecha, según el extracto del banco o el arqueo de la caja."
      etiquetaGuardar="Registrar saldo"
      valido={cuentas.origen === "api" && cuentaId !== "" && fecha !== "" && fecha <= hoy && saldoValido}
      confirmar={{
        titulo: "Vas a cerrar esta cuenta a la fecha de corte: no se puede deshacer",
        descripcion: <>El saldo real de {nombreCuenta} al {fecha ? fechaCorta(fecha) : "—"} quedará registrado de forma permanente. Después no se puede editar ni borrar desde la aplicación: para corregirlo hay que pedir ayuda al equipo de Backend y al DBA.</>,
        palabra: "CERRAR",
        etiqueta: "Cerrar cuenta",
        resumen: [["Cuenta", nombreCuenta], ["Fecha de corte", fecha ? fechaCorta(fecha) : "—"], ["Saldo real", saldoNormalizado !== null ? lempiras(saldoNormalizado) : "—"]],
      }}
      onSubmit={async () => {
        const valor = saldoNormalizado ?? saldo.trim()
        await ejecutar({
          real: (base) => api(`${base}/saldos-bancarios`, { method: "POST", body: jsonBody({ cuentaId: Number(cuentaId), fechaCorte: fecha, saldo: valor }) }),
        })
        avisarExito("Saldo registrado")
      }}
    >
      <EstadoModulo origen={cuentas.origen} error={cuentas.error} nombre="las cuentas disponibles" onReintentar={cuentas.reload}>
      <Field>
        <FieldLabel htmlFor="cuenta-saldo">Cuenta</FieldLabel>
        <Select value={cuentaId} onValueChange={setCuentaId}>
          <SelectTrigger id="cuenta-saldo"><SelectValue placeholder="Elige una cuenta" /></SelectTrigger>
          <SelectContent>{cuentas.data?.map((c) => <SelectItem key={c.cuentaId} value={String(c.cuentaId)}>{etiquetaDeCuenta(c)}</SelectItem>)}</SelectContent>
        </Select>
        {cuentas.data?.length === 0 && <FieldDescription>No hay cuentas activas en esta junta.</FieldDescription>}
      </Field>
      </EstadoModulo>
      <Field>
        <FieldLabel htmlFor="fecha-saldo">Fecha de corte</FieldLabel>
        <CampoFecha id="fecha-saldo" required max={hoy} value={fecha} onChange={setFecha} />
        {errorFecha && <FieldError>{errorFecha}</FieldError>}
        <ErrorCampo campo="fechaCorte" />
        <FieldDescription>No puede ser futura. Si ya hay un saldo para esa cuenta y fecha, se rechaza.</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="monto-saldo">Saldo real</FieldLabel>
        <Input id="monto-saldo" inputMode="decimal" maxLength={18} placeholder="0.00" value={saldo} onChange={(e) => setSaldo(soloDinero(e.target.value, true))} aria-invalid={Boolean(errorSaldo)} aria-describedby={errorSaldo ? "monto-saldo-error" : undefined} />
        {errorSaldo ? <FieldError id="monto-saldo-error">{errorSaldo}</FieldError> : <FieldDescription>Puede ser negativo (sobregiro).</FieldDescription>}
      </Field>
    </FormDrawer>
  )
}

/** Alta o edición de una categoría financiera. El tipo solo se elige al crearla. Solo el superadmin puede escribir. */
export function CategoriaDrawer({ open, onOpenChange, categoria }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categoria: Categoria | null
}) {
  const ejecutar = useAccionJunta()
  const [nombre, setNombre] = React.useState(categoria?.nombre ?? "")
  const [tipo, setTipo] = React.useState<Categoria["tipo"]>(categoria?.tipo ?? "egreso")
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo={categoria ? "Editar categoría" : "Nueva categoría"}
      descripcion="Las categorías son globales: aplican a todas las juntas."
      etiquetaGuardar={categoria ? "Guardar cambios" : "Crear categoría"}
      valido={nombre.trim() !== ""}
      onSubmit={async () => {
        await ejecutar({
          real: (base) => api(`${base}/categorias-financieras${categoria ? `/${categoria.categoriaId}` : ""}`, {
            method: categoria ? "PATCH" : "POST", body: jsonBody(categoria ? { nombre: nombre.trim() } : { nombre: nombre.trim(), tipo }),
          }),
        })
        avisarExito(categoria ? "Categoría actualizada" : "Categoría creada")
      }}
    >
      <Field>
        <FieldLabel htmlFor="nombre-categoria">Nombre</FieldLabel>
        <Input id="nombre-categoria" maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} aria-required="true" />
        <ErrorCampo campo="nombre" />
      </Field>
      <Field>
        <FieldLabel htmlFor="tipo-categoria">Tipo</FieldLabel>
        <Select value={tipo} onValueChange={(v) => setTipo(v as Categoria["tipo"])} disabled={categoria !== null}>
          <SelectTrigger id="tipo-categoria"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="ingreso">Ingreso</SelectItem><SelectItem value="egreso">Egreso</SelectItem></SelectContent>
        </Select>
        {categoria && <FieldDescription>El tipo no se cambia después de crear la categoría.</FieldDescription>}
      </Field>
    </FormDrawer>
  )
}
