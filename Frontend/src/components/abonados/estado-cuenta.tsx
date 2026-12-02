import * as React from "react"
import { ArrowRightIcon } from "lucide-react"
import { Link } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { FranjaResumen, PiePaginacion } from "@/components/cobros/bloques"
import { EsqueletoEstadoCuenta } from "@/components/estados-carga"
import { EstadoModulo } from "@/components/modulo-estado"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useOperacion } from "@/hooks/use-abonados-api"
import { cargosRespuestaSchema } from "@/lib/modulos/contratos"
import { conexionDetalleSchema } from "@/lib/modulos/contratos-operacion"
import { ETIQUETA_ESTADO_CARGO, ETIQUETA_TIPO_CARGO, VARIANTE_ESTADO_CARGO } from "@/lib/modulos/etiquetas"
import { fechaCorta, lempiras } from "@/lib/modulos/formato"

type ConexionResumen = { conexionId: number; codigo: string; estado: string }

/**
 * Estado de cuenta de una conexión: lo cargado, lo pagado y el saldo, más sus cargos paginados. Reutiliza los mismos
 * endpoints de la ficha de la conexión (`/conexiones/:id` y `/cargos`); no hay datos nuevos.
 */
function EstadoCuentaConexion({ conexion }: { conexion: ConexionResumen }) {
  const auth = useAuth()
  const [pagina, setPagina] = React.useState(0)
  const [porPagina, setPorPagina] = React.useState(8)
  const detalle = useOperacion("conexiones.ver", `/conexiones/${conexion.conexionId}`, conexionDetalleSchema)
  const cargos = useOperacion("cobros.ver", "/cargos", cargosRespuestaSchema, { conexionId: conexion.conexionId, limit: porPagina, offset: pagina * porPagina })
  const d = detalle.data
  const resumen = cargos.data?.resumen
  const adeuda = (d ? Number(d.saldoPendiente) : Number(resumen?.pendiente ?? 0)) > 0
  const cifras = d
    ? [
        { titulo: "Total cargado", valor: lempiras(d.totalCargado) },
        { titulo: "Total pagado", valor: lempiras(d.totalPagado) },
        { titulo: "Saldo pendiente", valor: lempiras(d.saldoPendiente), alerta: adeuda, detalle: d.mesesAdeudados > 0 ? `${d.mesesAdeudados} ${d.mesesAdeudados === 1 ? "mensualidad adeudada" : "mensualidades adeudadas"}` : "Al día" },
      ]
    : resumen
      ? [{ titulo: "Saldo pendiente", valor: lempiras(resumen.pendiente), alerta: adeuda }, { titulo: "Cobrado", valor: lempiras(resumen.cobrado) }]
      : null

  return (
    <EstadoModulo origen={cargos.origen} error={cargos.error} nombre="el estado de cuenta" onReintentar={cargos.reload} esqueleto={<EsqueletoEstadoCuenta />}>
      {cargos.data && (
        <div className="flex flex-col gap-4">
          {cifras && <FranjaResumen etiqueta={`Resumen de la cuenta de ${conexion.codigo}`} cifras={cifras} />}
          <div className="overflow-hidden rounded-xl border bg-card" aria-busy={cargos.actualizando}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Concepto</TableHead>
                  <TableHead className="hidden sm:table-cell">Vence</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cargos.data.items.length === 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={4} className="py-10 text-center whitespace-normal text-muted-foreground">Esta conexión todavía no tiene cargos.</TableCell>
                  </TableRow>
                )}
                {cargos.data.items.map((c) => (
                  <TableRow key={c.cargoId}>
                    <TableCell className="whitespace-normal">
                      <p className="font-medium">{c.descripcion ?? ETIQUETA_TIPO_CARGO[c.tipo]}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">Emitido el {fechaCorta(c.fechaEmision)} · {lempiras(c.monto)}</p>
                    </TableCell>
                    <TableCell className="hidden tabular-nums sm:table-cell">{fechaCorta(c.fechaVencimiento)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{lempiras(c.saldo)}</TableCell>
                    <TableCell><Badge variant={VARIANTE_ESTADO_CARGO[c.estado]}>{ETIQUETA_ESTADO_CARGO[c.estado]}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <PiePaginacion total={cargos.data.total} pagina={pagina} porPagina={porPagina} nombre="cargos" onPagina={setPagina} onPorPagina={setPorPagina} />
          </div>
          <Button variant="link" className="h-auto self-start p-0" asChild>
            <Link to={`/abonados/conexiones/${encodeURIComponent(conexion.codigo)}?junta=${auth.juntaId}`}>Ver la ficha completa de {conexion.codigo} <ArrowRightIcon /></Link>
          </Button>
        </div>
      )}
    </EstadoModulo>
  )
}

/**
 * Sección «Estado de cuenta» de la ficha del abonado. El estado de cuenta es por conexión: con varias, un selector
 * elige cuál ver. Solo se muestra a quien puede consultar cobros.
 */
export function EstadoCuentaAbonado({ conexiones }: { conexiones: ConexionResumen[] }) {
  const auth = useAuth()
  const [elegida, setElegida] = React.useState<string | null>(null)
  if (!auth.can("cobros.ver") || conexiones.length === 0) return null
  const conexion = conexiones.find((c) => String(c.conexionId) === elegida) ?? conexiones[0]!
  return (
    <section aria-label="Estado de cuenta" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h3 className="text-base font-semibold">Estado de cuenta</h3>
        {conexiones.length > 1 && (
          <div className="flex items-center gap-2">
            <Label htmlFor="cuenta-conexion" className="text-xs text-muted-foreground">Conexión</Label>
            <Select value={String(conexion.conexionId)} onValueChange={setElegida}>
              <SelectTrigger id="cuenta-conexion" className="w-44 bg-background"><SelectValue /></SelectTrigger>
              <SelectContent>
                {conexiones.map((c) => <SelectItem key={c.conexionId} value={String(c.conexionId)}>{c.codigo} · {c.estado}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <EstadoCuentaConexion key={conexion.conexionId} conexion={conexion} />
    </section>
  )
}
