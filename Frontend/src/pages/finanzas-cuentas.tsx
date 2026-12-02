import * as React from "react"
import { Link, useNavigate } from "react-router"
import { AccionesFila } from "@/components/acciones-fila"
import { tarjetaClicable } from "@/lib/fila-clicable"
import { BanknoteIcon, CircleCheckIcon, CircleOffIcon, LandmarkIcon, PencilIcon, PlusIcon, PowerIcon, ScaleIcon, WalletIcon } from "lucide-react"
import { avisarError, avisarExito } from "@/lib/avisar"

import { useAuth } from "@/components/auth-provider"
import { FranjaResumen } from "@/components/cobros/bloques"
import { CuentaDrawer } from "@/components/finanzas/cuenta-drawer"
import { EstadoModulo } from "@/components/modulo-estado"
import { EstadoVacio } from "@/components/estado-vacio"
import { TextoConPopover } from "@/components/texto-con-popover"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useCuentas } from "@/hooks/use-finanzas"
import { useAccionJunta } from "@/hooks/use-modulo"
import { api, jsonBody } from "@/lib/api"
import type { Cuenta } from "@/lib/modulos/contratos"
import { ETIQUETA_TIPO_CUENTA } from "@/lib/modulos/etiquetas"
import { centavosATexto, lempiras, sumarDinero } from "@/lib/modulos/formato"
import { TituloModulo } from "@/components/ayuda-tutorial"

const enmascarar = (numero: string | null) => (numero ? `•••• ${numero.slice(-4)}` : "—")

