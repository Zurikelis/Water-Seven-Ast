import { CircleCheckIcon, MailIcon } from "lucide-react"
import { Link, Navigate, useLocation } from "react-router"

import { PasosDespues, RegistroLayout } from "@/components/registro-layout"
import { Button } from "@/components/ui/button"

/**
 * Pantalla de agradecimiento tras enviar la solicitud de registro. Solo se llega desde el formulario (el correo viaja en el
 * estado de la navegación, no se guarda); si se abre directamente, se vuelve al formulario.
 */
export default function RegistroEnviadoPage() {
  const { state } = useLocation() as { state: { correo?: string } | null }
  if (!state?.correo) return <Navigate to="/registro" replace />
  return (
    <RegistroLayout>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3">
          <CircleCheckIcon className="size-10 text-primary" aria-hidden="true" />
          <h1 className="text-2xl font-bold tracking-tight">¡Gracias! Recibimos tu solicitud</h1>
          <p className="text-muted-foreground">
            La administración de Water Seven revisará los datos de tu junta en breve. Espera la respuesta: te la enviaremos a{" "}
            <strong className="font-medium break-all text-foreground">{state.correo}</strong>.
          </p>
        </div>
        <section aria-labelledby="que-sigue" className="flex flex-col gap-3">
          <h2 id="que-sigue" className="text-base font-semibold">Qué sigue</h2>
          <PasosDespues />
        </section>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <MailIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ¿No ves el correo? Revisa también la carpeta de correo no deseado. Aún no se creó ninguna cuenta ni junta: eso ocurre solo cuando se aprueba la solicitud.
        </p>
        <Button asChild className="self-start"><Link to="/">Ir al inicio</Link></Button>
      </div>
    </RegistroLayout>
  )
}
