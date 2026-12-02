import { Toaster } from "@/components/ui/sonner"
import { useTheme } from "@/components/theme-provider"

/**
 * Notificaciones de la aplicación (sonner, componente de shadcn). Se montan una sola vez; las pantallas usan `avisar`
 * (`@/lib/avisar`). Siguen el tema de la aplicación (claro, oscuro o el del sistema) y sus colores salen de los tokens
 * del tema; sonner ya las muestra por encima de diálogos y paneles.
 */
export function Notificaciones() {
  const { mode } = useTheme()
  return <Toaster position="top-center" richColors closeButton theme={mode} />
}
