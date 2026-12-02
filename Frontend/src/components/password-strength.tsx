import { cn } from "cn"

import { FieldDescription } from "@/components/ui/field"
import { Progress } from "@/components/ui/progress"
import { getPasswordStrength } from "@/lib/password-strength"

const levelStyles = [
  { text: "text-muted-foreground", bar: "" },
  { text: "text-destructive", bar: "[&_[data-slot=progress-indicator]]:bg-destructive" },
  { text: "text-warning", bar: "[&_[data-slot=progress-indicator]]:bg-warning" },
  { text: "text-success", bar: "[&_[data-slot=progress-indicator]]:bg-success" },
  { text: "text-success", bar: "[&_[data-slot=progress-indicator]]:bg-success" },
]

export default function PasswordStrength({ password, id }: { password: string; id: string }) {
  const strength = getPasswordStrength(password)
  const style = levelStyles[strength.level]

  return (
    <div id={id} className="space-y-1.5">
      <div
        role="meter"
        aria-label="Fortaleza estimada de la contraseña"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={strength.level}
        aria-valuetext={strength.label}
        className="grid grid-cols-4 gap-1"
      >
        {[1, 2, 3, 4].map((segment) => (
          <Progress
            key={segment}
            aria-hidden="true"
            value={segment <= strength.level ? 100 : 0}
            className={cn("h-1.5", style.bar)}
          />
        ))}
      </div>
      <FieldDescription aria-live="polite" className={cn("font-medium", style.text)}>
        {strength.level ? strength.label : "Fortaleza de la contraseña"}
      </FieldDescription>
      <FieldDescription>{strength.hint}</FieldDescription>
    </div>
  )
}
