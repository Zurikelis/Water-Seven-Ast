import * as React from "react"
import { CheckIcon } from "lucide-react"

import { Buscador } from "@/components/cobros/bloques"
import { EstadoModulo } from "@/components/modulo-estado"
import { Badge } from "@/components/ui/badge"
import { useDebounced } from "@/hooks/use-debounced"
import { useModuloJunta } from "@/hooks/use-modulo"
import { conexionesCobroSchema, type ConexionCobro } from "@/lib/modulos/contratos"
import { ETIQUETA_ESTADO_CONEXION, VARIANTE_ESTADO_CONEXION } from "@/lib/modulos/etiquetas"
import { lempiras } from "@/lib/modulos/formato"

/** Busca conexiones por código, nombre o DNI y permite elegir una. Los resultados son filas separadas por líneas. */
export function BuscadorConexion({ elegida, onElegir, enfocar = false, inicial = "", elegirUnica = false }: {
  elegida: ConexionCobro | null
  onElegir: (conexion: ConexionCobro) => void
  enfocar?: boolean
  /** Texto con el que arranca la búsqueda (por ejemplo, el código que llega desde la ficha de una conexión). */
  inicial?: string
  /** Si la búsqueda inicial coincide con una sola conexión, la elige sola (un clic menos al llegar desde la ficha). */
  elegirUnica?: boolean
}) {
  const [texto, setTexto] = React.useState(inicial)
  const q = useDebounced(texto.trim(), 300)
  const resultados = useModuloJunta({
    permiso: "cobros.ver", sub: "/cobros/conexiones", consulta: { q: q || undefined, limit: 8 },
    schema: conexionesCobroSchema,
  })
  // Solo para la búsqueda inicial: lo que se escriba después no elige nada por su cuenta.
  const yaElegida = React.useRef(false)
  React.useEffect(() => {
    if (!elegirUnica || yaElegida.current || !resultados.data || q !== inicial.trim()) return
    yaElegida.current = true
    if (resultados.data.length === 1) onElegir(resultados.data[0]!)
  }, [elegirUnica, resultados.data, q, inicial, onElegir])
  return (
    <div className="flex flex-col gap-2">
      <Buscador etiqueta="Buscar conexión o abonado" placeholder="Código, nombre o DNI del abonado…" valor={texto} onCambio={setTexto} enfocar={enfocar} className="h-11 sm:max-w-xl" />
      <EstadoModulo origen={resultados.origen} error={resultados.error} nombre="las conexiones" onReintentar={resultados.reload}>
        {resultados.data && resultados.data.length === 0 && <p className="py-2 text-sm text-muted-foreground">Ninguna conexión coincide con la búsqueda.</p>}
        <ul className="divide-y border-y" aria-label="Resultados de la búsqueda">
          {resultados.data?.map((c) => {
            const activa = elegida?.conexionId === c.conexionId
            return (
              <li key={c.conexionId}>
                <button
                  type="button" aria-pressed={activa} onClick={() => onElegir(c)}
                  className={`flex w-full items-center justify-between gap-3 px-2 py-3 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset ${activa ? "bg-muted/60" : ""}`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${activa ? "border-primary bg-primary text-primary-foreground" : "text-transparent"}`} aria-hidden="true"><CheckIcon className="size-3" /></span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{c.abonadoNombre}</span>
                      <span className="truncate text-xs text-muted-foreground">{c.codigo} · {c.direccion}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <Badge variant={VARIANTE_ESTADO_CONEXION[c.estado]}>{ETIQUETA_ESTADO_CONEXION[c.estado]}</Badge>
                    {c.mesesAdeudados > 0 && <span className="text-xs text-destructive">Debe {lempiras(c.deudaTotal)}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </EstadoModulo>
    </div>
  )
}
