import * as React from "react"
import { ArrowLeftIcon, DownloadIcon, PrinterIcon, RefreshCwIcon } from "lucide-react"
import { Link, useParams } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { FranjaResumen } from "@/components/cobros/bloques"
import { TablaAuxiliar } from "@/components/conciliacion/tabla-auxiliar"
import { EstadoModulo } from "@/components/modulo-estado"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useModuloJunta } from "@/hooks/use-modulo"
import { avisarError } from "@/lib/avisar"
import { api } from "@/lib/api"
import { fechaCorta } from "@/lib/catalogos"
import { bancoTexto, cuentaEnmascarada, cuentaTexto, dineroConciliacion as dinero, enlaceRegenerar, etiquetaEstado, varianteEstado } from "@/lib/conciliaciones"
import { aCentavos, centavosATexto, sumarDinero } from "@/lib/modulos/dinero"
import {
  bigIntTextoSchema, cabeceraConciliacionSchema, detalleConciliacionRespuestaSchema, type LineaDetalle,
} from "@/lib/modulos/contratos-conciliaciones"

const POR_PAGINA = 500
const fechaHora = (iso: string) => new Intl.DateTimeFormat("es-HN", { dateStyle: "short", timeStyle: "short", timeZone: "America/Tegucigalpa" }).format(new Date(iso))
const cuadra = (valor: string | null) => valor !== null && aCentavos(valor) === 0n

