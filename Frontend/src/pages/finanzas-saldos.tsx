import * as React from "react"
import { CheckCircle2Icon, CircleAlertIcon, LandmarkIcon, PlusIcon, ScaleIcon, WalletIcon } from "lucide-react"

import { useNavigate } from "react-router"
import { useAuth } from "@/components/auth-provider"
import { AccionesFila } from "@/components/acciones-fila"
import { filaClicable } from "@/lib/fila-clicable"
import { Indicador } from "@/components/cobros/bloques"
import { SaldoDrawer } from "@/components/finanzas/saldo-categoria-drawers"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { BandaFiltros } from "@/components/tabla/banda-filtros"
import { ComboboxFiltro } from "@/components/tabla/combobox-filtro"
import { TextoConPopover } from "@/components/texto-con-popover"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useCuentas } from "@/hooks/use-finanzas"
import { useModuloJunta } from "@/hooks/use-modulo"
import { detalleDeCuenta, nombreDeCuenta } from "@/lib/finanzas-cuentas"
import { conciliacionRespuestaSchema } from "@/lib/modulos/contratos"
import { aCentavos, centavosATexto, fechaCorta, finesDeMesCerrados, lempiras, mesAnio, sumarDinero } from "@/lib/modulos/formato"
import { hoyLocal } from "@/lib/operaciones-api"
import { TituloModulo } from "@/components/ayuda-tutorial"

const MESES_DE_CORTES = 60

