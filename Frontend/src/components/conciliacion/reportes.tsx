import * as React from "react"
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts"

import { FranjaResumen } from "@/components/cobros/bloques"
import { EstadoModulo } from "@/components/modulo-estado"
import { Badge } from "@/components/ui/badge"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Field, FieldLabel } from "@/components/ui/field"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useModuloJunta } from "@/hooks/use-modulo"
import { cuentaTexto, dineroConciliacion as dinero, hoyHonduras } from "@/lib/conciliaciones"
import { aCentavos, lempiras } from "@/lib/modulos/dinero"
import { reporteConciliacionesRespuestaSchema, type Indicador, type MesReporte } from "@/lib/modulos/contratos-conciliaciones"

const config = {
  ingresos: { label: "Ingresos", color: "var(--success)" },
  egresos: { label: "Egresos", color: "var(--destructive)" },
  saldoFinal: { label: "Dinero al cierre del mes (eje derecho)", color: "var(--foreground)" },
} satisfies ChartConfig

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
const nombreMes = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1] ?? mes

/** Motivos que entrega la API cuando un dato no es verificable; un código desconocido se muestra tal cual. */
const CAUSAS: Record<string, string> = {
  conciliacion_desactualizada: "Hay conciliaciones desactualizadas en el periodo",
  cuentas_de_existencia_desconocida: "No se sabe si algunas cuentas existían ese mes",
  dias_sin_conciliar: "Quedan días del mes sin conciliar",
  egresos_en_cero: "No hubo egresos para comparar",
  emitido_en_cero_o_sin_dato: "No hubo cobros emitidos o falta el dato",
  ingresos_en_cero: "No hubo ingresos para comparar",
  mes_en_curso: "El mes todavía no termina",
  mes_futuro: "Mes futuro",
  recaudacion_incompleta: "Faltan datos de recaudación de algún mes",
  sin_dato_de_existencia: "No hay dato de cuándo existió la cuenta",
  sin_meses_con_cobertura_completa: "Ningún mes tiene todas sus cuentas conciliadas",
  cargos_anulados_sin_fecha: "Hay cargos anulados sin fecha de anulación",
  no_verificable: "No se puede verificar",
}
const causa = (c: string | null) => (c ? CAUSAS[c] ?? c.replaceAll("_", " ") : "Sin datos")
const COBERTURA = { completa: "Completa", incompleta: "Incompleta", desactualizada: "Desactualizada", no_verificable: "No verificable" } as const
const porcentaje = (valor: string | null) => (valor === null ? null : `${valor} %`)
/** Solo para dibujar el gráfico: los cálculos de dinero se hacen en SQL; null deja el hueco del mes. */
const paraGrafico = (valor: string | null) => (valor === null ? null : Number(valor))

function Seccion({ titulo, ayuda, children }: { titulo: string; ayuda: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-4 border-t pt-8">
      <div className="max-w-3xl">
        <h2 className="text-lg font-semibold">{titulo}</h2>
        <p className="text-sm text-muted-foreground">{ayuda}</p>
      </div>
      {children}
    </section>
  )
}

function ValorIndicador({ indicador, formato }: { indicador: Indicador; formato: (v: string) => string }) {
  return indicador.valor === null
    ? <><dd className="text-2xl font-semibold tracking-tight">No disponible</dd><dd className="text-sm text-muted-foreground">{causa(indicador.causa)}</dd></>
    : <dd className="text-2xl font-semibold tracking-tight">{formato(indicador.valor)}</dd>
}

const celda = (valor: string | null, m: MesReporte) => (valor === null ? <span className="text-muted-foreground" title={causa(m.cobertura.causa)}>—</span> : lempiras(valor))

/**
 * Reportes de las conciliaciones, para quien no es contador. Todo sale de la API: los meses sin cobertura completa o con
 * datos que no se pueden verificar se muestran como «No disponible» con su motivo; nunca se rellenan con cero.
 */
