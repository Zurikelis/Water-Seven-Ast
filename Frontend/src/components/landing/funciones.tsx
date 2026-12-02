import {
  CalendarDaysIcon,
  ChartNoAxesColumnIcon,
  ClipboardListIcon,
  CreditCardIcon,
  LandmarkIcon,
  LayersIcon,
  ShieldIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react"
import { motion } from "motion/react"

import { cn } from "@/lib/utils"

const FUNCIONES = [
  {
    titulo: "Abonados y conexiones",
    texto: "Fichas de abonados y conexiones, historial de estados y reclamos.",
    icono: UsersIcon,
  },
  {
    titulo: "Cobros y pagos",
    texto:
      "Generación de mensualidades, cargos, registro de pagos, recibos y estado de cuenta. Los pagos se pueden anular indicando el motivo.",
    icono: CreditCardIcon,
  },
  {
    titulo: "Servicio",
    texto: "Reporte de morosidad, suspensiones, reconexiones y solicitudes de pegue.",
    icono: WrenchIcon,
  },
  {
    titulo: "Asambleas",
    texto: "Registro de asambleas y de asistencias, con multa por inasistencia.",
    icono: CalendarDaysIcon,
  },
  {
    titulo: "Finanzas y reportes",
    texto:
      "Categorías de ingresos y gastos, y reportes para presentar las cuentas de la junta.",
    icono: LandmarkIcon,
  },
  {
    titulo: "Catálogos y configuración",
    texto:
      "Sectores, calles, tipos de tarifa y tarifas, además de los parámetros de cobro: meses de mora, día de vencimiento, moneda y costos.",
    icono: LayersIcon,
  },
  {
    titulo: "Usuarios, roles y permisos",
    texto:
      "Cada usuario tiene un rol, y cada rol define qué puede ver, crear, editar o eliminar en cada módulo.",
    icono: ShieldIcon,
  },
  {
    titulo: "Bitácora",
    texto:
      "Registro de las acciones realizadas, con usuario, tabla, registro afectado y dirección IP. Se puede filtrar y exportar.",
    icono: ClipboardListIcon,
  },
  {
    titulo: "Varias juntas",
    texto:
      "Un mismo usuario puede acceder a varias juntas y cambiar entre ellas desde el selector de junta.",
    icono: ChartNoAxesColumnIcon,
  },
]

const COLS = 3

export function FuncionesSection() {
  return (
    <section id="funciones" className="mx-auto max-w-7xl px-6 py-16">
      <motion.div
        className="mb-16 text-center"
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <h2 className="mb-4 text-4xl font-bold md:text-5xl">Funciones</h2>
        <p className="mx-auto max-w-3xl text-lg text-muted-foreground md:text-xl">
          Los módulos que incluye el sistema para administrar una junta de agua.
        </p>
      </motion.div>

      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
        {FUNCIONES.map(({ titulo, texto, icono: Icono }, index) => (
          <motion.div
            key={titulo}
            className={cn(
              "group/feature relative flex flex-col py-10 lg:border-r",
              index % COLS === 0 && "lg:border-l",
              index < FUNCIONES.length - COLS && "lg:border-b"
            )}
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5, delay: (index % COLS) * 0.15, ease: [0.22, 1, 0.36, 1] }}
          >
            <div
              className={cn(
                "pointer-events-none absolute inset-0 size-full from-muted to-transparent opacity-0 transition duration-200 group-hover/feature:opacity-100",
                index < FUNCIONES.length - COLS ? "bg-linear-to-t" : "bg-linear-to-b"
              )}
            />
            <div className="relative z-10 mb-4 px-10 text-muted-foreground transition duration-200 group-hover/feature:text-primary">
              <Icono />
            </div>
            <div className="relative z-10 mb-2 px-10 text-lg font-bold">
              <div className="absolute inset-y-0 left-0 h-6 w-1 origin-center rounded-r-full bg-border transition-all duration-200 group-hover/feature:h-8 group-hover/feature:bg-primary" />
              <span className="inline-block transition duration-200 group-hover/feature:translate-x-2">
                {titulo}
              </span>
            </div>
            <p className="relative z-10 max-w-xs px-10 text-sm text-muted-foreground">{texto}</p>
          </motion.div>
        ))}
      </div>
    </section>
  )
}
