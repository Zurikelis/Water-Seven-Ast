import * as React from "react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { ArrowDownLeftIcon, ArrowUpRightIcon, ChartColumnIcon, LandmarkIcon, PiggyBankIcon, ReceiptTextIcon, TagsIcon } from "lucide-react"

import { Indicador } from "@/components/cobros/bloques"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { Badge } from "@/components/ui/badge"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TextoConPopover } from "@/components/texto-con-popover"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCuentas } from "@/hooks/use-finanzas"
import { useModuloJunta } from "@/hooks/use-modulo"
import {
  gastosCategoriaRespuestaSchema, recaudacionRespuestaSchema, resumenesMensualesSchema, resumenesTrimestralesSchema, type TipoCargo,
} from "@/lib/modulos/contratos"
import { ETIQUETA_TIPO_CARGO } from "@/lib/modulos/etiquetas"
import { aCentavos, centavosATexto, fechaCorta, lempiras, periodoCorto, sumarDinero, porcentajeDinero } from "@/lib/modulos/formato"
import { hoyLocal } from "@/lib/operaciones-api"
import { TituloModulo } from "@/components/ayuda-tutorial"

const configuracion = {
  ingresos: { label: "Ingresos", color: "var(--chart-1)" },
  egresos: { label: "Egresos", color: "var(--chart-2)" },
} satisfies ChartConfig

const dinero = (centavos: bigint) => lempiras(centavosATexto(centavos))

