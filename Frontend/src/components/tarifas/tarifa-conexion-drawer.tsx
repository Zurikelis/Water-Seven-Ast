import * as React from "react"
import { avisarExito } from "@/lib/avisar"

import { useAuth } from "@/components/auth-provider"
import { FormDrawer } from "@/components/catalogo-drawers"
import { EstadoModulo } from "@/components/modulo-estado"
import { Badge } from "@/components/ui/badge"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAccionJunta, useModuloJunta } from "@/hooks/use-modulo"
import { useOpcionesCatalogo } from "@/hooks/use-opciones-catalogo"
import { api, jsonBody } from "@/lib/api"
import { conexionTarifaDetalleSchema } from "@/lib/modulos/contratos"
import { fechaCorta, lempiras } from "@/lib/modulos/formato"

const esquema = conexionTarifaDetalleSchema.nullable()
const SIN_EXCEPCION = "ninguna"

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <div className="flex flex-col gap-0.5"><dt className="text-sm text-muted-foreground">{titulo}</dt><dd className="font-medium">{children}</dd></div>
}

/** Tarifa que aplica a una conexión y de dónde sale; con permiso, permite fijar o quitar una excepción de tarifa. */
export function TarifaConexionDrawer({ conexionId, open, onOpenChange }: { conexionId: number; open: boolean; onOpenChange: (open: boolean) => void }) {
  const auth = useAuth()
  const detalle = useModuloJunta({ permiso: "catalogos.ver", sub: `/conexiones-tarifa/${conexionId}`, schema: esquema })
  const opciones = useOpcionesCatalogo()
  const ejecutar = useAccionJunta()
  const [eleccion, setEleccion] = React.useState<string | null>(null)
  const d = detalle.data
  const puedeEditar = auth.can("catalogos.editar")
  const actual = d?.tieneExcepcion && d.tipoTarifaId !== null ? String(d.tipoTarifaId) : SIN_EXCEPCION
  const valor = eleccion ?? actual
  // Qué tarifa volverá a aplicarse al quitar la excepción: se dice antes de confirmar, no después.
  const sinExcepcion = d?.tarifaSinExcepcion
  const etiquetaSinExcepcion = sinExcepcion === undefined ? "Sin excepción (usa la tarifa del abonado)"
    : sinExcepcion === null ? "Sin excepción (ningún tipo activo corresponde al perfil del abonado)"
    : `Sin excepción: ${sinExcepcion.tipoTarifaNombre}${sinExcepcion.montoVigente ? `, ${lempiras(sinExcepcion.montoVigente)}` : ""}`
  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo={d ? `Tarifa de la conexión ${d.codigo}` : "Tarifa de la conexión"}
      descripcion={d ? d.abonado : "Tarifa aplicada y excepción de la conexión."}
      etiquetaGuardar="Guardar tarifa"
      valido={puedeEditar && d !== null && valor !== actual}
      onSubmit={async () => {
        const tipoTarifaId = valor === SIN_EXCEPCION ? null : Number(valor)
        await ejecutar({
          real: (base) => api(`${base}/conexiones/${conexionId}/excepcion-tarifa`, { method: "PATCH", body: jsonBody({ tipoTarifaId }) }),
        })
        avisarExito(tipoTarifaId === null ? "Excepción quitada" : "Excepción aplicada")
      }}
    >
      <EstadoModulo origen={detalle.origen} error={detalle.error} nombre="la tarifa de la conexión" onReintentar={detalle.reload}>
        {d === null ? <p role="alert">No se encontró la conexión en esta junta.</p> : (
          <>
            <dl className="grid grid-cols-2 gap-4">
              <Dato titulo="Tarifa que aplica">{d.tarifa ? <Badge variant="outline">{d.tipoTarifaNombre ?? d.tarifa}</Badge> : "Sin tarifa"}</Dato>
              <Dato titulo="Monto mensual vigente">{d.montoVigente ? lempiras(d.montoVigente) : "—"}</Dato>
              <Dato titulo="Origen">{d.origen === "excepcion" ? "Excepción de la conexión" : "Tarifa del abonado"}</Dato>
              <Dato titulo="Vigente desde">{d.vigenteDesde ? fechaCorta(d.vigenteDesde) : "—"}</Dato>
              <Dato titulo="Edad del abonado">{d.edad === null ? "Sin fecha de nacimiento" : `${d.edad} años${d.esTerceraEdad ? " · tercera edad" : ""}`}</Dato>
              <Dato titulo="Cisterna">{d.tieneCisterna ? "Sí" : "No"}</Dato>
            </dl>
            <p className="text-sm text-muted-foreground">La junta aplica la tarifa de tercera edad desde los {d.edadTerceraEdadJunta} años.</p>
            <Field>
              <FieldLabel htmlFor="excepcion-tarifa">Excepción de tarifa</FieldLabel>
              <Select value={valor} onValueChange={setEleccion} disabled={!puedeEditar}>
                <SelectTrigger id="excepcion-tarifa"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={SIN_EXCEPCION}>{etiquetaSinExcepcion}</SelectItem>
                  {opciones.tipos.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.nombre}</SelectItem>)}
                </SelectContent>
              </Select>
              <FieldDescription>{puedeEditar ? "La excepción cambia solo esta conexión. Queda registrada en la bitácora." : "Tu cuenta puede consultar la tarifa, pero no cambiarla."}</FieldDescription>
              {d.tieneExcepcion && valor === SIN_EXCEPCION && sinExcepcion !== undefined && (
                <FieldDescription role="status">
                  {sinExcepcion ? `Al quitar la excepción, esta conexión volverá a la tarifa ${sinExcepcion.tipoTarifaNombre}${sinExcepcion.montoVigente ? ` (${lempiras(sinExcepcion.montoVigente)} al mes)` : ""}.` : "Al quitar la excepción, la conexión quedará sin tarifa: ningún tipo activo corresponde al perfil del abonado."}
                </FieldDescription>
              )}
            </Field>
          </>
        )}
      </EstadoModulo>
    </FormDrawer>
  )
}
