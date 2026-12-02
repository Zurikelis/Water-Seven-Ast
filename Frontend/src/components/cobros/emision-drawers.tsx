import { soloDigitos } from "@/lib/validaciones"
import * as React from "react"
import { avisarExito } from "@/lib/avisar"

import { BuscadorConexion } from "@/components/cobros/buscador-conexion"
import { FormDrawer } from "@/components/catalogo-drawers"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useAccionJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import type { ConexionCobro, PreviaMensualidades } from "@/lib/modulos/contratos"
import { lempiras, periodoCorto } from "@/lib/modulos/formato"

/** Confirmación de la emisión masiva: resume lo que se generará antes de escribir. */
export function ConfirmarEmisionDrawer({ open, onOpenChange, resumen }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  resumen: PreviaMensualidades
}) {
  const ejecutar = useAccionJunta()
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo={`Generar mensualidades de ${periodoCorto(resumen.periodo)}`}
      descripcion="Se genera una mensualidad por cada conexión activa que todavía no la tenga."
      etiquetaGuardar="Confirmar y generar"
      valido={resumen.porCrear > 0}
      onSubmit={async () => {
        const resultado = await ejecutar({
          real: (base) => api<{ creadas: number }>(`${base}/mensualidades/generar`, { method: "POST", body: jsonBody({ periodo: resumen.periodo }) }),
        })
        avisarExito(`Se generaron ${resultado.creadas} mensualidades`)
      }}
    >
      <dl className="flex flex-col gap-3 rounded-lg border p-4 text-sm">
        <div className="flex justify-between"><dt>Conexiones activas</dt><dd className="tabular-nums">{resumen.conexionesActivas}</dd></div>
        <div className="flex justify-between font-medium"><dt>Se generarán</dt><dd className="tabular-nums">{resumen.porCrear} cargos</dd></div>
        <div className="flex justify-between"><dt>Ya emitidas (se omiten)</dt><dd className="tabular-nums">{resumen.yaExistentes}</dd></div>
        <div className="flex justify-between border-t pt-3 font-medium"><dt>Monto estimado</dt><dd className="tabular-nums">{lempiras(resumen.montoEstimado)}</dd></div>
      </dl>
      <p className="text-sm text-muted-foreground">
        Volver a generar el mismo período no duplica cargos. Cada cargo generado se puede anular mientras no tenga pagos aplicados.
      </p>
    </FormDrawer>
  )
}

/** Genera de 1 a 24 mensualidades futuras para una conexión activa. */
export function AnticiposDrawer({ open, onOpenChange }: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const ejecutar = useAccionJunta()
  const [conexion, setConexion] = React.useState<ConexionCobro | null>(null)
  const [meses, setMeses] = React.useState("3")
  const cantidad = Number(meses)
  const valido = conexion?.estado === "activa" && Number.isInteger(cantidad) && cantidad >= 1 && cantidad <= 24
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo="Generar cargos anticipados"
      descripcion="Crea mensualidades futuras para una conexión activa, saltando los meses que ya tienen cargo."
      etiquetaGuardar="Generar cargos"
      valido={Boolean(valido)}
      onSubmit={async () => {
        const resultado = await ejecutar({
          real: (base) => api<{ creados: number }>(`${base}/conexiones/${conexion!.conexionId}/cargos-anticipados`, { method: "POST", body: jsonBody({ meses: cantidad }) }),
        })
        avisarExito(`Se generaron ${resultado.creados} mensualidades`)
      }}
    >
      <BuscadorConexion elegida={conexion} onElegir={setConexion} />
      {conexion && conexion.estado !== "activa" && <p role="alert" className="text-sm text-destructive">Solo una conexión activa puede generar mensualidades.</p>}
      <Field>
        <FieldLabel htmlFor="meses-anticipados">Mensualidades a crear</FieldLabel>
        <Input id="meses-anticipados" inputMode="numeric" maxLength={2} value={meses} onChange={(e) => setMeses(soloDigitos(e.target.value))} />
        {!(Number.isInteger(cantidad) && cantidad >= 1 && cantidad <= 24) && <FieldDescription role="alert" className="text-destructive">{meses === "" ? "Este dato es obligatorio." : "Escribe una cantidad de 1 a 24 mensualidades."}</FieldDescription>}
        <FieldDescription>De 1 a 24. Se crean desde el mes actual a la tarifa vigente.</FieldDescription>
      </Field>
    </FormDrawer>
  )
}
