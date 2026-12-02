import * as React from "react"
import { LayoutDashboardIcon } from "lucide-react"

import { ChartAreaInteractive } from "@/components/chart-area-interactive"
import { DataTable } from "@/components/data-table"
import { IndicadoresJunta } from "@/components/dashboard/indicadores-junta"
import { AccesosRapidos, BLOQUES, BloqueActividad, BloqueFinanzas, BloquePadron, BloqueReclamos } from "@/components/dashboard/bloques-dinamicos"
import { PendientesHoy } from "@/components/dashboard/pendientes-hoy"
import { EstadoVacio } from "@/components/estado-vacio"
import { ReglasJunta } from "@/components/reglas-junta"
import { useAuth } from "@/components/auth-provider"
import { EstadoModulo } from "@/components/modulo-estado"
import { useApiResource } from "@/hooks/use-api-resource"
import { useModuloJunta } from "@/hooks/use-modulo"
import { dashboardRespuestaSchema } from "@/lib/modulos/contratos"
import { ultimosPeriodos } from "@/lib/modulos/formato"
import { hoyLocal, type ApiConfiguracion } from "@/lib/operaciones-api"
import { TituloModulo } from "@/components/ayuda-tutorial"

/**
 * Resumen de la junta, sin tarjetas y armado según los permisos de la cuenta: cobros (indicadores, pendientes del día, pagos del
 * mes y morosos) con `cobros.ver`; padrón, reclamos, finanzas y actividad reciente con el permiso de su módulo, y accesos
 * rápidos a cada pantalla que la cuenta puede abrir. Un bloque sin permiso ni se pinta ni consulta al servidor.
 */
export default function DashboardPage() {
  const auth = useAuth()
  const [hoy] = React.useState(hoyLocal)
  const meses = React.useMemo(() => ultimosPeriodos(hoy, 12).map((p) => p.slice(0, 7)), [hoy])
  // `null` = el mes actual de la junta (el servidor lo calcula con fn_hoy); un mes elegido se envía como ?mes=AAAA-MM.
  const [mesElegido, setMesElegido] = React.useState<string | null>(null)
  const config = useApiResource<ApiConfiguracion>(auth.juntaId && auth.can("juntas.ver") ? `/juntas/${auth.juntaId}/configuracion` : null, auth.identityKey).data ?? null
  const dashboard = useModuloJunta({
    permiso: "cobros.ver", sub: "/dashboard", schema: dashboardRespuestaSchema,
    consulta: mesElegido && mesElegido !== meses[0] ? { mes: mesElegido } : undefined,
  })
  const datos = dashboard.data
  // Ningún permiso de módulo: el dashboard dice por qué está vacío en lugar de mostrar una página en blanco.
  const sinContenido = !["cobros.ver", "abonados.ver", "conexiones.ver", "reclamos.ver", "finanzas.ver", "bitacora.ver", "catalogos.ver", "usuarios.ver", "roles.ver", "juntas.ver"].some((p) => auth.can(p))

  return (
    <div className="flex flex-1 flex-col gap-6 px-4 lg:px-6">
      <div className="space-y-1 pt-1">
        <TituloModulo modulo="dashboard">Resumen de la junta</TituloModulo>
        <p className="max-w-3xl text-sm text-muted-foreground">Las cifras son a la fecha de hoy; los pagos corresponden al mes que elijas.</p>
      </div>
      <ReglasJunta config={config} />
      {auth.can("cobros.ver") && (
        <EstadoModulo origen={dashboard.origen} error={dashboard.error} nombre="el dashboard" onReintentar={dashboard.reload}>
          {datos && <IndicadoresJunta indicadores={datos.indicadores} umbralMeses={config?.mesesSuspension ?? null} />}
        </EstadoModulo>
      )}
      <PendientesHoy debenSuspenderse={datos?.indicadores.debenSuspenderse ?? null} />
      {auth.can("cobros.ver") && datos && (
        <>
          <ChartAreaInteractive mes={datos.mes} pagos={datos.pagosPorDia} meses={meses} onMes={setMesElegido} />
          <DataTable data={datos.morosos} puedeSuspender={auth.can("cobros.suspender")} />
        </>
      )}
      {BLOQUES.padron(auth.can) && <BloquePadron />}
      {BLOQUES.reclamos(auth.can) && <BloqueReclamos />}
      {BLOQUES.finanzas(auth.can) && <BloqueFinanzas />}
      {BLOQUES.actividad(auth.can) && <BloqueActividad />}
      <AccesosRapidos />
      {!sinContenido ? null : (
        <EstadoVacio icono={LayoutDashboardIcon} titulo="Tu rol aún no tiene módulos con resumen" descripcion="Pide al administrador de tu junta que te asigne los permisos que necesitas. Cuando los tengas, aquí verás tus resúmenes y accesos." />
      )}
    </div>
  )
}
