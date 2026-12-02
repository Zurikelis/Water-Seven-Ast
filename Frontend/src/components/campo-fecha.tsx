import * as React from "react"
import { es } from "date-fns/locale"
import { CalendarIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { hoyLocal } from "@/lib/operaciones-api"

export const FECHA_MINIMA = "1900-01-01"
export const FECHA_MAXIMA = "2100-12-31"

const aFecha = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number)
  return new Date(a!, m! - 1, d)
}
const aIso = (fecha: Date) => `${String(fecha.getFullYear()).padStart(4, "0")}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`
const mostrar = (iso: string) => (iso ? iso.split("-").reverse().join("/") : "")
const larga = (iso: string) => new Intl.DateTimeFormat("es-HN", { day: "numeric", month: "long", year: "numeric" }).format(aFecha(iso))

/** Convierte lo escrito («25/12/1980», «25-12-1980» o «1980-12-25») en una fecha ISO real, o null si no lo es. */
function leer(texto: string): string | null {
  const t = texto.trim()
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t)
  const civil = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(t)
  const [a, m, d] = iso ? [iso[1], iso[2], iso[3]] : civil ? [civil[3], civil[2], civil[1]] : []
  if (!a || !m || !d) return null
  const fecha = new Date(Number(a), Number(m) - 1, Number(d))
  const resultado = aIso(fecha)
  return resultado === `${a}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` ? resultado : null
}

type Limites = { min: string; max: string }
const errorDeRango = (iso: string, { min, max }: Limites): string | null => {
  if (iso < min) return `La fecha no puede ser anterior al ${larga(min)}.`
  if (iso > max) return max === hoyLocal() ? "La fecha no puede ser futura." : `La fecha no puede ser posterior al ${larga(max)}.`
  return null
}

/**
 * Campo de fecha con selector visual (calendario con meses y años) y escritura libre. Limita el rango y avisa al instante:
 * los días fuera de rango no se pueden elegir y lo escrito fuera de rango marca el campo con el motivo, sin esperar a guardar.
 * `value` y `onChange` usan siempre fechas ISO (AAAA-MM-DD); una fecha escrita no válida o fuera de rango entrega «».
 * `onErrorChange` avisa si el campo tiene un error, para que un formulario con fecha opcional no guarde en silencio sin ella.
 */
export function CampoFecha({ id, value, onChange, min = FECHA_MINIMA, max = FECHA_MAXIMA, required, disabled, className, onErrorChange, "aria-invalid": invalidoExterno }: {
  id: string
  value: string
  onChange: (iso: string) => void
  min?: string
  max?: string
  required?: boolean
  disabled?: boolean
  className?: string
  onErrorChange?: (hayError: boolean) => void
  "aria-invalid"?: boolean
}) {
  const limites: Limites = { min, max }
  const [borrador, setBorrador] = React.useState<string | null>(null)
  const [tocado, setTocado] = React.useState(false)
  const [abierto, setAbierto] = React.useState(false)
  const entrada = React.useRef<HTMLInputElement>(null)

  const valorDe = (texto: string) => { const iso = leer(texto); return iso && !errorDeRango(iso, limites) ? iso : "" }
  // Se muestra lo que la persona escribe mientras siga siendo coherente con el valor; si el valor cambia desde fuera, manda el valor.
  const usaBorrador = borrador !== null && valorDe(borrador) === value
  const texto = usaBorrador ? borrador : mostrar(value)

  const error = ((): string | null => {
    if (usaBorrador && texto.trim() !== "") {
      const iso = leer(texto)
      if (iso) return errorDeRango(iso, limites)
      return tocado ? "Escribe la fecha como día/mes/año, por ejemplo 25/12/1980." : null
    }
    return value !== "" ? errorDeRango(value, limites) : null
  })()

  React.useEffect(() => { entrada.current?.setCustomValidity(error ?? "") }, [error])

  const hayError = (t: string) => t.trim() !== "" && (leer(t) === null || errorDeRango(leer(t)!, limites) !== null)
  const elegido = value && !errorDeRango(value, limites) ? aFecha(value) : undefined
  const hoy = hoyLocal()
  const mesInicial = elegido ?? aFecha(hoy < min ? min : hoy > max ? max : hoy)

  return (
    <div className={className}>
      <InputGroup>
        <InputGroupInput
          ref={entrada}
          id={id}
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          maxLength={10}
          required={required}
          disabled={disabled}
          value={texto}
          aria-invalid={error !== null || invalidoExterno ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => {
            const t = e.target.value
            // Una fecha completa pegada o escrita como AAAA-MM-DD se muestra enseguida como día/mes/año.
            const completa = leer(t)
            setBorrador(completa && /^\d{4}-/.test(t.trim()) ? mostrar(completa) : t)
            onChange(valorDe(t))
            onErrorChange?.(hayError(t))
          }}
          onBlur={() => {
            setTocado(true)
            if (borrador !== null && borrador.trim() === "") setBorrador(null)
            if (borrador !== null) onErrorChange?.(hayError(borrador))
          }}
        />
        <InputGroupAddon align="inline-end">
          <Popover modal open={abierto} onOpenChange={setAbierto}>
            <PopoverTrigger asChild>
              <InputGroupButton variant="ghost" size="icon-xs" aria-label="Abrir calendario" disabled={disabled}>
                <CalendarIcon />
              </InputGroupButton>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="end">
              <SelectorDeDia
                elegido={elegido}
                mesInicial={mesInicial}
                min={min}
                max={max}
                onElegir={(dia) => {
                  setBorrador(null)
                  setTocado(false)
                  onChange(aIso(dia))
                  onErrorChange?.(false)
                  setAbierto(false)
                  entrada.current?.focus()
                }}
              />
            </PopoverContent>
          </Popover>
        </InputGroupAddon>
      </InputGroup>
      {error && <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-destructive">{error}</p>}
    </div>
  )
}

const NOMBRES_MES = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat("es-HN", { month: "long" }).format(new Date(2000, i, 1)))
const AÑOS_POR_PAGINA = 12

