import { useConfirmarDescarte } from "@/components/descartar-cambios"
import * as React from "react"
import { BanIcon, CheckIcon, XIcon } from "lucide-react"
import { avisarExito } from "@/lib/avisar"

import { useAuth } from "@/components/auth-provider"
import { AccionesRecibo } from "@/components/cobros/acciones-recibo"
import { LogoWater7 } from "@/components/logo-water7"
import { EstadoModulo } from "@/components/modulo-estado"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useJuntaRecibo } from "@/hooks/use-junta-recibo"
import { useSelloRecibo } from "@/hooks/use-sello-recibo"
import { useVersionSistema } from "@/hooks/use-version-sistema"
import { useAccionJunta, useModuloJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import { pagoDetalleSchema } from "@/lib/modulos/contratos"
import { armarRecibo, ENLACE_PLATAFORMA, type ModeloRecibo } from "@/lib/recibo"

const esquemaPago = pagoDetalleSchema.nullable()

type Modo = "ver" | "anular" | "rechazar"

/**
 * Documento del recibo con diseño contable: encabezado de la junta (nombre, personería, dirección, contacto y logo),
 * número y serie, datos del cobro, rubros aplicados, total con su valor en letras, firmas y pie «Emitido por Water Seven».
 * Muestra el mismo modelo que se exporta como PNG.
 */
export function ReciboDocumento({ modelo }: { modelo: ModeloRecibo }) {
  const logoJunta = modelo.junta.logoBase64 ? `data:image/png;base64,${modelo.junta.logoBase64}` : null
  return (
    // Un recibo es un documento impreso: siempre se ve blanco, con tinta oscura, sea cual sea el tema. Se fijan aquí los valores del tema claro
    // para que todo lo de adentro (texto, líneas, tabla) los herede y no se oscurezca en modo oscuro.
    <article aria-label="Recibo" className="@container/recibo relative shrink-0 overflow-hidden rounded-lg border bg-background text-sm break-words text-foreground [color-scheme:light] [--background:oklch(1_0_0)] [--border:oklch(0.922_0_0)] [--destructive:oklch(0.577_0.245_27.325)] [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.556_0_0)] [--muted:oklch(0.97_0_0)]">
      <div className="h-2 bg-primary" aria-hidden="true" />
      <div className="flex flex-col gap-5 p-5">
        <header className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            {logoJunta && <img src={logoJunta} alt="" className="size-14 shrink-0 rounded object-contain" />}
            <div className="min-w-0 space-y-0.5">
              <h3 className="text-lg leading-tight font-bold">{modelo.junta.nombre}</h3>
              {modelo.junta.detalles.map((linea) => <p key={linea} className="text-xs text-muted-foreground">{linea}</p>)}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[10px] font-semibold tracking-widest text-muted-foreground">RECIBO DE COBRO</p>
            <p className="font-mono text-lg leading-tight font-bold">{modelo.numero}</p>
            <p className="text-xs text-muted-foreground">Serie {modelo.serie}</p>
          </div>
        </header>
        <div className="border-t-4 border-double border-foreground" aria-hidden="true" />

        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          <div><dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Recibimos de</dt><dd className="font-semibold">{modelo.abonado}</dd></div>
          <div><dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Conexión</dt><dd className="font-mono font-semibold">{modelo.conexion}</dd></div>
          <div><dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Fecha de pago</dt><dd className="font-semibold">{modelo.fechaPago}</dd></div>
          <div>
            <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Método de pago</dt>
            <dd className="font-semibold">{modelo.metodo}{modelo.referencia && ` · ${modelo.referencia}`}</dd>
          </div>
          {modelo.cuenta && (
            <div className="col-span-2">
              <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Cuenta</dt>
              <dd className="font-semibold">{modelo.cuenta}</dd>
            </div>
          )}
        </dl>

        <Table className="border-y border-foreground">
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              <TableHead className="w-10 text-[11px] tracking-wider">N.º</TableHead>
              <TableHead className="text-[11px] tracking-wider">CONCEPTO</TableHead>
              <TableHead className="text-[11px] tracking-wider">PERÍODO</TableHead>
              <TableHead className="text-right text-[11px] tracking-wider">MONTO</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {modelo.filas.map((fila) => (
              <TableRow key={fila.n}>
                <TableCell className="font-mono text-xs text-muted-foreground">{fila.n}</TableCell>
                <TableCell className="font-medium">{fila.concepto}</TableCell>
                <TableCell>{fila.periodo}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{fila.monto}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {/* El valor en letras y el estado. Con sello, este se monta a la izquierda sobre esas dos líneas, semitransparente y fuera del flujo:
            no suma altura y nunca cubre el recuadro del total, que queda a la derecha. */}
        <div className={modelo.sello ? "relative flex flex-col gap-5" : "contents"}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-48 flex-1">
              <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Son</p>
              <p className="italic">{modelo.enLetras}</p>
            </div>
            <div className="relative min-w-44 border-[1.5px] border-foreground px-4 py-2 text-right">
              <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">Total cobrado</p>
              <p className="font-mono text-2xl leading-tight font-bold tabular-nums">{modelo.total}</p>
            </div>
          </div>

          <div className="space-y-1 text-xs">
            <p className={modelo.anulado ? "font-medium text-destructive" : "text-muted-foreground"}>
              Estado: {modelo.anulado ? "Anulado" : "Registrado"} · Verificación: {modelo.verificacion}
            </p>
            {modelo.anulado && <p className="text-destructive">Anulado el {modelo.anulado.fecha}. Motivo: {modelo.anulado.motivo}</p>}
            {modelo.nota && <p className="text-muted-foreground">Nota: {modelo.nota}</p>}
          </div>

          {modelo.sello && (
            <div className="pointer-events-none absolute top-1/2 left-0 flex h-28 w-32 -translate-y-1/2 items-center justify-center @sm/recibo:h-44 @sm/recibo:w-44">
              <img src={modelo.sello} alt="Firma o sello de la junta" className="h-20 w-28 rotate-25 object-contain opacity-30 mix-blend-multiply @sm/recibo:h-28 @sm/recibo:w-40" />
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <div className="flex items-center gap-2.5">
            <LogoWater7 className="size-7 text-foreground" />
            <div>
              <p className="text-sm leading-tight font-bold">Emitido por Water Seven{modelo.version && ` · versión ${modelo.version}`}</p>
              <p className="text-[11px] text-muted-foreground">Sistema de gestión para juntas de agua · {ENLACE_PLATAFORMA}</p>
            </div>
          </div>
          <div className="text-left text-[11px] text-muted-foreground">
            <p>Documento generado el {modelo.generado}</p>
            <p>Comprobante de pago: conserve este recibo.</p>
          </div>
        </footer>
      </div>
      {modelo.anulado && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex -rotate-12 items-center justify-center text-7xl font-extrabold tracking-widest text-destructive/15">ANULADO</span>
      )}
    </article>
  )
}

/**
 * Recibo de un pago con sus rubros. Según el estado y los permisos de la cuenta permite
 * aprobar o rechazar la verificación (`cobros.verificar`) y anular el pago con motivo (`cobros.anular`).
 */
export function ReciboDrawer({ pagoId, open, onOpenChange }: {
  pagoId: number
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const auth = useAuth()
  const detalle = useModuloJunta({ permiso: "cobros.ver", sub: `/pagos/${pagoId}`, schema: esquemaPago })
  const ejecutar = useAccionJunta()
  const [modo, setModo] = React.useState<Modo>("ver")
  const [motivo, setMotivo] = React.useState("")
  const [ocupado, setOcupado] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const enviando = React.useRef(false)
  const pago = detalle.data
  const registrado = pago?.estado === "registrado"
  const puedeVerificar = registrado && pago.estadoVerificacion === "pendiente" && auth.can("cobros.verificar")
  const puedeAnular = registrado && auth.can("cobros.anular")
  const junta = useJuntaRecibo()
  const { sello } = useSelloRecibo()
  const version = useVersionSistema(Boolean(pago))
  const modelo = React.useMemo(
    () => (pago ? armarRecibo(pago, junta, sello, version) : null),
    [pago, junta, sello, version],
  )

  async function correr(trabajo: () => Promise<unknown>, mensaje: string) {
    if (enviando.current) return
    enviando.current = true
    setOcupado(true)
    setError(null)
    try {
      await trabajo()
      avisarExito(mensaje)
      setModo("ver")
      setMotivo("")
    } catch (razon) {
      setError((razon as Error).message)
    } finally {
      enviando.current = false
      setOcupado(false)
    }
  }
  const verificar = (aprobado: boolean) => correr(() => ejecutar({
    real: (base) => api(`${base}/pagos/${pagoId}/verificacion`, { method: "POST", body: jsonBody({ aprobado }) }),
  }), aprobado ? "Pago verificado" : "Pago rechazado")
  const anular = (evento: React.FormEvent) => {
    evento.preventDefault()
    if (!motivo.trim()) return
    void correr(() => ejecutar({
      real: (base) => api(`${base}/pagos/${pagoId}/anulacion`, { method: "POST", body: jsonBody({ motivo: motivo.trim() }) }),
    }), "Pago anulado")
  }

  // Cerrar con un motivo escrito y sin enviar pregunta antes de descartarlo.
  const descarte = useConfirmarDescarte(onOpenChange)
  return (
    <Drawer open={open} onOpenChange={(valor) => { if (!enviando.current) descarte.onOpenChange(valor) }} direction="right">
      {descarte.dialogo}
      <DrawerContent {...descarte.propsContenido} className="data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:sm:max-w-xl">
        <DrawerHeader>
          <DrawerTitle>{pago ? `Recibo ${pago.numeroRecibo}` : "Recibo de pago"}</DrawerTitle>
          <DrawerDescription>{pago ? `${pago.conexionCodigo} · ${pago.abonadoNombre}` : "Consulta del pago y sus rubros."}</DrawerDescription>
        </DrawerHeader>
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          <EstadoModulo origen={detalle.origen} error={detalle.error} nombre="el pago" onReintentar={detalle.reload}>
            {pago === null ? <p role="alert">No se encontró el pago en esta junta.</p> : (
              <div className="flex flex-col gap-4">
                {modelo && <AccionesRecibo modelo={modelo} />}
                {modelo && <ReciboDocumento modelo={modelo} />}
                {modo === "anular" && (
                  <form id="anular-pago" onSubmit={anular} className="flex flex-col gap-3" aria-busy={ocupado}>
                    <Field>
                      <FieldLabel htmlFor="motivo-anulacion-pago">Motivo de la anulación</FieldLabel>
                      <Textarea id="motivo-anulacion-pago" value={motivo} maxLength={200} required disabled={ocupado} onChange={(e) => setMotivo(e.target.value)} />
                      {motivo !== "" && !motivo.trim() && <FieldDescription role="alert" className="text-destructive">Escribe el motivo: no puede quedar solo con espacios.</FieldDescription>}
                      <FieldDescription>Los cargos que cubría vuelven a mostrar su saldo y los ingresos del pago se anulan.</FieldDescription>
                    </Field>
                  </form>
                )}
                {modo === "rechazar" && (
                  <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm">
                    ¿Rechazar este comprobante? El pago queda marcado como rechazado y no se puede volver a verificar.
                  </p>
                )}
                {error && <p role="alert" className="text-destructive">{error}</p>}
              </div>
            )}
          </EstadoModulo>
        </div>
        <DrawerFooter className="flex-row flex-wrap justify-between border-t">
          {modo !== "ver" ? (
            <>
              <Button type="button" variant="outline" disabled={ocupado} onClick={() => { setModo("ver"); setError(null) }}>Volver</Button>
              {modo === "anular"
                ? <Button type="submit" form="anular-pago" variant="destructive" disabled={ocupado || !motivo.trim()}><BanIcon /> {ocupado ? "Anulando…" : "Confirmar anulación"}</Button>
                : <Button type="button" variant="destructive" disabled={ocupado} onClick={() => void verificar(false)}><XIcon /> {ocupado ? "Rechazando…" : "Confirmar rechazo"}</Button>}
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cerrar</Button>
              <div className="flex flex-wrap gap-2">
                {puedeAnular && <Button type="button" variant="outline" onClick={() => setModo("anular")}><BanIcon /> Anular pago</Button>}
                {puedeVerificar && <Button type="button" variant="outline" onClick={() => setModo("rechazar")}><XIcon /> Rechazar</Button>}
                {puedeVerificar && <Button type="button" disabled={ocupado} onClick={() => void verificar(true)}><CheckIcon /> {ocupado ? "Verificando…" : "Aprobar pago"}</Button>}
              </div>
            </>
          )}
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  )
}
