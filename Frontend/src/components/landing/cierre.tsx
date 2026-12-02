import {
  CircleHelpIcon,
  HeadsetIcon,
  LinkIcon,
  LogInIcon,
  PlusIcon,
  RocketIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "lucide-react"
import { motion } from "motion/react"
import { Link, useNavigate } from "react-router"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { LogoWater7 } from "@/components/logo-water7"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ShimmerButton } from "@/components/ui/shimmer-button"

const PASOS = [
  {
    titulo: "Datos de la junta",
    texto: "Nombre, departamento, municipio y estado de la junta.",
  },
  {
    titulo: "Parámetros",
    texto:
      "Meses de mora para suspender, día de vencimiento, moneda y costos de reconexión, pegue y multa.",
  },
  {
    titulo: "Tarifas y catálogos",
    texto: "Tipos de tarifa, sectores y categorías financieras.",
  },
  {
    titulo: "Administrador",
    texto: "Usuario que gestionará la junta, con su contraseña temporal.",
  },
]

const PREGUNTAS = [
  {
    icono: LinkIcon,
    pregunta: "¿Puedo gestionar más de una junta?",
    respuesta:
      "Sí. Un usuario puede tener acceso a varias juntas y cambiar entre ellas desde el selector de junta. En cada una puede tener un rol distinto.",
  },
  {
    icono: ShieldCheckIcon,
    pregunta: "¿Cómo se controla quién puede hacer qué?",
    respuesta:
      "Con roles y permisos. Cada rol define, módulo por módulo, si puede ver, crear, editar o eliminar. Los roles se asignan al registrar o editar un usuario.",
  },
  {
    icono: SparklesIcon,
    pregunta: "¿Se guarda el historial de cambios?",
    respuesta:
      "Sí. La bitácora registra la fecha, el usuario, la acción, la tabla y el registro afectado. Se puede filtrar por fechas, usuario, acción y tabla, y exportar a CSV.",
  },
  {
    icono: SettingsIcon,
    pregunta: "¿Qué parámetros puedo configurar?",
    respuesta:
      "Los meses de mora para suspender, el día de vencimiento mensual, la moneda, el costo de reconexión y de pegue, y la multa por inasistencia. Se editan en cualquier momento desde la junta.",
  },
]

