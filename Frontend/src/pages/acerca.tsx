import {
  CircleAlertIcon, LandmarkIcon, LayoutDashboardIcon, MessageSquareIcon, ReceiptIcon, ShieldCheckIcon, TagIcon, UsersIcon,
} from "lucide-react"
import { Link } from "react-router"

import { LandingNavbar } from "@/components/landing/navbar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

const SECCIONES = [
  { id: "resumen", titulo: "Resumen ejecutivo" },
  { id: "problema", titulo: "El problema" },
  { id: "solucion", titulo: "La solución" },
  { id: "destinatarios", titulo: "Para quién es" },
  { id: "ofrece", titulo: "Qué ofrece hoy" },
  { id: "ciclo-cobro", titulo: "Cómo funciona un ciclo de cobro" },
  { id: "seguridad", titulo: "Confianza y seguridad" },
  { id: "proyecto", titulo: "Sobre el proyecto" },
  { id: "acceso", titulo: "Llamado a la acción" },
] as const

const numero = (id: string) => String(SECCIONES.findIndex((s) => s.id === id) + 1).padStart(2, "0")

const DATOS_CLAVE = [
  { dato: "Cada junta, sus datos", texto: "Cada junta ve únicamente su información." },
  { dato: "Permisos por rol", texto: "Cada persona accede según su rol, verificado en el servidor." },
  { dato: "Todo queda registrado", texto: "Los cambios importantes quedan en la bitácora con el nombre de quien los hizo." },
] as const

const PROBLEMAS = [
  "Es difícil saber quién está al día y quién no sin revisar páginas a mano.",
  "Los saldos dependen de la memoria o del cuidado de una sola persona.",
  "Cuando cambia la directiva, la información se pierde o se interpreta distinto.",
  "Resulta complicado rendir cuentas a la comunidad, porque no hay un registro único y verificable.",
]

const DESTINATARIOS = [
  { quien: "Directivas y tesoreros de juntas de agua", que: "gestionan cobros, cuentas, movimientos, gastos, saldos y conciliación para rendir cuentas." },
  { quien: "Administradores", que: "organizan juntas, perfiles, usuarios, permisos, catálogos, tarifas y configuración." },
  { quien: "Coordinadores y supervisores", que: "consultan el tablero y la bitácora y coordinan la distribución." },
  { quien: "Abonados y comunidades", que: "cuyos registros, conexiones, pagos, reclamos y solicitudes se atienden con información organizada." },
]

const OFRECE = [
  { icono: UsersIcon, titulo: "Juntas, usuarios y actividad", texto: "Administración de cada junta, cuentas, roles, permisos y perfiles, con una bitácora para consultar las acciones realizadas." },
  { icono: TagIcon, titulo: "Catálogos y configuración", texto: "Sectores, calles, tipos de tarifa y tarifas vigentes, junto con los parámetros de operación de cada junta." },
  { icono: UsersIcon, titulo: "Abonados y conexiones", texto: "Padrón, altas y ediciones, con datos del abonado y de sus conexiones. Permite activar, suspender, reconectar y cancelar una conexión." },
  { icono: ReceiptIcon, titulo: "Cobros y pagos", texto: "Cargos, generación de mensualidades, caja con recibo, verificación de pagos y tarifa aplicada por conexión. Permite controlar la mora y las suspensiones y registrar el cobro de reconexión." },
  { icono: LandmarkIcon, titulo: "Finanzas", texto: "Gestión de cuentas, movimientos y gastos, consulta de saldos, conciliación, categorías e informes para el control financiero de la junta." },
  { icono: MessageSquareIcon, titulo: "Atención al abonado", texto: "Gestión de reclamos y solicitudes de los abonados." },
  { icono: LayoutDashboardIcon, titulo: "Tablero de la junta", texto: "Consulta de indicadores y del resumen de la operación para apoyar las decisiones de la directiva." },
]

const CICLO = [
  <>Se registra el <strong>abonado</strong> y su <strong>conexión</strong>.</>,
  <>Se <strong>activa</strong> la conexión cuando cumple los requisitos.</>,
  <>Cada mes se generan las <strong>mensualidades</strong> con la tarifa vigente.</>,
  <>El abonado paga y el sistema aplica el pago según el vencimiento de los cargos y emite el <strong>recibo</strong>.</>,
  <>Si el atraso llega al límite de la junta, la conexión puede <strong>suspenderse</strong>.</>,
  <>Al ponerse al día, se <strong>reconecta</strong> con su cargo correspondiente.</>,
  <>Todo el recorrido queda en la <strong>bitácora</strong>.</>,
]

