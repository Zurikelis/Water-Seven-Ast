import { MenuIcon, MoonIcon, SunIcon, XIcon } from "lucide-react"
import * as React from "react"
import { LogoWater7 } from "@/components/logo-water7"
import { Link, useLocation } from "react-router"

import { useAuth } from "@/components/auth-provider"
import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

const ENLACES = [
  { nombre: "Inicio", href: "#inicio" },
  { nombre: "Acerca de", href: "#acerca" },
  { nombre: "Funciones", href: "#funciones" },
  { nombre: "Primeros pasos", href: "#pasos" },
  { nombre: "Preguntas", href: "#preguntas" },
  { nombre: "Equipo", href: "#equipo" },
]

function ThemeToggle() {
  const { mode, setMode } = useTheme()
  const dark =
    mode === "dark" ||
    (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)
  return (
    <Button
      variant="ghost"
      size="icon"
      className="rounded-full"
      onClick={() => setMode(dark ? "light" : "dark")}
    >
      {dark ? <SunIcon /> : <MoonIcon />}
      <span className="sr-only">Cambiar tema</span>
    </Button>
  )
}

/**
 * Acceso del navbar según la sesión: mientras se restaura (la cookie de la sesión se consulta al abrir la página) se reserva el
 * espacio; con sesión abierta ofrece entrar al panel y dice de quién es la sesión; sin sesión, iniciar sesión o crear cuenta.
 */
function AccesoSesion({ esAcerca }: { esAcerca: boolean }) {
  const auth = useAuth()
  if (auth.loading) {
    return <div role="status" aria-label="Comprobando la sesión" aria-busy="true" className="flex items-center gap-2"><Skeleton className="h-8 w-28 rounded-full" /><Skeleton className="h-8 w-24 rounded-full" /></div>
  }
  if (auth.session) {
    return (
      <>
        <span className="hidden max-w-44 truncate text-sm text-muted-foreground xl:inline" title={auth.session.user.name}>Sesión de {auth.session.user.name}</span>
        <Button size="sm" className="rounded-full px-3" asChild>
          <Link to="/juntas">Ingresar al panel</Link>
        </Button>
      </>
    )
  }
  return (
    <>
      <Button variant="outline" size="sm" className="rounded-full px-3 text-foreground" asChild>
        <Link to="/login">Iniciar sesión</Link>
      </Button>
      {!esAcerca && <Button size="sm" className="rounded-full px-3" asChild>
        <Link to="/registro">Crear cuenta</Link>
      </Button>}
    </>
  )
}

export function LandingNavbar() {
  const { pathname, hash } = useLocation()
  const esAcerca = pathname === "/acerca"
  const [abierto, setAbierto] = React.useState(false)
  const [scrolled, setScrolled] = React.useState(false)

  React.useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "instant" })
    else window.scrollTo({ top: 0, behavior: "instant" })
  }, [pathname, hash])

  function destino(href: string) {
    if (!esAcerca) return href
    return href === "#acerca" ? "/acerca" : `/${href}`
  }

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 50)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <nav className="fixed z-30 w-full px-2" aria-label="Principal">
      <div
        className={cn(
          "mx-auto mt-2 w-full border border-transparent px-6 transition-[max-width,padding,border-radius,border-color,background-color] duration-300 motion-reduce:transition-none xl:px-12",
          scrolled ? "max-w-6xl rounded-full border-border bg-background/90 xl:px-6" : "max-w-[96rem]"
        )}
      >
        <div className={cn(
          "relative flex flex-wrap items-center justify-between gap-6 py-2 transition-[padding] duration-300 motion-reduce:transition-none xl:gap-4",
          scrolled ? "xl:py-2.5" : "xl:py-4"
        )}>
          <div className="flex w-full items-center justify-between xl:w-auto">
            <Link to="/" aria-label="Inicio" className="flex items-center gap-2">
              <LogoWater7 className="size-8 text-foreground" />
              <span className="text-lg font-semibold">Water Seven</span>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setAbierto((v) => !v)}
              aria-label={abierto ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={abierto}
              aria-controls="landing-menu"
              className="-mr-2 xl:hidden"
            >
              {abierto ? <XIcon /> : <MenuIcon />}
            </Button>
          </div>

          <ul className="hidden items-center gap-6 text-sm xl:flex">
            {ENLACES.map((e) => (
              <li key={e.href}>
                <Link to={destino(e.href)} aria-current={esAcerca && e.href === "#acerca" ? "page" : undefined} className="text-base text-foreground transition-opacity duration-150 hover:opacity-80">
                  {e.nombre}
                </Link>
              </li>
            ))}
          </ul>

          <div
            id="landing-menu"
            className={cn(
              "mb-2 w-full flex-col gap-6 rounded-3xl border bg-background p-6 shadow-2xl shadow-zinc-300/20 xl:m-0 xl:flex xl:w-fit xl:flex-row xl:items-center xl:gap-3 xl:border-transparent xl:bg-transparent xl:p-0 xl:shadow-none dark:shadow-none",
              abierto ? "flex" : "hidden"
            )}
          >
            <ul className="flex flex-col gap-4 xl:hidden">
              {ENLACES.map((e) => (
                <li key={e.href}>
                  <Link
                    to={destino(e.href)}
                    aria-current={esAcerca && e.href === "#acerca" ? "page" : undefined}
                    onClick={() => setAbierto(false)}
                    className="block text-muted-foreground hover:text-foreground"
                  >
                    {e.nombre}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <AccesoSesion esAcerca={esAcerca} />
            </div>
          </div>
        </div>
      </div>
    </nav>
  )
}
