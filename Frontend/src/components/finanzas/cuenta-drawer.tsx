import { soloDigitos, soloDinero } from "@/lib/validaciones"
import { ErrorCampo } from "@/components/error-campo"
import * as React from "react"
import { avisarExito } from "@/lib/avisar"

import { FormDrawer } from "@/components/catalogo-drawers"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useCuentas } from "@/hooks/use-finanzas"
import { useAccionJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import { normalizarNombre } from "@/lib/finanzas-cuentas"
import type { Cuenta } from "@/lib/modulos/contratos"
import { ETIQUETA_TIPO_CUENTA } from "@/lib/modulos/etiquetas"
import { aDinero } from "@/lib/modulos/formato"

type Tipo = Cuenta["tipo"]

/** Alta o edición de una cuenta. Una cuenta que no es caja exige banco y número; el saldo inicial solo se fija al crearla. */
export function CuentaDrawer({ open, onOpenChange, cuenta }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cuenta: Cuenta | null
}) {
  const ejecutar = useAccionJunta()
  const [tipo, setTipo] = React.useState<Tipo>(cuenta?.tipo ?? "corriente")
  const [banco, setBanco] = React.useState(cuenta?.banco ?? "")
  const [numero, setNumero] = React.useState(cuenta?.numeroCuenta ?? "")
  const [alias, setAlias] = React.useState(cuenta?.alias ?? "")
  const [saldo, setSaldo] = React.useState(cuenta ? cuenta.saldoInicial : "0.00")
  const [tocado, setTocado] = React.useState({ banco: false, numero: false })
  const todas = useCuentas()
  const esCaja = tipo === "caja"
  const saldoValido = cuenta !== null || aDinero(saldo) !== null
  // Errores junto a su campo. El nombre se compara con todas las cuentas de la junta (activas e inactivas).
  const nombreRepetido = alias.trim() !== "" && (todas.data ?? []).some((c) => c.cuentaId !== cuenta?.cuentaId && c.alias !== null && normalizarNombre(c.alias) === normalizarNombre(alias))
  const numeroSoloDigitos = numero.trim() === "" || /^\d+$/.test(numero.trim())
  const errorBanco = !esCaja && tocado.banco && banco.trim() === "" ? "Escribe el nombre del banco." : null
  const errorNumero = esCaja ? null : !numeroSoloDigitos ? "Escribe solo números, sin letras, espacios ni guiones." : tocado.numero && numero.trim() === "" ? "Escribe el número de cuenta." : null
  const errorSaldo = cuenta !== null || saldoValido ? null : saldo.trim() === "" ? "Escribe el saldo inicial (puede ser 0.00)." : "Escribe un saldo válido: desde 0.00, solo números y máximo 2 decimales."
  const valido = (esCaja || (banco.trim() !== "" && numero.trim() !== "" && numeroSoloDigitos)) && saldoValido && !nombreRepetido
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo={cuenta ? "Editar cuenta" : "Nueva cuenta"}
      descripcion="Cuentas de banco o cajas donde la junta recibe y guarda su dinero."
      etiquetaGuardar={cuenta ? "Guardar cambios" : "Crear cuenta"}
      valido={valido}
      onSubmit={async () => {
        const datos = { tipo, banco: esCaja ? "" : banco, numeroCuenta: esCaja ? "" : numero, alias }
        await ejecutar({
          real: (base) => api(`${base}/cuentas-bancarias${cuenta ? `/${cuenta.cuentaId}` : ""}`, {
            method: cuenta ? "PATCH" : "POST",
            body: jsonBody(cuenta
              ? { banco: datos.banco || null, numeroCuenta: datos.numeroCuenta || null, alias: alias.trim() || null }
              : { tipo, banco: datos.banco || null, numeroCuenta: datos.numeroCuenta || null, alias: alias.trim() || null, saldoInicial: aDinero(saldo) }),
          }),
        })
        avisarExito(cuenta ? "Cuenta actualizada" : "Cuenta creada")
      }}
    >
      <Field>
        <FieldLabel htmlFor="tipo-cuenta">Tipo de cuenta</FieldLabel>
        <Select value={tipo} onValueChange={(v) => setTipo(v as Tipo)} disabled={cuenta !== null}>
          <SelectTrigger id="tipo-cuenta"><SelectValue /></SelectTrigger>
          <SelectContent>{(Object.keys(ETIQUETA_TIPO_CUENTA) as Tipo[]).map((t) => <SelectItem key={t} value={t}>{ETIQUETA_TIPO_CUENTA[t]}</SelectItem>)}</SelectContent>
        </Select>
        {cuenta && <FieldDescription>El tipo no se cambia después de crear la cuenta.</FieldDescription>}
      </Field>
      <Field>
        <FieldLabel htmlFor="alias-cuenta">Nombre corto (opcional)</FieldLabel>
        <Input id="alias-cuenta" maxLength={60} value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="Ej.: Cuenta principal" aria-invalid={nombreRepetido} aria-describedby={nombreRepetido ? "alias-cuenta-error" : undefined} />
        {nombreRepetido && <FieldError id="alias-cuenta-error">Ya existe una cuenta con ese nombre. Usa otro para no confundirlas.</FieldError>}
        <ErrorCampo campo="alias" />
      </Field>
      {!esCaja && (
        <>
          <Field>
            <FieldLabel htmlFor="banco-cuenta">Banco</FieldLabel>
            <Input id="banco-cuenta" maxLength={80} value={banco} onChange={(e) => setBanco(e.target.value)} onBlur={() => setTocado((t) => ({ ...t, banco: true }))} aria-required="true" aria-invalid={Boolean(errorBanco)} aria-describedby={errorBanco ? "banco-cuenta-error" : undefined} />
            {errorBanco && <FieldError id="banco-cuenta-error">{errorBanco}</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor="numero-cuenta">Número de cuenta</FieldLabel>
            <Input id="numero-cuenta" inputMode="numeric" maxLength={30} value={numero} onChange={(e) => setNumero(soloDigitos(e.target.value))} onBlur={() => setTocado((t) => ({ ...t, numero: true }))} aria-required="true" aria-invalid={Boolean(errorNumero)} aria-describedby={errorNumero ? "numero-cuenta-error" : undefined} />
            {errorNumero && <FieldError id="numero-cuenta-error">{errorNumero}</FieldError>}
            <ErrorCampo campo="numeroCuenta" />
          </Field>
        </>
      )}
      {!cuenta && (
        <Field>
          <FieldLabel htmlFor="saldo-inicial">Saldo inicial</FieldLabel>
          <Input id="saldo-inicial" inputMode="decimal" maxLength={16} value={saldo} onChange={(e) => setSaldo(soloDinero(e.target.value))} aria-invalid={!saldoValido} aria-describedby={errorSaldo ? "saldo-inicial-error" : undefined} />
          {errorSaldo ? <FieldError id="saldo-inicial-error">{errorSaldo}</FieldError> : <FieldDescription>Con cuánto dinero arranca la cuenta en el libro. No se puede cambiar después.</FieldDescription>}
        </Field>
      )}
    </FormDrawer>
  )
}