/** Detalle de una conciliación: la fotografía del periodo con el reporte «auxiliar de bancos» y la comparación con el saldo real. */
export default function ConciliacionDetallePage() {
  const { id = "" } = useParams()
  const valido = bigIntTextoSchema.safeParse(id).success
  const auth = useAuth()
  const [cuenta, setCuenta] = React.useState("todas")
  const [offset, setOffset] = React.useState(0)
  const [exportando, setExportando] = React.useState(false)
  const cabecera = useModuloJunta({ permiso: "finanzas.ver", sub: valido ? `/conciliaciones/${id}` : "/conciliaciones/0", schema: cabeceraConciliacionSchema })
  const consulta = { cuentaId: cuenta === "todas" ? undefined : cuenta, limit: POR_PAGINA, offset }
  const detalle = useModuloJunta({ permiso: "finanzas.ver", sub: `/conciliaciones/${valido ? id : "0"}/detalle`, consulta, schema: detalleConciliacionRespuestaSchema })
  const c = cabecera.data
  const puedeGenerar = auth.can("finanzas.editar") && !auth.session?.user.superadmin

  const exportar = async () => {
    if (!auth.juntaId || !c) return
    setExportando(true)
    try {
      // El CSV reúne todas las páginas del detalle filtrado, no solo la visible.
      const filas: LineaDetalle[] = []
      for (let desde = 0; ; desde += POR_PAGINA) {
        const q = new URLSearchParams({ limit: String(POR_PAGINA), offset: String(desde) })
        if (cuenta !== "todas") q.set("cuentaId", cuenta)
        const pagina = detalleConciliacionRespuestaSchema.parse(await api(`/juntas/${auth.juntaId}/conciliaciones/${id}/detalle?${q}`))
        filas.push(...pagina.items)
        if (filas.length >= pagina.total || pagina.items.length === 0) break
      }
      const encabezado = ["Banco", "Cuenta", "Fecha", "Concepto", "Debe", "Haber", "Saldo"]
      const texto = [encabezado, ...filas.map((f) => [bancoTexto(f.banco), cuentaEnmascarada(f.cuenta), fechaCorta(f.fecha), f.concepto, f.debe, f.haber, f.saldo])]
        .map((fila) => fila.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n")
      const url = URL.createObjectURL(new Blob(["﻿" + texto], { type: "text/csv;charset=utf-8" }))
      const a = document.createElement("a")
      a.href = url; a.download = `conciliacion-${c.conciliacionId}-${c.desde}-al-${c.hasta}.csv`; a.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      avisarError("No se pudo exportar el reporte", error)
    } finally {
      setExportando(false)
    }
  }

  const saldoInicial = c ? centavosATexto(sumarDinero(c.cuentas.map((x) => x.saldoInicial))) : null
  const sinSaldoReal = c?.cuentas.some((x) => x.saldoReal === null) ?? false

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <Button asChild variant="ghost" size="sm" className="w-fit -ml-2"><Link to="/finanzas/conciliacion"><ArrowLeftIcon /> Historial de conciliaciones</Link></Button>
      <EstadoModulo origen={valido ? cabecera.origen : "error"} error={valido ? cabecera.error : "El enlace no corresponde a una conciliación."} nombre="la conciliación" onReintentar={cabecera.reload}>
        {c && <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">Conciliación del {fechaCorta(c.desde)} al {fechaCorta(c.hasta)}</h1>
                <Badge variant={varianteEstado[c.estado]}>{etiquetaEstado[c.estado]}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {c.origen.tipo === "banco" ? `Banco ${c.origen.banco}` : c.cuentas.map(cuentaTexto).join(", ")} · Generada el {fechaHora(c.generadoEn)} por {c.generadoPor.primerNombre} {c.generadoPor.primerApellido}{c.generadoPor.rol ? ` (${c.generadoPor.rol})` : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={exportando} onClick={() => void exportar()}><DownloadIcon /> {exportando ? "Exportando…" : "Exportar a Excel"}</Button>
              <Button variant="outline" onClick={() => window.print()}><PrinterIcon /> Imprimir</Button>
              {puedeGenerar && c.estado !== "reemplazada" && <Button asChild variant="outline"><Link to={enlaceRegenerar(c)}><RefreshCwIcon /> Volver a generar</Link></Button>}
            </div>
          </div>
          {c.estado === "desactualizada" && <p role="note" className="rounded-lg border border-destructive/40 px-3 py-2 text-sm">El libro cambió después de generar esta conciliación{c.cambiosPosteriores ? ` (${c.cambiosPosteriores.cantidad} cambio${c.cambiosPosteriores.cantidad === 1 ? "" : "s"}, el último el ${fechaHora(c.cambiosPosteriores.ultimoEn)})` : ""}. Vuelve a generarla para que refleje los datos actuales.</p>}
          {c.estado === "reemplazada" && c.reemplazadaPor && <p role="note" className="rounded-lg border px-3 py-2 text-sm">Esta versión fue reemplazada. <Link className="underline" to={`/finanzas/conciliacion/${c.reemplazadaPor}`}>Ver la conciliación vigente</Link>.</p>}

          <FranjaResumen etiqueta="Resumen de la conciliación" cifras={[
            { titulo: "Saldo inicial", valor: dinero(saldoInicial), detalle: "Suma del saldo con que empezó cada cuenta" },
            { titulo: "Debe", valor: dinero(c.totalDebe), detalle: "Incluye el saldo inicial" },
            { titulo: "Haber", valor: dinero(c.totalHaber) },
            { titulo: "Saldo final", valor: dinero(c.saldoFinal) },
            { titulo: "Diferencia con el saldo real", valor: c.diferencia === null ? "No disponible" : cuadra(c.diferencia) ? "Cuadra" : dinero(c.diferencia), alerta: c.diferencia !== null && !cuadra(c.diferencia) },
          ]} />

          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">Saldo de cada cuenta contra el saldo real</div>
            <Table>
              <TableHeader><TableRow><TableHead>Cuenta</TableHead><TableHead className="text-right">Saldo final (libro)</TableHead><TableHead className="text-right">Saldo real</TableHead><TableHead className="text-right">Diferencia</TableHead><TableHead>Nota</TableHead></TableRow></TableHeader>
              <TableBody>
                {c.cuentas.map((x) => (
                  <TableRow key={x.cuentaId}>
                    <TableCell>{cuentaTexto(x)}</TableCell>
                    <TableCell className="text-right tabular-nums">{dinero(x.saldoFinal)}</TableCell>
                    <TableCell className="text-right tabular-nums">{dinero(x.saldoReal)}</TableCell>
                    <TableCell className={`text-right font-medium tabular-nums ${x.diferencia !== null && !cuadra(x.diferencia) ? "text-destructive" : "text-success"}`}>{x.diferencia === null ? "No disponible" : cuadra(x.diferencia) ? "Cuadra" : dinero(x.diferencia)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{x.nota ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {sinSaldoReal && <p className="text-xs text-muted-foreground">«No disponible»: la conciliación no guardó saldo real para esa cuenta.</p>}

          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">Reporte de movimientos</h2>
            <label htmlFor="cuenta-reporte" className="ml-auto text-xs text-muted-foreground">Cuenta</label>
            <Select value={cuenta} onValueChange={(v) => { setCuenta(v); setOffset(0) }}>
              <SelectTrigger id="cuenta-reporte" className="w-60 bg-background"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas las cuentas</SelectItem>
                {c.cuentas.map((x) => <SelectItem key={x.cuentaId} value={String(x.cuentaId)}>{cuentaTexto(x)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <EstadoModulo origen={detalle.origen} error={detalle.error} nombre="el reporte de movimientos" onReintentar={detalle.reload}>
            {detalle.actualizando && <p role="status" className="text-sm text-muted-foreground">Actualizando el reporte…</p>}
            {detalle.data && <>
              <TablaAuxiliar filas={detalle.data.items} />
              {detalle.data.total > POR_PAGINA && <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">Líneas {offset + 1}–{Math.min(offset + POR_PAGINA, detalle.data.total)} de {detalle.data.total}. Los totales son de las líneas mostradas.</span>
                <div className="flex gap-2">
                  <Button variant="outline" disabled={offset === 0 || detalle.actualizando} onClick={() => setOffset(Math.max(0, offset - POR_PAGINA))}>Anterior</Button>
                  <Button variant="outline" disabled={offset + POR_PAGINA >= detalle.data.total || detalle.actualizando} onClick={() => setOffset(offset + POR_PAGINA)}>Siguiente</Button>
                </div>
              </div>}
            </>}
          </EstadoModulo>
          <p className="text-xs text-muted-foreground">En el reporte, el saldo inicial de cada cuenta va en Debe, por eso el total de Debe lo incluye. Es una fotografía: no cambia si después se modifica una cuenta o se anula un movimiento; en ese caso la conciliación queda «desactualizada». Solo cuentan los pagos verificados o que no requieren verificación.</p>
        </>}
      </EstadoModulo>
    </div>
  )
}
