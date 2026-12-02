import * as React from "react"

import {
  COLOR_PRESETS,
  DEFAULT_MODE,
  DEFAULT_PRESET,
  type ThemeMode,
} from "@/lib/presets"

const STORAGE_KEY = "preferencias-diseno"

type Preferences = { mode: ThemeMode; preset: string }

type ThemeContextValue = Preferences & {
  setMode: (mode: ThemeMode) => void
  setPreset: (preset: string) => void
  reset: () => void
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null)

function loadPreferences(): Preferences {
  const fallback = { mode: DEFAULT_MODE, preset: DEFAULT_PRESET }
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")
    if (!saved) return fallback
    const mode = ["light", "dark", "system"].includes(saved.mode)
      ? saved.mode
      : fallback.mode
    const preset = COLOR_PRESETS.some((p) => p.id === saved.preset)
      ? saved.preset
      : fallback.preset
    return { mode, preset }
  } catch {
    return fallback
  }
}

function applyPreferences({ mode, preset }: Preferences) {
  const dark =
    mode === "dark" ||
    (mode === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)
  const root = document.documentElement
  root.classList.toggle("dark", dark)
  root.dataset.preset = preset
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = React.useState<Preferences>(loadPreferences)

  React.useLayoutEffect(() => {
    applyPreferences(prefs)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))

    if (prefs.mode !== "system") return
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => applyPreferences(prefs)
    media.addEventListener("change", onChange)
    return () => media.removeEventListener("change", onChange)
  }, [prefs])

  const value = React.useMemo<ThemeContextValue>(
    () => ({
      ...prefs,
      setMode: (mode) => setPrefs((p) => ({ ...p, mode })),
      setPreset: (preset) => setPrefs((p) => ({ ...p, preset })),
      reset: () => setPrefs({ mode: DEFAULT_MODE, preset: DEFAULT_PRESET }),
    }),
    [prefs]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const ctx = React.useContext(ThemeContext)
  if (!ctx) throw new Error("useTheme debe usarse dentro de ThemeProvider")
  return ctx
}
