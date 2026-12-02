import { LogoWater7 } from "@/components/logo-water7"
import { FondoAuth } from "@/components/fondo-auth"
import { Link } from "react-router"

import { LoginForm } from "@/components/login-form"

export default function LoginPage() {
  return (
    <FondoAuth className="grid lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center gap-2 md:justify-start">
          <Link to="/" className="pointer-events-auto flex items-center gap-2 font-medium">
            <LogoWater7 className="size-6 text-foreground" />
            Water Seven
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="pointer-events-auto w-full max-w-xs">
            <LoginForm />
          </div>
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
