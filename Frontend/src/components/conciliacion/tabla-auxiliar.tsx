import * as React from "react"

import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { fechaCorta } from "@/lib/catalogos"
import { aCentavos, centavosATexto, lempiras, sumarDinero } from "@/lib/modulos/dinero"
import type { LineaDetalle } from "@/lib/modulos/contratos-conciliaciones"
import { bancoTexto, cuentaEnmascarada, cuentaTexto } from "@/lib/conciliaciones"

const cifra = (valor: string) => (aCentavos(valor) === 0n ? "—" : lempiras(valor))

/**
 * Reporte «auxiliar de bancos»: Banco, Cuenta, Fecha, Concepto, Debe, Haber y Saldo, en ese orden. El saldo inicial va en
 * Debe. Una cuenta tras otra, cada una con su subtotal; al final, los totales de las líneas mostradas. Dinero en centavos
 * enteros (RULES §7.2).
 */
export function TablaAuxiliar({ filas }: { filas: LineaDetalle[] }) {
  const cuentas = [...new Set(filas.map((f) => f.cuentaId))]
  const totalDebe = sumarDinero(filas.map((f) => f.debe))
  const totalHaber = sumarDinero(filas.map((f) => f.haber))
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Banco</TableHead><TableHead>Cuenta</TableHead><TableHead>Fecha</TableHead><TableHead>Concepto</TableHead>
            <TableHead className="text-right">Debe</TableHead><TableHead className="text-right">Haber</TableHead><TableHead className="text-right">Saldo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {cuentas.map((id) => {
            const delaCuenta = filas.filter((f) => f.cuentaId === id)
            const debe = sumarDinero(delaCuenta.map((f) => f.debe))
            const haber = sumarDinero(delaCuenta.map((f) => f.haber))
            return (
              <React.Fragment key={id}>
                {delaCuenta.map((f) => (
                  <TableRow key={f.linea} className={f.tipoLinea === "saldo_inicial" ? "bg-muted/40" : undefined}>
                    <TableCell>{bancoTexto(f.banco)}</TableCell>
                    <TableCell className="tabular-nums">{cuentaEnmascarada(f.cuenta)}</TableCell>
                    <TableCell className="tabular-nums">{fechaCorta(f.fecha)}</TableCell>
                    <TableCell className={f.tipoLinea === "saldo_inicial" ? "font-medium" : undefined}>{f.concepto}</TableCell>
                    <TableCell className="text-right tabular-nums">{cifra(f.debe)}</TableCell>
                    <TableCell className="text-right tabular-nums">{cifra(f.haber)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{lempiras(f.saldo)}</TableCell>
                  </TableRow>
                ))}
                <TableRow className="border-b-2 bg-muted/20 font-medium hover:bg-muted/20">
                  <TableCell colSpan={4} className="text-right text-muted-foreground">Subtotal de {cuentaTexto(delaCuenta[0]!)}</TableCell>
                  <TableCell className="text-right tabular-nums">{lempiras(centavosATexto(debe))}</TableCell>
                  <TableCell className="text-right tabular-nums">{lempiras(centavosATexto(haber))}</TableCell>
                  <TableCell className="text-right tabular-nums">{lempiras(centavosATexto(debe - haber))}</TableCell>
                </TableRow>
              </React.Fragment>
            )
          })}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={4} className="text-right">Totales del reporte</TableCell>
            <TableCell className="text-right tabular-nums">{lempiras(centavosATexto(totalDebe))}</TableCell>
            <TableCell className="text-right tabular-nums">{lempiras(centavosATexto(totalHaber))}</TableCell>
            <TableCell className="text-right tabular-nums">{lempiras(centavosATexto(totalDebe - totalHaber))}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  )
}