export default function FinanzasCuentasPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const cuentas = useCuentas()
  const ejecutar = useAccionJunta()
  const [drawer, setDrawer] = React.useState<{ cuenta: Cuenta | null; clave: number } | null>(null)
  const [abierto, setAbierto] = React.useState(false)
  const [ocupada, setOcupada] = React.useState<number | null>(null)
  const puedeEditar = auth.can("finanzas.editar")
  const lista = cuentas.data ?? []
  const activas = lista.filter((c) => c.estado === "activo")
  const total = (filas: Cuenta[]) => lempiras(centavosATexto(sumarDinero(filas.map((c) => c.saldoCalculado))))
  const abrir = (cuenta: Cuenta | null) => { setDrawer((d) => ({ cuenta, clave: (d?.clave ?? 0) + 1 })); setAbierto(true) }

  async function alternar(cuenta: Cuenta) {
    if (ocupada !== null) return
    setOcupada(cuenta.cuentaId)
    try {
      const activa = cuenta.estado !== "activo"
      await ejecutar({
        real: (base) => api(`${base}/cuentas-bancarias/${cuenta.cuentaId}/estado`, { method: "PATCH", body: jsonBody({ activa }) }),
      })
      avisarExito(activa ? "Cuenta activada" : "Cuenta desactivada")
    } catch (razon) {
      avisarError("No se pudo cambiar el estado de la cuenta", razon)
    } finally {
      setOcupada(null)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 lg:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
        <div className="space-y-1">
          <TituloModulo modulo="cuentas">Cuentas y fondos</TituloModulo>
          <p className="max-w-3xl text-sm text-muted-foreground">Cuentas de banco y cajas donde la junta recibe y custodia su dinero. El saldo se calcula desde el libro de movimientos.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild><Link to="/finanzas/saldos"><ScaleIcon /> Conciliar saldos</Link></Button>
          {puedeEditar && <Button onClick={() => abrir(null)}><PlusIcon /> Nueva cuenta</Button>}
        </div>
      </div>

      <EstadoModulo origen={cuentas.origen} error={cuentas.error} nombre="las cuentas" onReintentar={cuentas.reload}>
        <FranjaResumen
          etiqueta="Resumen de las cuentas"
          cifras={[
            { titulo: "Saldo total", valor: total(activas), detalle: `${activas.length} cuentas activas` },
            { titulo: "En cuentas bancarias", valor: total(activas.filter((c) => c.tipo !== "caja")), detalle: `${activas.filter((c) => c.tipo !== "caja").length} cuentas` },
            { titulo: "En caja", valor: total(activas.filter((c) => c.tipo === "caja")), detalle: `${activas.filter((c) => c.tipo === "caja").length} cajas` },
            { titulo: "Inactivas", valor: String(lista.length - activas.length), detalle: "No reciben movimientos nuevos" },
          ]}
        />

        {lista.length === 0 ? (
          <EstadoVacio
            icono={WalletIcon} titulo="Aún no hay cuentas"
            descripcion={puedeEditar ? "Todavía no hay cuentas registradas en esta junta. Crea una caja o cuenta bancaria con «Nueva cuenta»." : "Todavía no hay cuentas registradas en esta junta."}
          />
        ) : (
          /* Tarjetas con el mismo estilo que la vista de tarjetas de Administración (Usuarios, Roles). */
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-label="Cuentas de la junta">
            {lista.map((c) => {
              const activa = c.estado === "activo"
              const Icono = c.tipo === "caja" ? BanknoteIcon : LandmarkIcon
              return (
                <li key={c.cuentaId}>
                  <Card {...tarjetaClicable(() => navigate(`/finanzas/cuentas/${c.cuentaId}`))} aria-label={`Cuenta ${c.alias ?? c.cuentaId}`} className={`cursor-pointer group/cuenta relative h-full gap-0 overflow-hidden py-0 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl ${activa ? "bg-gradient-to-br from-primary/[0.07] via-card to-card hover:border-primary/40" : "bg-card/60 opacity-80"}`}>
                    <Icono aria-hidden="true" strokeWidth={1.25} className={`pointer-events-none absolute -right-8 -bottom-10 size-48 rotate-[18deg] transition-transform duration-500 group-hover/cuenta:rotate-[10deg] group-hover/cuenta:scale-110 ${activa ? "text-primary opacity-[0.09]" : "text-muted-foreground opacity-[0.06]"}`} />
                    <CardContent className="relative flex min-h-56 flex-col justify-between gap-5 p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap gap-1">
                          <Badge variant={activa ? "default" : "secondary"} className="gap-1">{activa ? <CircleCheckIcon aria-hidden="true" /> : <CircleOffIcon aria-hidden="true" />}{activa ? "Activa" : "Inactiva"}</Badge>
                          <Badge variant="outline">{ETIQUETA_TIPO_CUENTA[c.tipo]}</Badge>
                        </div>
                        <AccionesFila nombre={`la cuenta ${c.alias ?? c.cuentaId}`} deshabilitado={ocupada !== null} acciones={[
                          puedeEditar && { etiqueta: "Editar cuenta", icono: PencilIcon, onSelect: () => abrir(c) },
                          puedeEditar && { etiqueta: activa ? "Desactivar cuenta" : "Activar cuenta", icono: PowerIcon, onSelect: () => void alternar(c), separada: true },
                        ]} />
                      </div>
                      <div className="min-w-0">
                        <TextoConPopover texto={c.banco ?? "Efectivo en la junta"} className="text-sm text-muted-foreground" />
                        <h2 className="text-lg leading-tight font-semibold tracking-tight"><TextoConPopover texto={c.alias ?? ETIQUETA_TIPO_CUENTA[c.tipo]} /></h2>
                        {c.tipo !== "caja" && <p className="truncate font-mono text-xs text-muted-foreground">Cuenta {enmascarar(c.numeroCuenta)}</p>}
                      </div>
                      <div className="flex items-end justify-between gap-3 border-t pt-3">
                        <div>
                          <p className="text-xs text-muted-foreground">Saldo en libros</p>
                          <p className="text-2xl font-semibold tabular-nums">{lempiras(c.saldoCalculado)}</p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        )}
      </EstadoModulo>

      {drawer && <CuentaDrawer key={drawer.clave} open={abierto} onOpenChange={setAbierto} cuenta={drawer.cuenta} />}
    </div>
  )
}
