import {
  CalendarDaysIcon,
  ClipboardListIcon,
  CreditCardIcon,
  LandmarkIcon,
  LayersIcon,
  ShieldIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react"

import { Marquee } from "@/components/ui/marquee"

const MODULOS = [
  { nombre: "Abonados", icono: UsersIcon },
  { nombre: "Cobros y pagos", icono: CreditCardIcon },
  { nombre: "Morosidad", icono: WrenchIcon },
  { nombre: "Asambleas", icono: CalendarDaysIcon },
  { nombre: "Finanzas", icono: LandmarkIcon },
  { nombre: "Catálogos", icono: LayersIcon },
  { nombre: "Roles y permisos", icono: ShieldIcon },
  { nombre: "Bitácora", icono: ClipboardListIcon },
]

export function ModulosSection() {
  return (
    <section className="pt-24 pb-12 sm:pb-16">
      <p className="mb-8 text-center font-medium text-muted-foreground">
        Todo lo que necesita la directiva, en módulos
      </p>
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-20 bg-linear-to-r from-background to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-20 bg-linear-to-l from-background to-transparent" />
        <Marquee pauseOnHover className="[--duration:30s] [--gap:3rem]">
          {MODULOS.map(({ nombre, icono: Icono }) => (
            <div
              key={nombre}
              className="flex items-center gap-3 text-lg font-semibold whitespace-nowrap opacity-60 transition-opacity hover:opacity-100"
            >
              <Icono className="size-6" />
              {nombre}
            </div>
          ))}
        </Marquee>
      </div>
    </section>
  )
}
