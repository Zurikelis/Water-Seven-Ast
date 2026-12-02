import { soloDinero } from "@/lib/validaciones"
import { useConfirmarDescarte } from "@/components/descartar-cambios"
import { CampoFecha } from "@/components/campo-fecha"
import * as React from "react"
import {
  ArrowLeftRightIcon, BanknoteIcon, CircleCheckIcon, CircleDashedIcon, CircleIcon, FileTextIcon, LandmarkIcon, ReceiptTextIcon,
} from "lucide-react"

import { Link } from "react-router"
import { useAuth } from "@/components/auth-provider"
import { CampoEstado } from "@/components/catalogo-drawers"
import { AccionesRecibo } from "@/components/cobros/acciones-recibo"
import { ReciboDocumento } from "@/components/cobros/recibo-drawer"
import { EstadoModulo } from "@/components/modulo-estado"
import { avisarExito } from "@/lib/avisar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useIntentoCobro } from "@/hooks/use-intento-cobro"
import { useJuntaRecibo } from "@/hooks/use-junta-recibo"
import { useSelloRecibo } from "@/hooks/use-sello-recibo"
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { useModuloJunta } from "@/hooks/use-modulo"
import { useNombreDeTarifa } from "@/hooks/use-nombre-tarifa"
import { cargosRespuestaSchema, type Cargo, type ConexionCobro, type MetodoPago, type PagoDetalle } from "@/lib/modulos/contratos"
import { ETIQUETA_ESTADO_CONEXION, ETIQUETA_METODO, ETIQUETA_TIPO_CARGO, VARIANTE_ESTADO_CONEXION } from "@/lib/modulos/etiquetas"
import { aCentavos, aDinero, centavosATexto, fechaCorta, lempiras, periodoCorto, sumarDinero } from "@/lib/modulos/formato"
import { enmascararDni } from "@/lib/abonados"
import { hoyLocal } from "@/lib/operaciones-api"
import { armarRecibo } from "@/lib/recibo"

const METODOS = Object.keys(ETIQUETA_METODO) as MetodoPago[]
const ICONO_METODO: Record<MetodoPago, React.ComponentType<{ className?: string }>> = {
  efectivo: BanknoteIcon, deposito: LandmarkIcon, transferencia: ArrowLeftRightIcon, cheque: FileTextIcon,
}
/** Misma regla de la función de cobro: del cargo más viejo al más nuevo. */
const porAntiguedad = (a: Cargo, b: Cargo) => a.fechaVencimiento.localeCompare(b.fechaVencimiento) || a.cargoId - b.cargoId
const descripcionCargo = (c: Cargo) => (c.periodo ? `${ETIQUETA_TIPO_CARGO[c.tipo]} ${periodoCorto(c.periodo)}` : (c.descripcion ?? ETIQUETA_TIPO_CARGO[c.tipo]))

/** Sección del drawer: separada de la anterior por una línea, sin tarjeta. */
function Seccion({ titulo, nota, children }: { titulo?: string; nota?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b py-5 first:pt-1 last:border-b-0">
      {titulo && (
        <div>
          <h3 className="text-sm font-medium">{titulo}</h3>
          {nota && <p className="text-xs text-muted-foreground">{nota}</p>}
        </div>
      )}
      {children}
    </section>
  )
}

/**
 * Cobro en ventanilla, abierto al elegir la conexión. Consulta los cargos pendientes y propone el saldo total como
 * monto (editable). Paso 1: monto, método y cómo se aplicará el pago (en vivo). Paso 2: el recibo emitido, en el mismo panel.
 */