/**
 * Calendario con elección de mes y año sin listas nativas: tocar el mes o el año cambia la vista a una rejilla dentro del
 * mismo recuadro. (Las listas nativas se cerraban al abrirse dentro de un drawer y no dejaban elegir ni navegar.)
 */
function SelectorDeDia({ elegido, mesInicial, min, max, onElegir }: {
  elegido: Date | undefined
  mesInicial: Date
  min: string
  max: string
  onElegir: (dia: Date) => void
}) {
  const [vista, setVista] = React.useState<"dias" | "meses" | "anios">("dias")
  const [visible, setVisible] = React.useState(() => new Date(mesInicial.getFullYear(), mesInicial.getMonth(), 1))
  const anioMin = aFecha(min).getFullYear()
  const anioMax = aFecha(max).getFullYear()
  const [inicioAnios, setInicioAnios] = React.useState(() => Math.max(anioMin, Math.min(visible.getFullYear() - 4, anioMax - AÑOS_POR_PAGINA + 1)))
  const mes = visible.getMonth()
  const anio = visible.getFullYear()
  const mesDe = (a: number, m: number) => new Date(a, m, 1)
  const fueraDeRango = (a: number, m: number) => mesDe(a, m) > aFecha(max) || new Date(a, m + 1, 0) < aFecha(min)

  const retroceder = () => vista === "dias" ? setVisible(mesDe(anio, mes - 1)) : vista === "meses" ? setVisible(mesDe(anio - 1, mes)) : setInicioAnios((i) => Math.max(anioMin, i - AÑOS_POR_PAGINA))
  const avanzar = () => vista === "dias" ? setVisible(mesDe(anio, mes + 1)) : vista === "meses" ? setVisible(mesDe(anio + 1, mes)) : setInicioAnios((i) => Math.min(Math.max(anioMin, anioMax - AÑOS_POR_PAGINA + 1), i + AÑOS_POR_PAGINA))
  const sinAtras = vista === "dias" ? fueraDeRango(anio, mes - 1) : vista === "meses" ? anio - 1 < anioMin : inicioAnios <= anioMin
  const sinAdelante = vista === "dias" ? fueraDeRango(anio, mes + 1) : vista === "meses" ? anio + 1 > anioMax : inicioAnios + AÑOS_POR_PAGINA > anioMax
  const etiquetaAtras = vista === "dias" ? "Mes anterior" : vista === "meses" ? "Año anterior" : "Años anteriores"
  const etiquetaAdelante = vista === "dias" ? "Mes siguiente" : vista === "meses" ? "Año siguiente" : "Años siguientes"

  return (
    <div className="w-[15.5rem]">
      <div className="flex items-center justify-between gap-1 px-2 pt-2">
        <Button type="button" variant="ghost" size="icon-sm" aria-label={etiquetaAtras} disabled={sinAtras} onClick={retroceder}><ChevronLeftIcon /></Button>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" className="capitalize" aria-label="Elegir mes" aria-expanded={vista === "meses"} onClick={() => setVista((v) => (v === "meses" ? "dias" : "meses"))}>
            {NOMBRES_MES[mes]} <ChevronDownIcon />
          </Button>
          <Button type="button" variant="ghost" size="sm" aria-label="Elegir año" aria-expanded={vista === "anios"} onClick={() => { setInicioAnios(Math.max(anioMin, Math.min(anio - 4, anioMax - AÑOS_POR_PAGINA + 1))); setVista((v) => (v === "anios" ? "dias" : "anios")) }}>
            {anio} <ChevronDownIcon />
          </Button>
        </div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={etiquetaAdelante} disabled={sinAdelante} onClick={avanzar}><ChevronRightIcon /></Button>
      </div>
      {vista === "dias" && (
        <Calendar
          mode="single"
          locale={es}
          selected={elegido}
          month={visible}
          onMonthChange={setVisible}
          hideNavigation
          components={{ MonthCaption: () => <></> }}
          startMonth={aFecha(min)}
          endMonth={aFecha(max)}
          disabled={[{ before: aFecha(min) }, { after: aFecha(max) }]}
          onSelect={(dia) => { if (dia) onElegir(dia) }}
        />
      )}
      {vista === "meses" && (
        <div role="group" aria-label="Meses" className="grid grid-cols-3 gap-1 p-2">
          {NOMBRES_MES.map((nombre, i) => (
            <Button key={nombre} type="button" variant={i === mes ? "default" : "ghost"} size="sm" className="capitalize" disabled={fueraDeRango(anio, i)}
              onClick={() => { setVisible(mesDe(anio, i)); setVista("dias") }}>{nombre.slice(0, 3)}</Button>
          ))}
        </div>
      )}
      {vista === "anios" && (
        <div role="group" aria-label="Años" className="grid grid-cols-3 gap-1 p-2">
          {Array.from({ length: AÑOS_POR_PAGINA }, (_, i) => inicioAnios + i).filter((a) => a <= anioMax).map((a) => (
            <Button key={a} type="button" variant={a === anio ? "default" : "ghost"} size="sm" className="tabular-nums"
              onClick={() => { setVisible(mesDe(a, Math.min(mes, a === anioMax ? aFecha(max).getMonth() : 11))); setVista("meses") }}>{a}</Button>
          ))}
        </div>
      )}
    </div>
  )
}