export default function FinanzasSaldosPage() {
  const auth = useAuth()
  const [hoy] = React.useState(hoyLocal)
  // Cortes disponibles: los últimos 5 años de fines de mes cerrados. El combo tiene buscador, así que la lista puede ser larga.
  const cortes = React.useMemo(() => finesDeMesCerrados(hoy, MESES_DE_CORTES), [hoy])
  const [corte, setCorte] = React.useState(cortes[0] ?? hoy)
  const [drawer, setDrawer] = React.useState<{ clave: number; abierto: boolean; cuentaId?: number }>({ clave: 0, abierto: false })
  const conciliacion = useModuloJunta({
    permiso: "finanzas.ver", sub: "/saldos-bancarios/conciliacion", consulta: { fechaCorte: corte },
    schema: conciliacionRespuestaSchema,
  })
  const filas = conciliacion.data ?? []
  // La fila del corte solo trae el nombre corto: el tipo y los últimos 4 dígitos salen de la lista de cuentas, para distinguir dos cuentas con el mismo nombre.
  const cuentas = useCuentas()
  const cuentaDe = (cuentaId: number) => cuentas.data?.find((c) => c.cuentaId === cuentaId)
  const registradas = filas.filter((f) => f.saldoRegistrado !== null)
  const diferenciaTotal = sumarDinero(filas.flatMap((f) => (f.diferencia ? [f.diferencia] : [])))
  const puedeEditar = auth.can("finanzas.editar")
  const navigate = useNavigate()
  const sinRegistrar = (f: { saldoRegistrado: string | null }) => puedeEditar && f.saldoRegistrado === null
  const abrir = (cuentaId?: number) => setDrawer((d) => ({ clave: d.clave + 1, abierto: true, cuentaId }))
  // Una cuenta con saldo ya registrado abre su detalle (solo lectura); una sin registrar abre el formulario para registrarlo.
  const [verCuentaId, setVerCuentaId] = React.useState<number | null>(null)
  const verFila = filas.find((f) => f.cuentaId === verCuentaId) ?? null
  const clicable = (f: { saldoRegistrado: string | null }) => f.saldoRegistrado !== null || sinRegistrar(f)
  const alAbrirFila = (f: { cuentaId: number; saldoRegistrado: string | null }) => (f.saldoRegistrado !== null ? setVerCuentaId(f.cuentaId) : abrir(f.cuentaId))

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div className="space-y-1">
          <TituloModulo modulo="cierre-de-cuentas">Cierre de cuentas</TituloModulo>
          <p className="text-sm text-muted-foreground">
            Compara el saldo real de cada cuenta (extracto del banco o arqueo de caja) con el que calcula el libro de movimientos a una fecha de corte.
          </p>
        </div>
        {puedeEditar && <Button onClick={() => abrir()}><PlusIcon /> Registrar saldo</Button>}
      </div>

      {/* Banda de filtrado con rayado, igual que en Administración. La fecha queda visible aunque la consulta falle. */}
      <BandaFiltros etiqueta="Fecha de la conciliación">
        <label htmlFor="fecha-corte" className="text-xs text-muted-foreground">Fecha de corte</label>
        <ComboboxFiltro id="fecha-corte" etiqueta="Fecha de corte" className="w-52" placeholderBusqueda="Buscar mes o año…" textoVacio="Ningún mes coincide." valor={corte} onChange={setCorte}
          grupos={[{ opciones: cortes.map((c) => ({ valor: c, etiqueta: mesAnio(c) })) }]} />
      </BandaFiltros>

      <EstadoModulo origen={conciliacion.origen} error={conciliacion.error} nombre="la conciliación de saldos" onReintentar={conciliacion.reload}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Indicador titulo="Saldo en libros" valor={lempiras(centavosATexto(sumarDinero(filas.map((f) => f.saldoCalculado))))} detalle={`Calculado al ${fechaCorta(corte)}`} icono={WalletIcon} />
          <Indicador titulo="Saldo real registrado" valor={lempiras(centavosATexto(sumarDinero(registradas.flatMap((f) => (f.saldoRegistrado ? [f.saldoRegistrado] : [])))))} detalle="Suma de los saldos registrados" icono={ScaleIcon} />
          <Indicador titulo="Diferencia acumulada" valor={lempiras(centavosATexto(diferenciaTotal))} alerta={diferenciaTotal !== 0n} detalle="Registrado menos calculado" icono={CircleAlertIcon} />
          <Indicador titulo="Cuentas verificadas" valor={`${registradas.length} de ${filas.length}`} detalle="Con saldo registrado en esta fecha" icono={CheckCircle2Icon} />
        </div>

        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
            Cuentas al {fechaCorta(corte)} <span className="rounded-md bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{filas.length}</span>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cuenta</TableHead><TableHead className="hidden @4xl/main:table-cell">Fecha de corte</TableHead><TableHead className="hidden text-right @2xl/main:table-cell">Saldo registrado</TableHead>
                <TableHead className="hidden text-right @2xl/main:table-cell">Saldo en libros</TableHead><TableHead>Diferencia</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {/* El vacío va dentro de la tabla: la pantalla siempre muestra la tabla, también sin cuentas. */}
              {filas.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={6} className="p-0 whitespace-normal">
                    <EstadoVacio icono={LandmarkIcon} titulo="No hay cuentas activas para conciliar." descripcion="Las cajas y cuentas bancarias activas de Finanzas › Cuentas aparecerán aquí." />
                  </TableCell>
                </TableRow>
              )}
              {filas.map((f) => (
                <TableRow key={f.cuentaId} {...(clicable(f) ? filaClicable(() => alAbrirFila(f)) : {})}>
                  <TableCell className="w-full max-w-0 font-medium">
                    <TextoConPopover texto={cuentaDe(f.cuentaId) ? nombreDeCuenta(cuentaDe(f.cuentaId)!) : (f.alias ?? `Cuenta ${f.cuentaId}`)} />
                    {cuentaDe(f.cuentaId) && <span className="block text-xs font-normal text-muted-foreground">{detalleDeCuenta(cuentaDe(f.cuentaId)!)}</span>}
                    <span className="block text-xs font-normal text-muted-foreground tabular-nums @2xl/main:hidden">Libros {lempiras(f.saldoCalculado)} · Registrado {f.saldoRegistrado ? lempiras(f.saldoRegistrado) : "—"}</span>
                  </TableCell>
                  <TableCell className="hidden tabular-nums @4xl/main:table-cell">{fechaCorta(corte)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums @2xl/main:table-cell">{f.saldoRegistrado ? lempiras(f.saldoRegistrado) : "—"}</TableCell>
                  <TableCell className="hidden text-right tabular-nums @2xl/main:table-cell">{lempiras(f.saldoCalculado)}</TableCell>
                  <TableCell>
                    {f.diferencia === null ? <Badge variant="secondary">Sin registrar</Badge>
                      : aCentavos(f.diferencia) === 0n ? <Badge variant="default"><CheckCircle2Icon /> Conciliado</Badge>
                      : <Badge variant="destructive">{aCentavos(f.diferencia) > 0 ? "+" : ""}{lempiras(f.diferencia)}</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <AccionesFila nombre={`la cuenta ${f.alias ?? f.cuentaId}`} acciones={[
                      { etiqueta: "Ver movimientos", icono: WalletIcon, onSelect: () => navigate(`/finanzas/cuentas/${f.cuentaId}`) },
                    ]} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {filas.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/40 px-4 py-3 text-sm font-medium">
              <span>Totales del corte · {registradas.length} de {filas.length} cuentas auditadas</span>
              <span className="tabular-nums">Diferencia: {lempiras(centavosATexto(diferenciaTotal))}</span>
            </div>
          )}
        </div>
      </EstadoModulo>

      <Dialog open={verFila !== null} onOpenChange={(abierto) => { if (!abierto) setVerCuentaId(null) }}>
        <DialogContent className="sm:max-w-md">
          {verFila && (() => {
            const cuenta = cuentaDe(verFila.cuentaId)
            const dif = verFila.diferencia
            return (
              <>
                <DialogHeader>
                  <DialogTitle>{cuenta ? nombreDeCuenta(cuenta) : (verFila.alias ?? `Cuenta ${verFila.cuentaId}`)}</DialogTitle>
                  <DialogDescription>{cuenta ? `${detalleDeCuenta(cuenta)} · ` : ""}Saldo de corte al {fechaCorta(corte)}. El cierre es permanente: no se edita desde la aplicación.</DialogDescription>
                </DialogHeader>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Saldo registrado</dt><dd className="text-right font-medium tabular-nums">{verFila.saldoRegistrado ? lempiras(verFila.saldoRegistrado) : "—"}</dd>
                  <dt className="text-muted-foreground">Saldo en libros</dt><dd className="text-right font-medium tabular-nums">{lempiras(verFila.saldoCalculado)}</dd>
                  <dt className="text-muted-foreground">Diferencia</dt>
                  <dd className="text-right">
                    {dif === null ? "—" : aCentavos(dif) === 0n ? <Badge variant="default"><CheckCircle2Icon /> Conciliado</Badge> : <Badge variant="destructive">{aCentavos(dif) > 0 ? "+" : ""}{lempiras(dif)}</Badge>}
                  </dd>
                </dl>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setVerCuentaId(null)}>Cerrar</Button>
                  <Button type="button" onClick={() => navigate(`/finanzas/cuentas/${verFila.cuentaId}`)}><WalletIcon /> Ver movimientos</Button>
                </DialogFooter>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>

      <SaldoDrawer key={drawer.clave} open={drawer.abierto} onOpenChange={(o) => setDrawer((d) => ({ ...d, abierto: o }))}  cuentaInicial={drawer.cuentaId} fechaInicial={corte} />
    </div>
  )
}