export function PasosSection() {
  return (
    <section id="pasos" className="mx-auto max-w-7xl px-6 py-16">
      <motion.div
        className="mb-16 text-center"
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <h2 className="mb-4 text-4xl font-bold md:text-5xl">Primeros pasos</h2>
        <p className="mx-auto max-w-3xl text-lg text-muted-foreground md:text-xl">
          Una junta nueva se crea en 4 pasos.
        </p>
      </motion.div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {PASOS.map((p, i) => (
          <motion.div
            key={p.titulo}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.6, delay: i * 0.15, ease: [0.22, 1, 0.36, 1] }}
          >
            <Card className="h-full transition-all duration-300 hover:shadow-lg">
              <CardHeader>
                <Badge variant="outline" className="w-fit">
                  Paso {i + 1}
                </Badge>
                <CardTitle className="text-xl">{p.titulo}</CardTitle>
                <CardDescription>{p.texto}</CardDescription>
              </CardHeader>
            </Card>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

export function PreguntasSection() {
  return (
    <section id="preguntas" className="mx-auto max-w-7xl px-6 py-24 sm:py-32">
      <div className="mb-16 text-center">
        <h2 className="mb-4 text-4xl font-bold md:text-5xl">Preguntas frecuentes</h2>
        <p className="mx-auto max-w-3xl text-lg text-muted-foreground md:text-xl">
          Lo que más se pregunta sobre cómo se administra una junta en el sistema.
        </p>
      </div>
      <Accordion type="single" collapsible defaultValue="p0" className="mx-auto max-w-4xl">
        {PREGUNTAS.map(({ icono: Icono, pregunta, respuesta }, i) => (
          <AccordionItem key={pregunta} value={`p${i}`}>
            <AccordionTrigger className="py-4 **:data-[slot=accordion-trigger-icon]:hidden">
              <span className="flex items-center gap-4">
                <Icono className="size-4 shrink-0" />
                <span>{pregunta}</span>
              </span>
              <PlusIcon className="pointer-events-none ml-auto size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-aria-expanded/accordion-trigger:rotate-45" />
            </AccordionTrigger>
            <AccordionContent className="text-muted-foreground">{respuesta}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  )
}

export function LlamadoSection() {
  const navigate = useNavigate()
  return (
    <section className="mx-auto max-w-7xl px-6 pb-24">
      <div className="rounded-xl border bg-muted/40 px-6 py-16 text-center">
        <HeadsetIcon className="mx-auto mb-4 size-8 text-muted-foreground" />
        <h2 className="mb-3 text-3xl font-bold tracking-tight sm:text-4xl">
          Empieza a administrar tu junta
        </h2>
        <p className="mx-auto mb-8 max-w-xl text-lg text-muted-foreground">
          Crea una cuenta, registra tu junta y configura sus parámetros.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <ShimmerButton onClick={() => navigate("/registro")}>Crear cuenta</ShimmerButton>
          <Button variant="outline" className="h-11 rounded-full px-6 text-foreground" asChild>
            <Link to="/login">Iniciar sesión</Link>
          </Button>
        </div>
      </div>
    </section>
  )
}

const ANIO = new Date().getFullYear()

const ENLACES_PIE = [
  { etiqueta: "Funciones", href: "#funciones", icono: SparklesIcon },
  { etiqueta: "Primeros pasos", href: "#pasos", icono: RocketIcon },
  { etiqueta: "Preguntas frecuentes", href: "#preguntas", icono: CircleHelpIcon },
]

/** Escudo de la UNICAH: versión negra en el tema claro y blanca en el oscuro (PNG con fondo transparente). */
function SelloUnicah() {
  return (
    <>
      <img src="/landing/unicah-negro.png" alt="Escudo de la UNICAH" width={512} height={512} loading="lazy" decoding="async" className="size-20 object-contain sm:size-28 dark:hidden" />
      <img src="/landing/unicah-blanco.png" alt="" aria-hidden="true" width={512} height={512} loading="lazy" decoding="async" className="hidden size-20 object-contain sm:size-28 dark:block" />
    </>
  )
}

export function LandingFooter() {
  return (
    <footer className="border-t py-8 sm:py-16 lg:py-20">
      <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:px-8">
        <nav aria-label="Pie de página" className="flex items-center gap-3">
          <Separator className="flex-1" />
          <div className="flex items-center gap-3">
            {ENLACES_PIE.map(({ etiqueta, href, icono: Icono }) => (
              <Button key={etiqueta} variant="outline" size="icon" className="rounded-md" asChild>
                <a href={href} aria-label={etiqueta} title={etiqueta}><Icono /></a>
              </Button>
            ))}
            <Button variant="outline" size="icon" className="rounded-md" asChild>
              <Link to="/login" aria-label="Iniciar sesión" title="Iniciar sesión"><LogInIcon /></Link>
            </Button>
          </div>
          <Separator className="flex-1" />
        </nav>

        <div className="flex flex-wrap items-center justify-center gap-5 text-center">
          <p className="text-muted-foreground">Gracias por visitarnos</p>
          <SelloUnicah />
          <p className="text-muted-foreground">Cuidemos el agua, juntos</p>
        </div>

        <div className="space-y-1 text-center">
          <LogoWater7 className="mx-auto size-10 text-foreground" />
          <p className="text-lg font-semibold tracking-tight">Water Seven</p>
          <p className="text-xs text-muted-foreground">
            © {ANIO} Propiedad de los alumnos de Seminario de Software III Parcial de la UNICAH, Campus DES.
          </p>
        </div>
      </div>
    </footer>
  )
}