export function CobroDrawer({ conexion, open, onOpenChange, onOtraConexion }: {
  conexion: ConexionCobro
  open: boolean
  onOpenChange: (open: boolean) => void
  onOtraConexion: () => void
}) {
  const [hoy] = React.useState(hoyLocal)
  const nombreTarifa = useNombreDeTarifa()
  const auth = useAuth()
  const intento = useIntentoCobro()
  const pendientes = useModuloJunta({
    permiso: "cobros.ver", sub: "/cargos",
    consulta: { conexionId: conexion.conexionId, estado: "pendiente,parcial", limit: 100 },
    schema: cargosRespuestaSchema,
  })
  const cargos = React.useMemo(() => [...(pendientes.data?.items ?? [])].sort(porAntiguedad), [pendientes.data])
  const cargosListos = pendientes.origen === "api" && !pendientes.actualizando
  const [montoEscrito, setMontoEscrito] = React.useState<string | null>(null)
  const [metodo, setMetodo] = React.useState<MetodoPago>("efectivo")
  const [recibido, setRecibido] = React.useState("")
  const [referencia, setReferencia] = React.useState("")
  const [fecha, setFecha] = React.useState(hoy)
  const [descripcion, setDescripcion] = React.useState("")
  const [anticipar, setAnticipar] = React.useState(false)
  const [ocupado, setOcupado] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [pago, setPago] = React.useState<PagoDetalle | null>(null)
  const enviando = React.useRef(false)
  const junta = useJuntaRecibo()
  const { sello } = useSelloRecibo()
  const version = useVersionSistema(Boolean(pago))
  const modelo = React.useMemo(() => (pago ? armarRecibo(pago, junta, sello, version) : null), [pago, junta, sello, version])

  const saldoTotal = sumarDinero(cargos.map((c) => c.saldo))
  // El saldo total es el monto por defecto (se deriva, no se copia a un estado); deja de proponerse apenas la persona escribe.
  const monto = montoEscrito ?? (cargosListos && saldoTotal > 0n ? centavosATexto(saldoTotal) : "")
  const montoTexto = aDinero(monto)
  const montoCentavos = montoTexto ? aCentavos(montoTexto) : 0n
  const aplicacion = React.useMemo(() => {
    const lineas = new Map<number, { aplica: bigint; completo: boolean }>()
    let resto = montoCentavos
    for (const cargo of cargos) {
      if (resto <= 0) break
      const saldo = aCentavos(cargo.saldo)
      const aplica = resto < saldo ? resto : saldo
      lineas.set(cargo.cargoId, { aplica, completo: aplica === saldo })
      resto -= aplica
    }
    return { lineas, excedente: resto }
  }, [cargos, montoCentavos])
  const aplicado = montoCentavos - aplicacion.excedente
  const quedan = saldoTotal - aplicado
  const efectivoRecibido = aDinero(recibido)
  const cambio = metodo === "efectivo" && efectivoRecibido && montoCentavos > 0 && aCentavos(efectivoRecibido) >= montoCentavos
    ? aCentavos(efectivoRecibido) - montoCentavos : null
  const necesitaReferencia = metodo !== "efectivo" && !referencia.trim()
  const valido = cargosListos && montoCentavos > 0 && !necesitaReferencia && fecha !== "" && fecha <= hoy && (aplicacion.excedente === 0n || anticipar)
  const bloqueado = ocupado || intento.incierto

  async function registrar(evento: React.FormEvent) {
    evento.preventDefault()
    if ((!valido && !intento.incierto) || enviando.current) return
    enviando.current = true
    setOcupado(true)
    setError(null)
    try {
      const registrado = await intento.registrar({
        conexionId: conexion.conexionId, monto: montoTexto, metodo, fecha, anticipar,
        referenciaComprobante: referencia.trim() || undefined, descripcion: descripcion.trim() || undefined,
      })
      avisarExito(`Pago registrado: recibo ${registrado.numeroRecibo}`)
      setPago(registrado)
    } catch (razon) {
      setError((razon as Error).message)
    } finally {
      enviando.current = false
      setOcupado(false)
    }
  }

  // No se cierra con un cobro en curso ni con un resultado incierto: se perdería la clave que evita duplicar el pago.
  // Con cambios sin guardar pregunta antes de descartar; con el recibo ya emitido (pago) se cierra directo.
  const descarte = useConfirmarDescarte(onOpenChange)
  const alCambiar = (valor: boolean) => { if (!valor && (enviando.current || (intento.incierto && !pago))) return; if (pago) onOpenChange(valor); else descarte.onOpenChange(valor) }

  return (
    <Drawer open={open} onOpenChange={alCambiar} direction="right">
      {descarte.dialogo}
      <DrawerContent {...descarte.propsContenido} className="data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:sm:max-w-xl">
        {pago ? (
          <>
            <DrawerHeader className="border-b">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success/15 text-success"><CircleCheckIcon className="size-6" aria-hidden="true" /></span>
                <div>
                  <DrawerTitle>Pago registrado</DrawerTitle>
                  <DrawerDescription className="break-words">Recibo {pago.numeroRecibo} · {conexion.abonadoNombre}</DrawerDescription>
                </div>
              </div>
            </DrawerHeader>
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-5">
              {modelo && <AccionesRecibo modelo={modelo} />}
              {modelo && <ReciboDocumento modelo={modelo} />}
              {pago.estadoVerificacion === "pendiente" && (
                <p className="text-sm text-muted-foreground">El comprobante queda pendiente de verificar. Se aprobará desde «Pagos por verificar».</p>
              )}
            </div>
            <DrawerFooter className="flex-row flex-wrap justify-between border-t">
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={onOtraConexion}>Cobrar a otra conexión</Button>
                {auth.can("abonados.ver") && <Button asChild variant="outline"><Link to={`/abonados/conexiones/${encodeURIComponent(conexion.codigo)}?junta=${auth.juntaId}`}>Volver a la ficha de la conexión {conexion.codigo}</Link></Button>}
              </div>
              <Button type="button" onClick={() => onOpenChange(false)}>Cerrar</Button>
            </DrawerFooter>
          </>
        ) : (
          <>
            <DrawerHeader className="gap-1 border-b">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="font-mono">Conexión {conexion.codigo}</span>
                <Badge variant={VARIANTE_ESTADO_CONEXION[conexion.estado]}>{ETIQUETA_ESTADO_CONEXION[conexion.estado]}</Badge>
              </div>
              <DrawerTitle className="text-xl break-words">Cobro a {conexion.abonadoNombre}</DrawerTitle>
              <DrawerDescription className="break-words">
                {conexion.direccion} · Tarifa {nombreTarifa(conexion.tarifa) ?? "—"}{conexion.montoMensual && ` (${lempiras(conexion.montoMensual)} al mes)`} · DNI {enmascararDni(conexion.dni)}
              </DrawerDescription>
            </DrawerHeader>

            <form id="cobro-form" onSubmit={registrar} aria-busy={ocupado} className="flex-1 overflow-y-auto px-4">
              <fieldset disabled={bloqueado} className="contents">
                <Seccion>
                  <Field>
                    <FieldLabel htmlFor="monto-pago">Monto</FieldLabel>
                    <div className="relative">
                      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-2xl font-semibold text-muted-foreground">L</span>
                      <Input
                        id="monto-pago" inputMode="decimal" maxLength={16} placeholder="0.00" autoComplete="off" value={monto} onChange={(e) => setMontoEscrito(soloDinero(e.target.value))}
                        aria-invalid={monto !== "" && !montoTexto} className="h-14 pl-9 text-3xl font-semibold tabular-nums md:text-3xl"
                      />
                    </div>
                    <FieldDescription>
                      Saldo pendiente <strong className="font-semibold text-foreground tabular-nums">{lempiras(centavosATexto(saldoTotal))}</strong> · {cargos.length} {cargos.length === 1 ? "cargo" : "cargos"}
                    </FieldDescription>
                    {monto !== "" && !montoTexto && <FieldDescription role="alert" className="text-destructive">Escribe un importe válido, con hasta dos decimales; la coma solo separa miles.</FieldDescription>}
                    {montoTexto && montoCentavos === 0n && <FieldDescription role="alert" className="text-destructive">El monto debe ser mayor que cero.</FieldDescription>}
                  </Field>
                </Seccion>

                <Seccion titulo="Método de pago">
                  <ToggleGroup
                    type="single" variant="outline" aria-label="Método de pago" value={metodo}
                    onValueChange={(v) => { if (v) setMetodo(v as MetodoPago) }} className="grid w-full grid-cols-2 sm:grid-cols-4"
                  >
                    {METODOS.map((m) => {
                      const Icono = ICONO_METODO[m]
                      return <ToggleGroupItem key={m} value={m} className="h-12 w-full flex-col gap-0.5 text-xs"><Icono className="size-4" />{ETIQUETA_METODO[m]}</ToggleGroupItem>
                    })}
                  </ToggleGroup>
                  {metodo === "efectivo" ? (
                    <Field>
                      <FieldLabel htmlFor="efectivo-recibido">Efectivo recibido (opcional)</FieldLabel>
                      <Input id="efectivo-recibido" inputMode="decimal" maxLength={16} placeholder="0.00" autoComplete="off" value={recibido} onChange={(e) => setRecibido(soloDinero(e.target.value))} />
                      {efectivoRecibido && montoCentavos > 0n && aCentavos(efectivoRecibido) < montoCentavos && <FieldDescription role="status" className="text-warning">El efectivo recibido es menor que el monto a cobrar.</FieldDescription>}
                      {cambio !== null && (
                        <p className="flex items-baseline justify-between border-t pt-2 text-sm">
                          <span className="text-muted-foreground">Cambio a entregar</span>
                          <strong className="text-lg font-semibold text-success tabular-nums">{lempiras(centavosATexto(cambio))}</strong>
                        </p>
                      )}
                    </Field>
                  ) : (
                    <Field>
                      <FieldLabel htmlFor="referencia-pago">Referencia del comprobante</FieldLabel>
                      <Input id="referencia-pago" maxLength={60} autoComplete="off" value={referencia} onChange={(e) => setReferencia(e.target.value)} aria-required="true" aria-invalid={necesitaReferencia} />
                      {necesitaReferencia && <FieldDescription role="alert" className="text-destructive">{referencia === "" ? "Este método exige la referencia del comprobante." : "Escribe la referencia: no puede quedar solo con espacios."}</FieldDescription>}
                      <FieldDescription>Número de depósito, transferencia o cheque. El pago queda pendiente de verificar.</FieldDescription>
                    </Field>
                  )}
                </Seccion>

                <Seccion titulo="Se aplicará a" nota="Del cargo más antiguo al más nuevo.">
                  <EstadoModulo origen={pendientes.origen} error={pendientes.error} nombre="los cargos pendientes" onReintentar={pendientes.reload}>
                    {cargos.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Esta conexión no tiene cargos pendientes. Un pago solo se puede registrar como anticipo de mensualidades.</p>
                    ) : (
                      <ul className="divide-y rounded-none border-y" aria-label="Aplicación del pago">
                        {cargos.map((c) => {
                          const linea = aplicacion.lineas.get(c.cargoId)
                          const Icono = !linea ? CircleIcon : linea.completo ? CircleCheckIcon : CircleDashedIcon
                          const vencido = c.fechaVencimiento < hoy
                          return (
                            <li key={c.cargoId} className="flex items-center gap-3 py-2.5 text-sm">
                              <Icono className={`size-4 shrink-0 ${!linea ? "text-muted-foreground/40" : linea.completo ? "text-success" : "text-warning"}`} aria-hidden="true" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{descripcionCargo(c)}</span>
                                <span className={`block text-xs ${vencido ? "text-destructive" : "text-muted-foreground"}`}>
                                  Vence {fechaCorta(c.fechaVencimiento)}{vencido && <span className="sr-only"> (vencido)</span>}
                                </span>
                              </span>
                              <span className="text-right tabular-nums">
                                <span className="block">{lempiras(c.saldo)}</span>
                                {linea && <span className={`block text-xs ${linea.completo ? "text-success" : "text-warning"}`}>{linea.completo ? "Cubre " : "Abona "}{lempiras(centavosATexto(linea.aplica))}</span>}
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </EstadoModulo>
                  {montoCentavos > 0 && cargos.length > 0 && (
                    <p className="flex items-baseline justify-between text-sm">
                      <span className="text-muted-foreground">Quedarían pendientes</span>
                      <strong className="font-semibold tabular-nums">{lempiras(centavosATexto(quedan < 0n ? 0n : quedan))}</strong>
                    </p>
                  )}
                  {aplicacion.excedente > 0 && (
                    <FieldDescription>
                      Sobran {lempiras(centavosATexto(aplicacion.excedente))} frente a la deuda: marca «Pagar mensualidades anticipadas» o reduce el monto.
                    </FieldDescription>
                  )}
                  <CampoEstado id="pagar-anticipado" etiqueta="Pagar mensualidades anticipadas" checked={anticipar} onChange={setAnticipar} />
                </Seccion>

                <Seccion>
                  <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
                    <Field>
                      <FieldLabel htmlFor="fecha-pago">Fecha del pago</FieldLabel>
                      <CampoFecha id="fecha-pago" required max={hoy} value={fecha} onChange={setFecha} />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="descripcion-pago">Nota interna (opcional)</FieldLabel>
                      <Textarea id="descripcion-pago" rows={2} maxLength={200} className="min-w-0 break-all" value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
                    </Field>
                  </div>
                  {error && <p role="alert" className="text-destructive">{error}</p>}
                  {intento.incierto && (
                    <p role="status" className="text-sm text-muted-foreground">El resultado del cobro está pendiente de confirmar. Reintenta con los mismos datos para recuperar el recibo.</p>
                  )}
                </Seccion>
              </fieldset>
            </form>

            <DrawerFooter className="gap-3 border-t">
              <p className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">Total a recibir</span>
                <span className="text-2xl font-semibold tabular-nums">{lempiras(montoTexto ?? "0.00")}</span>
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                <Button type="button" variant="outline" disabled={bloqueado} onClick={() => alCambiar(false)}>Cancelar</Button>
                <Button type="submit" form="cobro-form" disabled={(!valido && !intento.incierto) || ocupado}>
                  {ocupado ? "Registrando…" : <><ReceiptTextIcon /> Registrar pago y emitir recibo ({lempiras(montoTexto ?? "0.00")})</>}
                </Button>
              </div>
            </DrawerFooter>
          </>
        )}
      </DrawerContent>
    </Drawer>
  )
}

