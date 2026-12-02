import type { ReactNode } from "react"
import { Link } from "react-router"

import { FondoAuth } from "@/components/fondo-auth"
import { LogoWater7 } from "@/components/logo-water7"

/** Marco de las pantallas públicas del registro de juntas: marca arriba, contenido a la izquierda e imagen a la derecha. */
export function RegistroLayout({ children }: { children: ReactNode }) {
  return (
    <FondoAuth className="grid lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center gap-2 md:justify-start">
          <Link to="/" className="pointer-events-auto flex items-center gap-2 font-medium">
            <LogoWater7 className="size-6 text-foreground" />
            Water Seven
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center py-6">
          <div className="pointer-events-auto w-full max-w-lg">{children}</div>
        </div>
      </div>
      <div className="pointer-events-auto relative hidden bg-muted lg:block">
        <img
          src="/login-agua.jpg"
          alt="" aria-hidden="true" loading="eager" decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-right dark:brightness-[0.55]"
        />
      </div>
    </FondoAuth>
  )
}

/** Los tres pasos que siguen al envío de la solicitud, con el mismo texto antes y después de enviarla. */
const PASOS_DESPUES = [
  { titulo: "Revisamos tu solicitud", texto: "La administración verifica los datos de la junta." },
  { titulo: "Te respondemos por correo", texto: "Escribiremos a tu correo cuando haya una decisión." },
  { titulo: "Entras al sistema", texto: "Si se aprueba, recibirás tu usuario y una contraseña temporal por correo; la cambiarás al entrar." },
] as const

export function PasosDespues({ className }: { className?: string }) {
  return (
    <ol className={`divide-y border-y ${className ?? ""}`}>
      {PASOS_DESPUES.map((paso, i) => (
        <li key={paso.titulo} className="flex gap-3 py-3">
          <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums">{i + 1}</span>
          <p className="text-sm"><strong className="font-medium">{paso.titulo}.</strong> <span className="text-muted-foreground">{paso.texto}</span></p>
        </li>
      ))}
    </ol>
  )
}