export function ReportesConciliacion() {
  const anioActual = Number(hoyHonduras().slice(0, 4))
  const [anio, setAnio] = React.useState(anioActual)
  const recurso = useModuloJunta({ permiso: "finanzas.ver", sub: "/conciliaciones/reportes", consulta: { anio }, schema: reporteConciliacionesRespuestaSchema })
  const r = recurso.data
  const serie = r?.serieMensual.map((m) => ({ ...m, nombre: nombreMes(m.mes).slice(0, 3), gIngresos: paraGrafico(m.ingresos), gEgresos: paraGrafico(m.egresos), gSaldo: paraGrafico(m.saldoFinal) })) ?? []
  const completos = r?.serieMensual.filter((m) => m.cobertura.estado === "completa").length ?? 0
  const terminados = r?.serieMensual.filter((m) => m.estadoMes === "terminado").length ?? 0
  const ingresos = r?.porCategoria.filter((c) => c.tipo === "ingreso") ?? []
  const egresos = r?.porCategoria.filter((c) => c.tipo === "egreso") ?? []

  return (
    <div className="flex flex-col gap-8">
      <Field className="w-40">
        <FieldLabel htmlFor="anio-reporte">Año</FieldLabel>
        <Select value={String(anio)} onValueChange={(v) => setAnio(Number(v))}>
          <SelectTrigger id="anio-reporte"><SelectValue /></SelectTrigger>
          <SelectContent>{Array.from({ length: 5 }, (_, i) => anioActual - i).map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
        </Select>
      </Field>
      <EstadoModulo origen={recurso.origen} error={recurso.error} nombre="los reportes de conciliación" onReintentar={recurso.reload}>
        {recurso.actualizando && <p role="status" className="text-sm text-muted-foreground">Actualizando reportes…</p>}
        {r && <>
          <FranjaResumen etiqueta="Resumen del año" cifras={[
            { titulo: "Meses con cobertura completa", valor: `${completos} de ${terminados}`, detalle: "Meses terminados con todas sus cuentas conciliadas y vigentes", alerta: completos < terminados },
            { titulo: "Margen del año", valor: r.indicadores.margenAnual.valor === null ? "No disponible" : `${r.indicadores.margenAnual.valor} %`, detalle: r.indicadores.margenAnual.valor === null ? causa(r.indicadores.margenAnual.causa) : "Solo meses con cobertura completa" },
            { titulo: "Recaudación del año", valor: porcentaje(r.indicadores.recaudacionAnual.valor) ?? "No disponible", detalle: r.indicadores.recaudacionAnual.valor === null ? causa(r.indicadores.recaudacionAnual.causa) : "Cobrado frente a emitido" },
            { titulo: "Mayor gasto", valor: r.indicadores.mayorGasto?.categoria ?? "Sin datos", detalle: r.indicadores.mayorGasto ? lempiras(r.indicadores.mayorGasto.monto) : undefined },
          ]}>
            Los indicadores consolidados solo usan meses terminados con cobertura completa; el resto se ve en la tabla mes a mes.
          </FranjaResumen>

          <Seccion titulo="Cuánto entra y cuánto sale cada mes" ayuda="Si la barra de ingresos es más alta que la de egresos, ese mes la junta ahorró. La línea (eje de la derecha) muestra cuánto dinero quedó al cerrar el mes. Los meses sin conciliar quedan vacíos.">
            <ChartContainer config={config} className="h-72 w-full">
              <ComposedChart data={serie} margin={{ left: 4, right: 4 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="nombre" tickLine={false} axisLine={false} />
                <YAxis yAxisId="mes" tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)} mil`} />
                <YAxis yAxisId="saldo" orientation="right" tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)} mil`} />
                <ChartTooltip content={<ChartTooltipContent formatter={(valor) => lempiras(Number(valor).toFixed(2))} />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar yAxisId="mes" dataKey="gIngresos" name="ingresos" fill="var(--color-ingresos)" radius={[4, 4, 0, 0]} />
                <Bar yAxisId="mes" dataKey="gEgresos" name="egresos" fill="var(--color-egresos)" radius={[4, 4, 0, 0]} />
                <Line yAxisId="saldo" dataKey="gSaldo" name="saldoFinal" stroke="var(--color-saldoFinal)" strokeWidth={2} dot={false} connectNulls={false} />
              </ComposedChart>
            </ChartContainer>
          </Seccion>

          <Seccion titulo="Mes a mes" ayuda="Cobertura: si todas las cuentas que existían ese mes están conciliadas y vigentes. «—» significa que el dato no se puede verificar; pasa el cursor para ver el motivo.">
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader><TableRow><TableHead>Mes</TableHead><TableHead>Cobertura</TableHead><TableHead className="text-right">Ingresos</TableHead><TableHead className="text-right">Egresos</TableHead><TableHead className="text-right">Saldo final</TableHead></TableRow></TableHeader>
                <TableBody>{r.serieMensual.map((m) => (
                  <TableRow key={m.mes}>
                    <TableCell>{nombreMes(m.mes)}</TableCell>
                    <TableCell><Badge variant={m.cobertura.estado === "completa" ? "outline" : "secondary"} title={m.cobertura.causa ? causa(m.cobertura.causa) : undefined}>{m.estadoMes === "futuro" ? "Futuro" : COBERTURA[m.cobertura.estado]}</Badge></TableCell>
                    <TableCell className="text-right tabular-nums">{celda(m.ingresos, m)}</TableCell>
                    <TableCell className="text-right tabular-nums">{celda(m.egresos, m)}</TableCell>
                    <TableCell className="text-right tabular-nums">{celda(m.saldoFinal, m)}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
          </Seccion>

          <Seccion titulo="¿Se cobra lo que se emite?" ayuda="Emitido: cargos con fecha de emisión en el mes. Cobrado: pagos del mes verificados o que no requieren verificación. Pueden superar el 100 % si se cobra deuda de meses anteriores. «Por cobrar» es lo pendiente al último día del mes.">
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader><TableRow><TableHead>Mes</TableHead><TableHead className="text-right">Emitido</TableHead><TableHead className="text-right">Cobrado</TableHead><TableHead className="min-w-40">Se cobró</TableHead><TableHead className="text-right">Por verificar</TableHead><TableHead className="text-right">Por cobrar al cierre</TableHead></TableRow></TableHeader>
                <TableBody>{r.serieMensual.filter((m) => m.estadoMes !== "futuro").map((m) => {
                  const pct = m.recaudacionPorcentaje
                  return (
                    <TableRow key={m.mes}>
                      <TableCell>{nombreMes(m.mes)}</TableCell>
                      <TableCell className="text-right tabular-nums">{dinero(m.emitido)}</TableCell>
                      <TableCell className="text-right tabular-nums">{dinero(m.cobrado)}</TableCell>
                      <TableCell>{pct === null ? <span className="text-xs text-muted-foreground">No disponible</span> : <div className="flex items-center gap-2"><Progress value={Math.min(100, Number(pct))} className="h-1.5 w-20" aria-label={`Se cobró ${pct} % en ${nombreMes(m.mes)}`} /><span className="text-xs tabular-nums">{pct} %</span></div>}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">{m.pendienteVerificar && aCentavos(m.pendienteVerificar) !== 0n ? lempiras(m.pendienteVerificar) : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{m.porCobrar === null ? <span className="text-muted-foreground" title={causa(m.porCobrarCausa)}>No disponible</span> : lempiras(m.porCobrar)}</TableCell>
                    </TableRow>
                  )
                })}</TableBody>
              </Table>
            </div>
          </Seccion>

          <Seccion titulo="De dónde viene y a dónde va el dinero" ayuda="Ingresos y egresos de las conciliaciones vigentes del año, por categoría.">
            {r.porCategoria.length === 0 ? <p className="text-sm text-muted-foreground">Sin movimientos conciliados en {anio}.</p> : <div className="grid gap-8 lg:grid-cols-2">
              {[{ titulo: "Ingresos", filas: ingresos }, { titulo: "Egresos", filas: egresos }].map((g) => (
                <div key={g.titulo} className="flex flex-col gap-2"><h3 className="text-sm font-semibold">{g.titulo}</h3>
                  <ul className="divide-y border-y">{g.filas.map((f) => (
                    <li key={f.categoria} className="grid items-center gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_7rem_4rem]">
                      <span className="text-sm">{f.categoria}</span>
                      <span className="text-sm font-medium tabular-nums sm:text-right">{lempiras(f.monto)}</span>
                      <span className="text-xs text-muted-foreground tabular-nums sm:text-right">{f.porcentaje} %</span>
                      <Progress value={Math.min(100, Number(f.porcentaje))} className="h-1.5 sm:col-span-3" aria-label={`${f.categoria}: ${f.porcentaje} % del total`} />
                    </li>
                  ))}</ul>
                </div>
              ))}
            </div>}
          </Seccion>

          <Seccion titulo="Indicadores clave" ayuda="Calculados solo con meses terminados que tienen cobertura completa y vigente.">
            <dl className="grid divide-y border-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="flex flex-col gap-1 py-4 sm:px-5 sm:first:pl-0"><dt className="text-xs text-muted-foreground">Margen del año</dt><ValorIndicador indicador={r.indicadores.margenAnual} formato={(v) => `${v} %`} /><dd className="text-sm text-muted-foreground">De cada L 100 que entran, lo que sobra después de pagar los gastos.</dd></div>
              <div className="flex flex-col gap-1 py-4 sm:px-5"><dt className="text-xs text-muted-foreground">Meses de gasto cubiertos</dt><ValorIndicador indicador={r.indicadores.mesesDeGastoCubiertos} formato={(v) => `${v} meses`} /><dd className="text-sm text-muted-foreground">Cuántos meses de gastos paga el dinero disponible al ritmo de esos meses.</dd></div>
              <div className="flex flex-col gap-1 py-4 sm:px-5 sm:last:pr-0"><dt className="text-xs text-muted-foreground">Recaudación del año</dt><ValorIndicador indicador={r.indicadores.recaudacionAnual} formato={(v) => `${v} %`} /><dd className="text-sm text-muted-foreground">Lo cobrado frente a lo emitido.</dd></div>
            </dl>
          </Seccion>

          <Seccion titulo="Cuentas al cierre" ayuda="Lo que dice el libro frente a lo que dicen el extracto o el arqueo en la última conciliación vigente de cada cuenta.">
            <div className="overflow-x-auto rounded-xl border bg-card">
              <Table>
                <TableHeader><TableRow><TableHead>Cuenta</TableHead><TableHead className="text-right">Saldo según el libro</TableHead><TableHead className="text-right">Saldo real</TableHead><TableHead className="text-right">Diferencia</TableHead><TableHead>Existencia</TableHead></TableRow></TableHeader>
                <TableBody>{r.cuentasAlCierre.map((c) => (
                  <TableRow key={c.cuentaId}>
                    <TableCell>{cuentaTexto(c)}</TableCell>
                    <TableCell className="text-right tabular-nums">{dinero(c.saldoLibro)}</TableCell>
                    <TableCell className="text-right tabular-nums">{dinero(c.saldoReal)}</TableCell>
                    <TableCell className={`text-right font-medium tabular-nums ${c.diferencia !== null && aCentavos(c.diferencia) !== 0n ? "text-destructive" : ""}`}>{c.diferencia === null ? "No disponible" : aCentavos(c.diferencia) === 0n ? "Cuadra" : lempiras(c.diferencia)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{c.existencia === "existia" ? "Existía" : c.existencia === "no_existia" ? "No existía" : `Desconocida${c.motivo ? ` (${causa(c.motivo)})` : ""}`}</TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </div>
          </Seccion>
        </>}
      </EstadoModulo>
    </div>
  )
}
