import { useState } from "react"
import { cn } from "cn"
import { ChevronsUpDownIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

export type OpcionCombobox = { valor: string; etiqueta: string }
export type GrupoCombobox = { titulo?: string; opciones: OpcionCombobox[] }

/** Texto sin acentos ni mayúsculas, para que «accion» encuentre «Acción». */
const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()

/** Combina la lista del filtro: el texto escrito debe aparecer en la etiqueta o en el grupo, sin importar acentos. */
function coincidencia(_valor: string, busqueda: string, palabras?: string[]) {
  const texto = normalizar((palabras ?? []).join(" "))
  return busqueda.trim() === "" || normalizar(busqueda).split(/\s+/).every((parte) => texto.includes(parte)) ? 1 : 0
}

type Props = {
  /** Valor elegido; debe existir entre las opciones. */
  valor: string
  onChange: (valor: string) => void
  grupos: GrupoCombobox[]
  /** Nombre accesible del botón (lo leen lectores de pantalla y las pruebas). */
  etiqueta: string
  placeholderBusqueda?: string
  textoVacio?: string
  className?: string
  /** Para asociar una etiqueta visible (`<label htmlFor>`) con el botón. */
  id?: string
}

/** Lista desplegable con buscador dentro: Popover + Command de shadcn. Sustituye al Select cuando la lista es larga. */
export function ComboboxFiltro({ valor, onChange, grupos, etiqueta, placeholderBusqueda = "Buscar…", textoVacio = "Sin resultados.", className, id }: Props) {
  const [abierto, setAbierto] = useState(false)
  const elegida = grupos.flatMap((g) => g.opciones).find((o) => o.valor === valor)
  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" role="combobox" aria-label={etiqueta} aria-expanded={abierto}
          className={cn("justify-between bg-background font-normal", className)}>
          <span className="truncate">{elegida?.etiqueta ?? valor}</span>
          <ChevronsUpDownIcon aria-hidden className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
        <Command filter={coincidencia}>
          <CommandInput placeholder={placeholderBusqueda} aria-label={`Buscar en ${etiqueta.toLowerCase()}`} />
          <CommandList>
            <CommandEmpty>{textoVacio}</CommandEmpty>
            {grupos.map((grupo, i) => (
              <CommandGroup key={grupo.titulo ?? i} heading={grupo.titulo}>
                {grupo.opciones.map((o) => (
                  <CommandItem key={o.valor} value={o.valor} keywords={[o.etiqueta, grupo.titulo ?? ""]} data-checked={o.valor === valor}
                    onSelect={() => { onChange(o.valor); setAbierto(false) }}>
                    <span className="truncate">{o.etiqueta}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
