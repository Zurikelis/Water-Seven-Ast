"use client"

import { Link, useNavigate } from "react-router"
import { UsersIcon } from "lucide-react"
import { useAuth } from "@/components/auth-provider"
import { EstadoVacio } from "@/components/estado-vacio"
import type { Dashboard } from "@/lib/modulos/contratos"
import { lempiras } from "@/lib/modulos/formato"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

/** Las 10 conexiones con más deuda, con la tabla en su estilo por defecto y el enlace al filtro «En mora» de Abonados. */
export function DataTable({ data, puedeSuspender }: { data: Dashboard["morosos"]; puedeSuspender: boolean }) {
  const navigate = useNavigate()
  const { juntaId } = useAuth()
  return (
    <section aria-label="Reporte de morosidad" className="space-y-4 border-t pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">Reporte de morosidad</h2>
          <p className="text-sm text-muted-foreground">Las 10 conexiones con mayor deuda en mensualidades a la fecha de hoy</p>
        </div>
        <Link to={`/abonados?mora=mora&junta=${juntaId}`} className="text-sm font-medium underline-offset-4 hover:underline">Ver todos en Abonados →</Link>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        {data.length === 0 ? <EstadoVacio icono={UsersIcon} titulo="Sin conexiones morosas" descripcion="No hay conexiones activas o suspendidas con mensualidades vencidas." /> : <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Conexión</TableHead>
              <TableHead>Abonado</TableHead>
              <TableHead>Calle</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Meses</TableHead>
              <TableHead className="text-right">Deuda</TableHead>
              <TableHead>Marca</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((fila) => (
              <TableRow key={fila.conexion}>
                <TableCell className="font-medium text-primary">
                  {fila.conexion}
                </TableCell>
                <TableCell>{fila.abonado}</TableCell>
                <TableCell>{fila.calle ?? "—"}</TableCell>
                <TableCell>
                  <Badge
                    variant={fila.estado === "activa" ? "secondary" : "destructive"}
                  >
                    {fila.estado === "activa" ? "Activa" : "Suspendida"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {fila.meses}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {lempiras(fila.deuda)}
                </TableCell>
                <TableCell>
                  {fila.marca === "debe_suspenderse" ? (
                    <div className="flex items-center gap-2">
                      <Badge variant="destructive">Debe suspenderse</Badge>
                      {puedeSuspender && <Button size="sm" variant="outline" onClick={() => navigate(`/abonados?mora=suspender&junta=${juntaId}`)}>
                        Suspender
                      </Button>}
                    </div>
                  ) : fila.marca ? (
                    <Badge variant="outline">Ya suspendida</Badge>
                  ) : (
                    "—"
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>}
      </div>
    </section>
  )
}
