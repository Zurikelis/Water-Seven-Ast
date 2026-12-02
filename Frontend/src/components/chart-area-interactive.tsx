"use client"

import { Area, AreaChart, CartesianGrid, XAxis } from "recharts"
import { ChartAreaIcon } from "lucide-react"
import { EstadoVacio } from "@/components/estado-vacio"
import type { Dashboard } from "@/lib/modulos/contratos"
import { lempiras, periodoCorto } from "@/lib/modulos/formato"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"

const chartConfig = {
  total: {
    label: "Pagos recibidos (L)",
    color: "var(--primary)",
  },
} satisfies ChartConfig

const formatDate = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString("es-HN", {
    day: "numeric",
    month: "short",
  })

/**
 * Pagos recibidos por día del mes elegido, sin tarjeta: título, descripción y selector de mes arriba y el gráfico debajo.
 * `meses` son los períodos «AAAA-MM» elegibles; `onMes` recibe el elegido.
 */
export function ChartAreaInteractive({ mes, pagos, meses, onMes }: { mes: string; pagos: Dashboard["pagosPorDia"]; meses: string[]; onMes: (mes: string) => void }) {
  // Recharts necesita coordenadas numéricas. El importe original se conserva para mostrarlo.
  const chartData = pagos.map(({ fecha, total }) => ({ date: fecha, total: Number(total), importe: total }))
  return (
    <section aria-label="Pagos recibidos" className="space-y-4 border-t pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Pagos recibidos</h2>
          <p className="text-sm text-muted-foreground">Pagos registrados (incluye pendientes de verificar) de {periodoCorto(`${mes}-01`)}, en lempiras</p>
        </div>
        <Select value={mes} onValueChange={onMes}>
          <SelectTrigger aria-label="Mes de los pagos" className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>{meses.map((m) => <SelectItem key={m} value={m}>{periodoCorto(`${m}-01`)}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {pagos.length === 0 ? <EstadoVacio icono={ChartAreaIcon} titulo="Sin pagos registrados" descripcion="No hay pagos recibidos en este mes." /> : <ChartContainer config={chartConfig} className="aspect-auto h-62.5 w-full">
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id="fillTotal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-total)" stopOpacity={0.8} />
              <stop offset="95%" stopColor="var(--color-total)" stopOpacity={0.1} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="date"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={32}
            tickFormatter={formatDate}
          />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                labelFormatter={(value) => formatDate(String(value))}
                formatter={(_value, _name, item) => lempiras(item.payload.importe)}
                indicator="dot"
              />
            }
          />
          <Area
            dataKey="total"
            type="natural"
            fill="url(#fillTotal)"
            stroke="var(--color-total)"
          />
        </AreaChart>
      </ChartContainer>}
    </section>
  )
}
