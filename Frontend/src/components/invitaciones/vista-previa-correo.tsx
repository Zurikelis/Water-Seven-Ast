import { LogoWater7 } from "@/components/logo-water7"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"

type Datos = { junta: string; invitadaPor: string; correo: string; roles: string[]; mensaje: string | null; vence: string }

/** Banda gruesa de rayado entre dos divisores, igual que en la plantilla del correo (`rayado.png`). */
function Banda() {
  return (
    <>
      <Separator />
      <div aria-hidden="true" className="h-7 bg-repeat-x" style={{ backgroundImage: "url(/email/rayado.png)", backgroundSize: "600px 28px" }} />
      <Separator />
    </>
  )
}

/** Fila «etiqueta | divisor vertical | valor» de la ficha del correo. */
function FilaDato({ etiqueta, valor, ultima = false }: { etiqueta: string; valor: string; ultima?: boolean }) {
  return (
    <div className={`grid grid-cols-[7.5rem_1px_1fr] items-center sm:grid-cols-[9.5rem_1px_1fr] ${ultima ? "" : "border-b"}`}>
      <dt className="px-3 py-3 text-xs text-muted-foreground sm:px-4 sm:text-sm">{etiqueta}</dt>
      <span aria-hidden="true" className="h-full w-px bg-border" />
      <dd className="px-3 py-3 text-sm font-medium break-words sm:px-4">{valor}</dd>
    </div>
  )
}

/**
 * Vista previa del correo de invitación con el diseño de la plantilla de Water Seven (la de los correos de aprobación y de recuperación):
 * cabecera con cuadrícula y logo, bandas de rayado, título, ficha de datos, botón y derechos. Es solo una vista previa: el enlace personal
 * no existe en el navegador (solo viaja por correo), así que el botón no se puede pulsar.
 */
export function VistaPreviaCorreo({ junta, invitadaPor, correo, roles, mensaje, vence }: Datos) {
  const anio = new Date().getFullYear()
  return (
    <figure aria-label="Vista previa del correo de invitación" className="m-0 rounded-lg border bg-muted/40 p-3 sm:p-6">
      <div className="mx-auto max-w-[600px] overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm">
        <div className="flex h-28 items-start bg-cover px-6 pt-6 sm:h-36 sm:px-8 sm:pt-8" style={{ backgroundImage: "url(/email/cuadricula.png)" }}>
          <div className="flex items-center gap-3.5">
            <LogoWater7 className="h-10 w-auto" aria-hidden="true" />
            <span className="text-xl font-bold sm:text-[22px]">Water Seven</span>
          </div>
        </div>
        <Banda />
        <div className="space-y-4 px-5 py-6 sm:px-8 sm:py-8">
          <h3 className="text-2xl leading-tight font-bold sm:text-[32px] sm:leading-10">Invitación a {junta}</h3>
          <p className="text-sm leading-[22px] text-muted-foreground">
            {invitadaPor} te invitó a unirte a <strong className="font-semibold text-foreground">{junta}</strong> en Water Seven
            {roles.length > 0 && <> con {roles.length > 1 ? "los roles" : "el rol"} {roles.join(", ")}</>}.
          </p>
          {mensaje && <blockquote className="border-l-2 pl-4 text-sm leading-[22px] text-muted-foreground italic">«{mensaje}»</blockquote>}
          <dl className="border">
            <FilaDato etiqueta="Para" valor={correo} />
            <FilaDato etiqueta="Junta" valor={junta} />
            {roles.length > 0 && <FilaDato etiqueta={roles.length > 1 ? "Roles" : "Rol"} valor={roles.join(", ")} />}
            <FilaDato etiqueta="Vence" valor={vence} ultima />
          </dl>
          <Button type="button" aria-disabled="true" tabIndex={-1} className="pointer-events-none">Aceptar invitación</Button>
          <p className="text-sm leading-[22px] text-muted-foreground">Vas a elegir tu propio nombre de usuario y tu contraseña; nadie más la conoce.</p>
        </div>
        <Banda />
        <p className="px-5 py-5 text-xs leading-[18px] text-muted-foreground sm:px-8">El enlace personal se envía únicamente por correo: no se muestra ni se copia desde este panel.</p>
        <Separator />
        <div className="flex items-center gap-4 px-5 py-5 sm:px-8">
          <img src="/landing/unicah-negro.png" alt="Escudo de la UNICAH" width={44} height={44} className="size-11 shrink-0 object-contain dark:hidden" />
          <img src="/landing/unicah-blanco.png" alt="" aria-hidden="true" width={44} height={44} className="hidden size-11 shrink-0 object-contain dark:block" />
          <span aria-hidden="true" className="h-11 w-px shrink-0 bg-border" />
          <p className="text-xs leading-[18px] text-muted-foreground">© {anio} Propiedad de los alumnos de Seminario de Software III Parcial de la UNICAH, Campus DES.</p>
        </div>
      </div>
    </figure>
  )
}
