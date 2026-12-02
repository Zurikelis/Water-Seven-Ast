import { MailIcon } from "lucide-react"
import { motion } from "motion/react"
import type { CSSProperties } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Marquee } from "@/components/ui/marquee"
import { ShineBorder } from "@/components/ui/shine-border"
import { cn } from "@/lib/utils"

type Integrante = {
  nombre: string
  rol: string
  carril: "Backend" | "Frontend" | "DBA" | "QA"
  /** Usuario público de GitHub (sin la URL). */
  github: string
  correo?: string
  /** Solo líderes: color de fondo de su ilustración; activa el efecto especial al pasar el mouse. */
  color?: string
  /** Archivo en `public/equipo/` (WebP 384×384). */
  foto: string
}

/** Equipo del proyecto: primero los líderes de cada carril y después el resto, agrupado por carril (ver RULES.md §5). */
const EQUIPO: Integrante[] = [
  // Líderes
  { nombre: "Edward Maradiaga", rol: "Líder de Backend", carril: "Backend", github: "EwaME", correo: "edwardmaradiagaespinal@gmail.com", foto: "edward-maradiaga", color: "#a8adb5" },
  { nombre: "Josue Vasquez", rol: "Líder de Frontend", carril: "Frontend", github: "Joshi2006-dev", correo: "vasquezponcejosuedaniel@gmail.com", foto: "josue-vasquez", color: "#557c6b" },
  { nombre: "Óscar Aroca", rol: "Líder de DBA", carril: "DBA", github: "Osc2005", correo: "osar.aroca2005@gmail.com", foto: "oscar-aroca", color: "#a42013" },
  { nombre: "Sthefany Enamorado", rol: "Líder de QA", carril: "QA", github: "soesona", correo: "sosasthefany03@gmail.com", foto: "sthefany-enamorado", color: "#0d47a1" },
  // Integrantes
  { nombre: "Miguel Flores", rol: "Desarrollador Backend", carril: "Backend", github: "itsxmasato", correo: "itsmiguelflores@gmail.com", foto: "miguel-flores" },
  { nombre: "Astrid Gonzales", rol: "Desarrolladora Backend", carril: "Backend", github: "Zurikelis", correo: "Nivollherrera@gmail.com", foto: "astrid-gonzales" },
  { nombre: "Eduar Posadas", rol: "Desarrollador Frontend", carril: "Frontend", github: "Yarpos", correo: "eduarposadash@gmail.com", foto: "eduar-posadas" },
  { nombre: "Kenny Arias", rol: "DBA", carril: "DBA", github: "SrChilde", correo: "kenny.arias35@gmail.com", foto: "kenny-arias" },
  { nombre: "Fabio David", rol: "DBA", carril: "DBA", github: "Fabio3ridkdjfifnsdjdsij", foto: "fabio-david" },
  { nombre: "Kenneth Zepeda", rol: "QA", carril: "QA", github: "Kenn-dav", correo: "kenneth.david.zepeda.lopez@gmail.com", foto: "kenneth-zepeda" },
  { nombre: "Olman Martínez", rol: "QA", carril: "QA", github: "olmanmart162005", correo: "olmanmart16@gmail.com", foto: "olman-martinez" },
]

function GitHubMarca() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-4">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2.17c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.69 1.25 3.35.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.59.23 2.76.11 3.05.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  )
}

function Tarjeta({ integrante }: { integrante: Integrante }) {
  const { nombre, rol, carril, github, correo, foto, color } = integrante
  return (
    <article
      style={color ? ({ "--lider": color } as CSSProperties) : undefined}
      className={cn(
        "group/lider relative flex w-64 shrink-0 flex-col items-center rounded-xl border bg-card px-5 py-8 text-center text-card-foreground sm:w-72",
        color && "transition-[transform,box-shadow] duration-300 hover:-translate-y-1.5 hover:shadow-[0_18px_44px_-8px_color-mix(in_oklab,var(--lider)_40%,transparent)] focus-within:-translate-y-1.5 focus-within:shadow-[0_18px_44px_-8px_color-mix(in_oklab,var(--lider)_40%,transparent)]",
      )}
    >
      {color && (
        <ShineBorder
          borderWidth={2}
          duration={3.5}
          shineColor={[color, `color-mix(in oklab, ${color} 50%, white)`, color]}
          className="opacity-0 transition-opacity duration-300 group-hover/lider:opacity-100 group-focus-within/lider:opacity-100"
        />
      )}
      <img
        src={`/equipo/${foto}.webp`}
        alt={`Foto de ${nombre}`}
        width={384}
        height={384}
        loading="lazy"
        decoding="async"
        className={cn("size-32 rounded-full border bg-muted object-cover sm:size-36", color && "transition-transform duration-300 group-hover/lider:scale-105 group-focus-within/lider:scale-105")}
      />
      <Badge variant="outline" className="mt-5">{carril}</Badge>
      <h3 className="mt-3 text-lg font-semibold leading-tight">{nombre}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{rol}</p>
      <div className="mt-4 flex items-center gap-2">
        <Button variant="outline" size="icon" className="rounded-full" asChild>
          <a href={`https://github.com/${github}`} target="_blank" rel="noopener noreferrer" aria-label={`GitHub de ${nombre}`} title={`GitHub: ${github}`}>
            <GitHubMarca />
          </a>
        </Button>
        {correo && (
          <Button variant="outline" size="icon" className="rounded-full" asChild>
            <a href={`mailto:${correo}`} aria-label={`Correo de ${nombre}`} title={correo}>
              <MailIcon />
            </a>
          </Button>
        )}
      </div>
    </article>
  )
}

export function EquipoSection() {
  return (
    <section id="equipo" className="mx-auto max-w-7xl px-6 py-24 sm:py-32">
      <motion.div
        className="mb-12 text-center"
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.5 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <h2 className="mb-4 text-4xl font-bold md:text-5xl">Nuestro equipo</h2>
        <p className="mx-auto max-w-3xl text-lg text-muted-foreground md:text-xl">
          Estudiantes de la UNICAH, Campus DES, que construyeron Water Seven en la clase de Seminario y Taller de Software, III Periodo 2026.
        </p>
      </motion.div>

      <div role="region" aria-label="Integrantes del equipo" className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-20 bg-linear-to-r from-background to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-20 bg-linear-to-l from-background to-transparent" />
        <Marquee pauseOnHover className="px-2 py-10 [--duration:70s] [--gap:1rem] motion-reduce:overflow-x-auto">
          {EQUIPO.map((p) => (
            <Tarjeta key={p.nombre} integrante={p} />
          ))}
        </Marquee>
      </div>
    </section>
  )
}
