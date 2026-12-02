import * as React from "react"
import { CheckIcon, CircleXIcon, EyeIcon, EyeOffIcon } from "lucide-react"

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { FieldDescription } from "@/components/ui/field"

const PasswordStrength = React.lazy(() => import("@/components/password-strength"))

export function PasswordInput({
  id,
  className,
  disabled,
  value,
  showStrength = false,
  confirmationFor,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: Omit<React.ComponentProps<"input">, "type"> & {
  showStrength?: boolean
  confirmationFor?: string
}) {
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  const [visible, setVisible] = React.useState(false)
  const label = visible ? "Ocultar contraseña" : "Mostrar contraseña"
  const password = typeof value === "string" ? value : ""
  const hasConfirmation = confirmationFor !== undefined && password.length > 0
  const matches = hasConfirmation && confirmationFor.length > 0 && password === confirmationFor
  const mismatch = hasConfirmation && !matches
  const strengthId = `${inputId}-strength`
  const confirmationId = `${inputId}-confirmation`
  const descriptionIds = [describedBy, showStrength && strengthId, hasConfirmation && confirmationId].filter(Boolean).join(" ") || undefined

  return (
    <div className="space-y-2">
      <InputGroup className={className}>
        <InputGroupInput
          {...props}
          id={inputId}
          disabled={disabled}
          value={value}
          aria-describedby={descriptionIds}
          aria-invalid={mismatch || invalid}
          type={visible ? "text" : "password"}
        />
        <InputGroupAddon align="inline-end">
          {hasConfirmation && (
            matches
              ? <CheckIcon className="size-4 text-success" aria-hidden="true" />
              : <CircleXIcon className="size-4 text-destructive" aria-hidden="true" />
          )}
          <InputGroupButton
            type="button"
            size="icon-xs"
            disabled={disabled}
            aria-label={label}
            aria-controls={inputId}
            aria-pressed={visible}
            title={label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setVisible((current) => !current)}
          >
            {visible ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {showStrength && (
        <React.Suspense fallback={<FieldDescription id={strengthId}>Preparando indicador de fortaleza…</FieldDescription>}>
          <PasswordStrength password={password} id={strengthId} />
        </React.Suspense>
      )}
      {hasConfirmation && (
        <FieldDescription id={confirmationId} role="status" className={matches ? "text-success" : "text-destructive"}>
          {matches ? "Las contraseñas coinciden." : "Las contraseñas no coinciden."}
        </FieldDescription>
      )}
    </div>
  )
}
