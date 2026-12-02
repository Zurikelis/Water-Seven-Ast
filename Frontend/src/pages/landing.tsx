import {
  LandingFooter,
  LlamadoSection,
  PasosSection,
  PreguntasSection,
} from "@/components/landing/cierre"
import { EquipoSection } from "@/components/landing/equipo"
import { FuncionesSection } from "@/components/landing/funciones"
import { AcercaSection } from "@/components/landing/acerca"
import { HeroSection } from "@/components/landing/hero"
import { ModulosSection } from "@/components/landing/modulos"
import { IntroLogo } from "@/components/intro-logo"
import { LandingNavbar } from "@/components/landing/navbar"

export default function LandingPage() {
  return (
    <div className="min-h-svh overflow-x-clip bg-background">
      <IntroLogo />
      <LandingNavbar />
      <main>
        <HeroSection />
        <AcercaSection />
        <ModulosSection />
        <FuncionesSection />
        <PasosSection />
        <PreguntasSection />
        <EquipoSection />
        <LlamadoSection />
      </main>
      <LandingFooter />
    </div>
  )
}
