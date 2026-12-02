import { ArrowRightIcon } from "lucide-react"
import { motion, useReducedMotion } from "motion/react"
import { Link } from "react-router"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

const TARJETAS = [
  {
    titulo: "Qué es",
    texto: "Una plataforma en línea pensada para la administración diaria de una junta de agua: desde el alta de un abonado hasta el recibo de su pago.",
  },
  {
    titulo: "Qué resuelve",
    texto: "Cobros olvidados, saldos que no cuadran y decisiones sin respaldo. Cada movimiento queda registrado y se puede revisar.",
  },
  {
    titulo: "Qué ofrece",
    texto: "Administración de juntas, usuarios, roles, permisos, perfiles y bitácora. Catálogos y configuración, abonados y conexiones, cobros, pagos y mora, distribución del agua, finanzas, reclamos, solicitudes y tablero de la junta.",
  },
]

export function AcercaSection() {
  const movimientoReducido = useReducedMotion()
  return (
    <motion.section
      id="acerca"
      aria-labelledby="acerca-titulo"
      className="relative mx-auto flex max-w-7xl scroll-mt-24 flex-col gap-10 px-6 py-24 sm:py-32"
      initial={movimientoReducido ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: movimientoReducido ? 0 : 0.5, ease: "easeOut" }}
    >
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
        <Badge variant="outline">Acerca de Water Seven</Badge>
        <h2 id="acerca-titulo" className="text-4xl font-bold tracking-tight md:text-5xl">
          El agua de tu comunidad, bien administrada
        </h2>
        <p className="text-lg leading-8 text-muted-foreground">
          Water Seven es un sistema web para que las juntas de agua lleven sus abonados, sus cobros y sus pagos en un solo lugar, con orden, transparencia y menos trabajo manual. Reemplaza cuadernos y hojas de cálculo dispersas por un registro claro que toda la directiva puede consultar.
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        {TARJETAS.map(({ titulo, texto }) => (
          <Card key={titulo}>
            <CardHeader>
              <CardTitle><h3>{titulo}</h3></CardTitle>
              <CardDescription>{texto}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
      <div className="flex justify-center">
        <Button
          size="lg"
          className="h-12 rounded-full px-6 shadow-lg has-data-[icon=inline-end]:pr-6 [--primary:var(--foreground)] [--primary-foreground:var(--background)]"
          asChild
        >
          <Link to="/acerca">
            Leer el informe completo
            <ArrowRightIcon data-icon="inline-end" />
          </Link>
        </Button>
      </div>
    </motion.section>
  )
}
