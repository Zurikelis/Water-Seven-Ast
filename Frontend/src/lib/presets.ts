export type ThemeMode = "light" | "dark" | "system"

export type ColorPreset = {
  id: string
  name: string
  /** Color de muestra para la vista previa (claro / oscuro). */
  swatch: { light: string; dark: string }
}

export const COLOR_PRESETS: ColorPreset[] = [
  { id: "blue", name: "Azul", swatch: { light: "oklch(0.546 0.245 262.881)", dark: "oklch(0.623 0.214 259.815)" } },
  { id: "zinc", name: "Zinc", swatch: { light: "oklch(0.21 0.006 285.885)", dark: "oklch(0.92 0.004 286.32)" } },
  { id: "green", name: "Verde", swatch: { light: "oklch(0.627 0.194 149.214)", dark: "oklch(0.723 0.219 149.579)" } },
  { id: "violet", name: "Violeta", swatch: { light: "oklch(0.541 0.281 293.009)", dark: "oklch(0.606 0.25 292.717)" } },
  { id: "orange", name: "Naranja", swatch: { light: "oklch(0.646 0.222 41.116)", dark: "oklch(0.705 0.213 47.604)" } },
  { id: "rose", name: "Rosa", swatch: { light: "oklch(0.586 0.253 17.585)", dark: "oklch(0.645 0.246 16.439)" } },
  { id: "teal", name: "Turquesa", swatch: { light: "oklch(0.6 0.118 184.704)", dark: "oklch(0.704 0.14 182.503)" } },
  { id: "amber", name: "Ámbar", swatch: { light: "oklch(0.666 0.179 58.318)", dark: "oklch(0.769 0.188 70.08)" } },
]

export const DEFAULT_PRESET = "blue"
export const DEFAULT_MODE: ThemeMode = "light"