export default function FinanzasInformesPage() {
  const [hoy] = React.useState(hoyLocal)
  const anioActual = Number(hoy.slice(0, 4))
  const [anio, setAnio] = React.useState(String(anioActual))
  const rango = { desde: `${anio}-01-01`, hasta: `${anio}-12-31` }
  const mensual = useModuloJunta({ permiso: "finanzas.ver", sub: "/informes/resumen-mensual", consulta: rango, schema: resumenesMensualesSchema })
  const trimestral = useModuloJunta({ permiso: "finanzas.ver", sub: "/informes/resumen-trimestral", consulta: { anio }, schema: resumenesTrimestralesSchema })
  const gastos = useModuloJunta({ permiso: "finanzas.ver", sub: "/informes/gastos-por-categoria", consulta: rango, schema: gastosCategoriaRespuestaSchema })
  const recaudacion = useModuloJunta({ permiso: "finanzas.ver", sub: "/informes/recaudacion-por-concepto", consulta: rango, schema: recaudacionRespuestaSchema })
  const cuentas = useCuentas("activo")

  const meses = mensual.data ?? []
  const ingresos = sumarDinero(meses.map((m) => m.ingresos))
  const egresos = sumarDinero(meses.map((m) => m.egresos))
  const datosGrafico = meses.map((m) => ({ mes: periodoCorto(m.mes), ingresos: Number(m.ingresos), egresos: Number(m.egresos) }))

  const porCategoria = React.useMemo(() => {
    const grupos = new Map<number, { categoria: string; movimientos: number; total: bigint }>()
    for (const g of gastos.data ?? []) {
      const fila = grupos.get(g.categoriaId) ?? { categoria: g.categoria, movimientos: 0, total: 0n }
      fila.movimientos += g.cantidadMovimientos
      fila.total += aCentavos(g.totalEgresos)
      grupos.set(g.categoriaId, fila)
    }
    return [...grupos.values()].sort((a, b) => a.total === b.total ? 0 : a.total > b.total ? -1 : 1)
  }, [gastos.data])
  const totalGastos = porCategoria.reduce((a, g) => a + g.total, 0n)

  const porConcepto = React.useMemo(() => {
    const grupos = new Map<TipoCargo, { aplicaciones: number; total: bigint }>()
    for (const r of recaudacion.data ?? []) {
      const fila = grupos.get(r.concepto) ?? { aplicaciones: 0, total: 0n }
      fila.aplicaciones += r.aplicaciones
      fila.total += aCentavos(r.montoRecaudado)
      grupos.set(r.concepto, fila)
    }
    return [...grupos.entries()].sort((a, b) => a[1].total === b[1].total ? 0 : a[1].total > b[1].total ? -1 : 1)
  }, [recaudacion.data])

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="space-y-1 pt-1">
        <TituloModulo modulo="informes">Informes</TituloModulo>
        <p className="max-w-3xl text-sm text-muted-foreground">Consolidado de ingresos, gastos y saldos de la junta por mes, trimestre, categoría y concepto de cobro.</p>
      </div>

      {/* Banda de filtrado con rayado, igual que en Administración. */}
      <BandaFiltros etiqueta="Ejercicio del informe">
        <label htmlFor="ejercicio" className="text-xs text-muted-foreground">Ejercicio</label>
        <Select value={anio} onValueChange={setAnio}>
          <SelectTrigger id="ejercicio" className="w-28 bg-background"><SelectValue /></SelectTrigger>
          <SelectContent>{[anioActual, anioActual - 1, anioActual - 2].map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
        </Select>
      </BandaFiltros>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador titulo={`Ingresos ${anio}`} valor={mensual.data ? dinero(ingresos) : "—"} detalle="Movimientos registrados" icono={ArrowDownLeftIcon} />
        <Indicador titulo={`Egresos ${anio}`} valor={mensual.data ? dinero(egresos) : "—"} detalle="Movimientos registrados" icono={ArrowUpRightIcon} />
        <Indicador titulo="Resultado neto" valor={mensual.data ? dinero(ingresos - egresos) : "—"} alerta={ingresos - egresos < 0} detalle="Ingresos menos egresos" icono={PiggyBankIcon} />
        <EstadoModulo origen={cuentas.origen} error={cuentas.error} nombre="el saldo disponible" onReintentar={cuentas.reload}>
          <Indicador titulo="Saldo disponible" valor={cuentas.data ? dinero(sumarDinero(cuentas.data.map((c) => c.saldoCalculado))) : "—"} detalle="Suma de las cuentas activas hoy" icono={LandmarkIcon} />
        </EstadoModulo>
      </div>

      <Tabs defaultValue="mensual" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="mensual">Resumen mensual</TabsTrigger>
          <TabsTrigger value="trimestral">Resumen trimestral</TabsTrigger>
          <TabsTrigger value="gastos">Gastos por categoría</TabsTrigger>
          <TabsTrigger value="recaudacion">Recaudación por concepto</TabsTrigger>
        </TabsList>

        <TabsContent value="mensual" className="flex flex-col gap-4">
          <EstadoModulo origen={mensual.origen} error={mensual.error} nombre="el resumen mensual" onReintentar={mensual.reload}>
            <section className="overflow-hidden rounded-xl border bg-card">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-medium">Ingresos y egresos por mes</h2>
                <p className="text-xs text-muted-foreground">Comparativa mensual de flujo de caja del ejercicio {anio}.</p>
              </div>
              <div className="p-4">
                {datosGrafico.length === 0 ? <p className="py-8 text-center text-muted-foreground">No hay movimientos en {anio}.</p> : (
                  <ChartContainer config={configuracion} className="h-64 w-full" role="img" aria-label={`Gráfico de ingresos y egresos por mes de ${anio}. Los mismos datos están en la tabla siguiente.`}>
                    <BarChart data={datosGrafico}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="mes" tickLine={false} axisLine={false} />
                      <YAxis tickLine={false} axisLine={false} width={56} />
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <ChartLegend content={<ChartLegendContent />} />
                      <Bar dataKey="ingresos" fill="var(--color-ingresos)" radius={4} />
                      <Bar dataKey="egresos" fill="var(--color-egresos)" radius={4} />
                    </BarChart>
                  </ChartContainer>
                )}
              </div>
            </section>
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-medium">Detalle mensual</h2>
                <p className="text-xs text-muted-foreground">Del mes más reciente al más antiguo, con el total del ejercicio al pie.</p>
              </div>
              <Table>
                <TableHeader><TableRow><TableHead>Mes</TableHead><TableHead className="text-right">Ingresos</TableHead><TableHead className="text-right">Egresos</TableHead><TableHead className="text-right whitespace-normal">Resultado neto</TableHead></TableRow></TableHeader>
                <TableBody>
                  {meses.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={4} className="p-0 whitespace-normal">
                        <EstadoVacio icono={ChartColumnIcon} titulo="Sin movimientos en el ejercicio." descripcion="Elige otro ejercicio o registra movimientos en el libro." />
                      </TableCell>
                    </TableRow>
                  )}
                  {[...meses].reverse().map((m) => (
                    <TableRow key={m.mes}>
                      <TableCell className="font-medium">{periodoCorto(m.mes)}</TableCell>
                      <TableCell className="text-right tabular-nums">{lempiras(m.ingresos)}</TableCell>
                      <TableCell className="text-right tabular-nums">{lempiras(m.egresos)}</TableCell>
                      <TableCell className={`text-right tabular-nums ${m.resultadoNeto.startsWith("-") ? "text-destructive" : "text-success"}`}>{lempiras(m.resultadoNeto)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                {meses.length > 0 && <TableFooter><TableRow><TableCell>Total {anio}</TableCell><TableCell className="text-right tabular-nums">{dinero(ingresos)}</TableCell><TableCell className="text-right tabular-nums">{dinero(egresos)}</TableCell><TableCell className="text-right tabular-nums">{dinero(ingresos - egresos)}</TableCell></TableRow></TableFooter>}
              </Table>
            </div>
          </EstadoModulo>
        </TabsContent>

        <TabsContent value="trimestral">
          <EstadoModulo origen={trimestral.origen} error={trimestral.error} nombre="el resumen trimestral" onReintentar={trimestral.reload}>
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-medium">Resumen trimestral {anio}</h2>
                <p className="text-xs text-muted-foreground">Saldos y flujos de cada trimestre; el saldo registrado sale del cierre de cuentas.</p>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Trimestre</TableHead><TableHead className="hidden text-right @4xl/main:table-cell">Saldo inicial</TableHead><TableHead className="hidden text-right @3xl/main:table-cell">Mensualidades</TableHead>
                    <TableHead className="hidden text-right @4xl/main:table-cell">Otros ingresos</TableHead><TableHead className="text-right">Gastos</TableHead><TableHead className="text-right">Saldo calculado</TableHead>
                    <TableHead className="hidden text-right @4xl/main:table-cell">Saldo registrado</TableHead><TableHead className="hidden @xl/main:table-cell">Diferencia</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(trimestral.data ?? []).length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={8} className="p-0 whitespace-normal">
                        <EstadoVacio icono={ChartColumnIcon} titulo="Sin movimientos en el ejercicio." descripcion="Elige otro ejercicio o registra movimientos en el libro." />
                      </TableCell>
                    </TableRow>
                  )}
                  {(trimestral.data ?? []).map((t) => (
                    <TableRow key={`${t.anio}-${t.trimestre}`}>
                      <TableCell className="font-medium whitespace-normal">T{t.trimestre} {t.anio}<br /><span className="text-xs text-muted-foreground">{fechaCorta(t.inicio)} – {fechaCorta(t.fin)}</span>
                        <span className="mt-1 flex @xl/main:hidden">{t.diferencia === null ? <Badge variant="secondary">Sin cierre</Badge> : aCentavos(t.diferencia) === 0n ? <Badge>Conciliado</Badge> : <Badge variant="destructive">{lempiras(t.diferencia)}</Badge>}</span>
                      </TableCell>
                      <TableCell className="hidden text-right tabular-nums @4xl/main:table-cell">{lempiras(t.saldoInicial)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums @3xl/main:table-cell">{lempiras(t.ingresosMensualidades)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums @4xl/main:table-cell">{lempiras(t.otrosIngresos)}</TableCell>
                      <TableCell className="text-right tabular-nums">{lempiras(t.gastos)}</TableCell>
                      <TableCell className="text-right tabular-nums">{lempiras(t.saldoCalculado)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums @4xl/main:table-cell">{t.saldoRegistrado ? lempiras(t.saldoRegistrado) : "—"}</TableCell>
                      <TableCell className="hidden @xl/main:table-cell">{t.diferencia === null ? <Badge variant="secondary">Sin cierre</Badge> : aCentavos(t.diferencia) === 0n ? <Badge>Conciliado</Badge> : <Badge variant="destructive">{lempiras(t.diferencia)}</Badge>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </EstadoModulo>
        </TabsContent>

        <TabsContent value="gastos">
          <EstadoModulo origen={gastos.origen} error={gastos.error} nombre="los gastos por categoría" onReintentar={gastos.reload}>
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-medium">Gastos por categoría {anio}</h2>
                <p className="text-xs text-muted-foreground">De la categoría con más gasto a la de menos.</p>
              </div>
              <Table>
                <TableHeader><TableRow><TableHead>Categoría</TableHead><TableHead className="hidden text-right @xl/main:table-cell">Movimientos</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="hidden text-right @2xl/main:table-cell">Parte del gasto</TableHead></TableRow></TableHeader>
                <TableBody>
                  {porCategoria.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={4} className="p-0 whitespace-normal">
                        <EstadoVacio icono={TagsIcon} titulo="Sin gastos en el ejercicio." descripcion="Los gastos registrados en el libro de movimientos aparecerán aquí." />
                      </TableCell>
                    </TableRow>
                  )}
                  {porCategoria.map((g) => (
                    <TableRow key={g.categoria}>
                      <TableCell className="w-full max-w-0 font-medium"><TextoConPopover texto={g.categoria} /></TableCell>
                      <TableCell className="hidden text-right tabular-nums @xl/main:table-cell">{g.movimientos}</TableCell>
                      <TableCell className="text-right tabular-nums">{dinero(g.total)}</TableCell>
                      <TableCell className="hidden text-right tabular-nums @2xl/main:table-cell">{totalGastos > 0 ? `${porcentajeDinero(g.total, totalGastos, 1)}%` : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                {porCategoria.length > 0 && <TableFooter><TableRow><TableCell>Total</TableCell><TableCell className="hidden text-right tabular-nums @xl/main:table-cell">{porCategoria.reduce((a, g) => a + g.movimientos, 0)}</TableCell><TableCell className="text-right tabular-nums">{dinero(totalGastos)}</TableCell><TableCell className="hidden @2xl/main:table-cell" /></TableRow></TableFooter>}
              </Table>
            </div>
          </EstadoModulo>
        </TabsContent>

        <TabsContent value="recaudacion">
          <EstadoModulo origen={recaudacion.origen} error={recaudacion.error} nombre="la recaudación por concepto" onReintentar={recaudacion.reload}>
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="border-b px-4 py-3">
                <h2 className="text-sm font-medium">Recaudación por concepto {anio}</h2>
                <p className="text-xs text-muted-foreground">Lo cobrado en el ejercicio según el tipo de cargo que cubrió cada pago.</p>
              </div>
              <Table>
                <TableHeader><TableRow><TableHead>Concepto</TableHead><TableHead className="text-right">Aplicaciones</TableHead><TableHead className="text-right">Recaudado</TableHead></TableRow></TableHeader>
                <TableBody>
                  {porConcepto.length === 0 && (
                    <TableRow className="hover:bg-transparent">
                      <TableCell colSpan={3} className="p-0 whitespace-normal">
                        <EstadoVacio icono={ReceiptTextIcon} titulo="Sin cobros en el ejercicio." descripcion="Los pagos registrados en Caja aparecerán aquí por concepto." />
                      </TableCell>
                    </TableRow>
                  )}
                  {porConcepto.map(([concepto, f]) => (
                    <TableRow key={concepto}><TableCell className="font-medium">{ETIQUETA_TIPO_CARGO[concepto]}</TableCell><TableCell className="text-right tabular-nums">{f.aplicaciones}</TableCell><TableCell className="text-right tabular-nums">{dinero(f.total)}</TableCell></TableRow>
                  ))}
                </TableBody>
                {porConcepto.length > 0 && <TableFooter><TableRow><TableCell>Total</TableCell><TableCell className="text-right tabular-nums">{porConcepto.reduce((a, [, f]) => a + f.aplicaciones, 0)}</TableCell><TableCell className="text-right tabular-nums">{dinero(porConcepto.reduce((a, [, f]) => a + f.total, 0n))}</TableCell></TableRow></TableFooter>}
              </Table>
            </div>
          </EstadoModulo>
        </TabsContent>
      </Tabs>
    </div>
  )
}
