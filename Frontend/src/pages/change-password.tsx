import { FondoAuth } from "@/components/fondo-auth"
import { ChangePasswordForm } from "@/components/change-password-form"

export default function ChangePasswordPage() {
  return (
    <FondoAuth className="flex flex-col items-center justify-center gap-6 p-6 md:p-10">
      <div className="pointer-events-auto w-full max-w-sm">
        <ChangePasswordForm />
      </div>
    </FondoAuth>
  )
}