const SEGURIDAD = [
  "Las contraseñas se guardan con un método moderno que impide leerlas, aun para el equipo técnico.",
  "Las sesiones se cierran de verdad al salir y se renuevan de forma segura.",
  "Los permisos se verifican en el servidor en cada acción.",
  "Cada junta ve únicamente su información.",
  "Las operaciones importantes y su registro de bitácora se guardan juntas. Si el registro falla, la operación no se realiza.",
  "El sistema se prueba de forma automática con cientos de pruebas, incluidos casos de acceso indebido.",
]

/** Encabezado de cada sección del informe: número discreto, título y una línea divisoria arriba. */
function Titulo({ id }: { id: (typeof SECCIONES)[number]["id"] }) {
  const { titulo } = SECCIONES.find((s) => s.id === id)!
  return (
    <div className="flex items-baseline gap-4">
      <span aria-hidden="true" className="text-sm font-medium tabular-nums text-muted-foreground">{numero(id)}</span>
      <h2 id={`${id}-titulo`} className="text-2xl font-semibold tracking-tight">{titulo}</h2>
    </div>
  )
}

export default function AcercaPage() {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <LandingNavbar />
      <main className="mx-auto flex max-w-6xl flex-col gap-14 px-6 pt-32 pb-24">
        <header className="flex flex-col gap-6 border-b pb-10">
          <Badge variant="outline" className="w-fit">Informe ejecutivo</Badge>
          <h1 className="max-w-4xl text-4xl font-bold tracking-tight text-balance md:text-5xl">
            Water Seven: administración clara para las juntas de agua
          </h1>
          <p className="max-w-3xl text-lg text-muted-foreground">
            Qué es el sistema, qué problema resuelve, qué ofrece hoy y cómo cuida la información de cada junta.
          </p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted-foreground">
            <span>Proyecto de vinculación con la sociedad</span>
            <span aria-hidden="true" className="hidden h-4 w-px bg-border sm:block" />
            <span>Universidad Católica de Honduras · Choluteca</span>
            <span aria-hidden="true" className="hidden h-4 w-px bg-border sm:block" />
            <span>Para juntas de agua de Honduras</span>
          </div>
          <Button variant="outline" className="w-fit" asChild><Link to="/">Volver al inicio</Link></Button>
        </header>

        <div className="grid items-start gap-12 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-24">
            <nav aria-label="Índice del informe">
              <p className="mb-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">En este informe</p>
              <ul className="flex flex-col border-l">
                {SECCIONES.map(({ id, titulo }) => (
                  <li key={id}>
                    <a href={`#${id}`} className="-ml-px flex gap-3 border-l border-transparent py-1.5 pl-4 text-sm text-muted-foreground transition-colors hover:border-foreground hover:text-foreground focus-visible:border-foreground focus-visible:text-foreground focus-visible:outline-none">
                      <span aria-hidden="true" className="tabular-nums">{numero(id)}</span>
                      <span>{titulo}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          <article className="flex min-w-0 flex-col leading-7 [&>section]:scroll-mt-24 [&>section]:flex [&>section]:flex-col [&>section]:gap-6 [&>section]:border-t [&>section]:py-12 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0">
            <section id="resumen" aria-labelledby="resumen-titulo">
              <Titulo id="resumen" />
              <p className="text-lg">
                Water Seven es un sistema web de gestión para juntas de agua comunitarias de Honduras. Reúne la administración de juntas, usuarios y permisos, abonados y conexiones, cobros y pagos, distribución del agua, finanzas, reclamos y solicitudes. El tablero y la bitácora permiten consultar la operación de cada junta. Cada junta trabaja con sus propios datos y cada persona accede según su rol.
              </p>
              <p className="text-muted-foreground">
                El sistema nació en Choluteca, como un proyecto de vinculación de la Universidad Católica de Honduras, Campus Dios Espíritu Santo, y se desarrolló con prácticas profesionales de seguridad, pruebas automáticas y documentación abierta.
              </p>
              <div className="grid divide-y border-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {DATOS_CLAVE.map(({ dato, texto }) => (
                  <div key={dato} className="flex flex-col gap-1 py-4 sm:px-5 sm:first:pl-0 sm:last:pr-0">
                    <p className="font-semibold">{dato}</p>
                    <p className="text-sm text-muted-foreground">{texto}</p>
                  </div>
                ))}
              </div>
            </section>

            <section id="problema" aria-labelledby="problema-titulo">
              <Titulo id="problema" />
              <p>
                Administrar una junta de agua es una tarea de confianza y de constancia. En muchas comunidades todavía se hace con cuadernos, recibos manuscritos y hojas de cálculo. Eso trae problemas conocidos.
              </p>
              <ul className="divide-y border-y">
                {PROBLEMAS.map((texto) => (
                  <li key={texto} className="flex items-start gap-3 py-3.5">
                    <CircleAlertIcon className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span>{texto}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section id="solucion" aria-labelledby="solucion-titulo">
              <Titulo id="solucion" />
              <p>
                Water Seven ordena esa operación. Cada abonado tiene su ficha, cada conexión su historial y cada cobro su detalle. El sistema calcula las mensualidades, aplica los pagos según el vencimiento de los cargos y emite el recibo. Permite controlar la mora, organizar la distribución, administrar las finanzas y atender solicitudes. Los cambios importantes quedan en la bitácora con el nombre de quien los hizo.
              </p>
              <figure className="flex flex-col gap-3">
                <div className="overflow-hidden rounded-xl border bg-card">
                  <img
                    src="/landing/dashboard-light.png"
                    alt="Vista de referencia del panel de una junta de agua con indicadores y una tabla de conexiones"
                    width={2160}
                    height={1350}
                    className="block h-auto w-full dark:hidden"
                  />
                  <img
                    src="/landing/dashboard-dark.png"
                    alt="Vista de referencia del panel de una junta de agua con indicadores y una tabla de conexiones"
                    width={2160}
                    height={1350}
                    className="hidden h-auto w-full dark:block"
                  />
                </div>
                <figcaption className="text-sm text-muted-foreground">Vista de referencia del panel de una junta de agua.</figcaption>
              </figure>
            </section>

            <section id="destinatarios" aria-labelledby="destinatarios-titulo">
              <Titulo id="destinatarios" />
              <ul className="divide-y border-y">
                {DESTINATARIOS.map(({ quien, que }) => (
                  <li key={quien} className="grid gap-1 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-6">
                    <strong className="font-semibold">{quien}</strong>
                    <span className="text-muted-foreground">{que}</span>
                  </li>
                ))}
              </ul>
              <p>
                Está pensado para la realidad de las juntas de agua de Honduras. La moneda por defecto es el lempira, y cada junta define su día de vencimiento, sus meses de mora y sus costos.
              </p>
            </section>

            <section id="ofrece" aria-labelledby="ofrece-titulo">
              <Titulo id="ofrece" />
              <ul className="divide-y border-y">
                {OFRECE.map(({ icono: Icono, titulo, texto }) => (
                  <li key={titulo} className="grid gap-2 py-4 sm:grid-cols-[15rem_minmax(0,1fr)] sm:gap-6">
                    <strong className="flex items-center gap-2.5 font-semibold"><Icono className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{titulo}</strong>
                    <span className="text-muted-foreground">{texto}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section id="ciclo-cobro" aria-labelledby="ciclo-cobro-titulo">
              <Titulo id="ciclo-cobro" />
              <ol className="flex flex-col">
                {CICLO.map((paso, i) => (
                  <li key={i} className="relative flex gap-4 pb-6 last:pb-0">
                    {i < CICLO.length - 1 && <span aria-hidden="true" className="absolute top-8 bottom-0 left-4 w-px bg-border" />}
                    <span aria-hidden="true" className="relative flex size-8 shrink-0 items-center justify-center rounded-full border bg-background text-sm font-medium tabular-nums">{i + 1}</span>
                    <p className="pt-0.5">{paso}</p>
                  </li>
                ))}
              </ol>
            </section>

            <section id="seguridad" aria-labelledby="seguridad-titulo">
              <Titulo id="seguridad" />
              <ul className="divide-y border-y">
                {SEGURIDAD.map((texto) => (
                  <li key={texto} className="flex items-start gap-3 py-3.5">
                    <ShieldCheckIcon className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{texto}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section id="proyecto" aria-labelledby="proyecto-titulo">
              <Titulo id="proyecto" />
              <p>
                Water Seven es un proyecto de vinculación con la sociedad para juntas de agua, desarrollado en la asignatura <strong>Seminario - Taller de Software</strong> de la carrera de <strong>Ingeniería en Ciencias de la Computación</strong>, en la <strong>Universidad Católica de Honduras, Campus Dios Espíritu Santo</strong>, en Choluteca. Fue construido por un equipo de estudiantes de diseño y experiencia de usuario, desarrollo, base de datos y control de calidad, con la guía de un ingeniero supervisor.
              </p>
            </section>

            <section id="acceso" aria-labelledby="acceso-titulo">
              <Titulo id="acceso" />
              <p>Inicia sesión para explorar el sistema o solicita el registro de tu junta.</p>
              {/* TODO: agregar el canal de contacto cuando el responsable lo defina. */}
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" asChild><Link to="/login">Iniciar sesión</Link></Button>
                <Button variant="outline" asChild><Link to="/registro">Solicitar registro de junta</Link></Button>
              </div>
            </section>
          </article>
        </div>
      </main>
    </div>
  )
}
