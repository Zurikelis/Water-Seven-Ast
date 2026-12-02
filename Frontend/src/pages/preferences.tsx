import { MonitorIcon, MoonIcon, RotateCcwIcon, SunIcon } from "lucide-react"

import { useTheme } from "@/components/theme-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldContent, FieldLabel, FieldTitle } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { COLOR_PRESETS, type ThemeMode } from "@/lib/presets"

const MODES: { id: ThemeMode; label: string; icon: typeof SunIcon }[] = [
  { id: "light", label: "Claro", icon: SunIcon },
  { id: "dark", label: "Oscuro", icon: MoonIcon },
  { id: "system", label: "Sistema", icon: MonitorIcon },
]

export default function PreferencesPage() {
  const { mode, preset, setMode, setPreset, reset } = useTheme()

  return (
    <div className="flex flex-col gap-6 px-4 lg:px-6">
      <Card>
        <CardHeader>
          <CardTitle>Tema</CardTitle>
          <CardDescription>
            Elige entre tema claro, oscuro o el de tu sistema.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ToggleGroup
            type="single"
            variant="outline"
            value={mode}
            onValueChange={(value) => value && setMode(value as ThemeMode)}
          >
            {MODES.map(({ id, label, icon: Icon }) => (
              <ToggleGroupItem key={id} value={id} className="px-4">
                <Icon /> {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preset de color</CardTitle>
          <CardDescription>
            Carga una paleta; se aplica a botones, gráficos y sidebar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RadioGroup
            value={preset}
            onValueChange={setPreset}
            className="grid grid-cols-2 gap-3 md:grid-cols-4"
          >
            {COLOR_PRESETS.map((p) => (
              <FieldLabel key={p.id} htmlFor={`preset-${p.id}`}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <div className="flex h-10 overflow-hidden rounded-md border">
                      <div className="flex-1" style={{ background: p.swatch.light }} />
                      <div className="flex-1" style={{ background: p.swatch.dark }} />
                    </div>
                    <FieldTitle>{p.name}</FieldTitle>
                  </FieldContent>
                  <RadioGroupItem value={p.id} id={`preset-${p.id}`} />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Vista previa</CardTitle>
          <CardDescription>Así se ven los componentes con tu selección.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button>Primario</Button>
          <Button variant="secondary">Secundario</Button>
          <Button variant="outline">Outline</Button>
          <Badge>Badge</Badge>
          <div className="flex h-8 items-end gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="w-4 rounded-sm"
                style={{ height: `${n * 20}%`, background: `var(--chart-${n})` }}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      <div>
        <Button variant="outline" onClick={reset}>
          <RotateCcwIcon /> Restablecer
        </Button>
      </div>
    </div>
  )
}
