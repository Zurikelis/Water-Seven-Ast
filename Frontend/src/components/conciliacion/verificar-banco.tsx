import * as React from "react"
import { Link } from "react-router"
import { CheckCircle2Icon, DownloadIcon, ExternalLinkIcon, FileUpIcon, SparklesIcon, XIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { avisarError, avisarExito } from "@/lib/avisar"
import { moneda } from "@/lib/catalogos"
import {
  COBROS_BANCO_EJEMPLO, GEMINI_URL, LIMITES, VERIFICACION_EJEMPLO, construirPrompt, descargarPlantilla, opcionesDeCuadre, validarArchivos, type FilaVerificacion, type Resultado,
} from "@/lib/conciliacion-extracto"

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

/** Ventana «Generar plantilla con IA»: explica qué se hace con los datos, recibe los documentos del banco y manda a Gemini con el prompt listo. */
function GenerarPlantillaIA({ periodo, cuentas, abierto, onAbierto }: { periodo: string; cuentas: string[]; abierto: boolean; onAbierto: (v: boolean) => void }) {
  const [archivos, setArchivos] = React.useState<File[]>([])
  const [problemas, setProblemas] = React.useState<string[]>([])
  const [enviado, setEnviado] = React.useState(false)
  const entrada = React.useRef<HTMLInputElement>(null)

  const agregar = (lista: FileList | null) => {
    if (!lista) return
    const { aceptados, rechazados } = validarArchivos(archivos, Array.from(lista))
    setArchivos((a) => [...a, ...aceptados])
    setProblemas(rechazados)
    setEnviado(false)
    if (entrada.current) entrada.current.value = ""
  }

  const ir = async () => {
    const prompt = construirPrompt(periodo, archivos.map((f) => f.name), cuentas)
    descargarPlantilla(periodo)
    let copiado = true
    try { await navigator.clipboard.writeText(prompt) } catch { copiado = false }
    if (!copiado) avisarError("No pudimos copiar el texto", "Tu navegador bloqueó el portapapeles. Permite el acceso e inténtalo otra vez.")
    else avisarExito("Copiamos las instrucciones y descargamos la plantilla")
    setEnviado(copiado)
    if (copiado) window.open(GEMINI_URL, "_blank", "noopener,noreferrer")
  }

  return (
    <Dialog open={abierto} onOpenChange={(v) => { onAbierto(v); if (!v) setEnviado(false) }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Generar plantilla con IA</DialogTitle>
          <DialogDescription>Compara los cobros verificados de {periodo} con lo que dice tu banco, sin que tengas que digitar nada.</DialogDescription>
        </DialogHeader>

        <section aria-labelledby="que-hace" className="flex flex-col gap-2">
          <h3 id="que-hace" className="text-sm font-semibold">Qué se hace con tus datos</h3>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Descargamos una <strong className="font-medium text-foreground">plantilla</strong> con los {COBROS_BANCO_EJEMPLO.length} cobros verificados de tus cuentas bancarias: recibo, fecha, número de comprobante y monto. <strong className="font-medium text-foreground">No lleva nombres ni DNI</strong>.</li>
            <li>Copiamos unas <strong className="font-medium text-foreground">instrucciones</strong> para que Gemini lea tus documentos del banco y complete la plantilla.</li>
            <li>Gemini compara <strong className="font-medium text-foreground">solo por el número de comprobante</strong> (no por el ID del cobro) contra el voucher o número de depósito del banco, y marca cada fila: coincide, monto distinto o no aparece.</li>
            <li>Guardas el resultado como archivo CSV y lo subes en este paso. Los cálculos finales los hace la base de datos, no la IA.</li>
          </ol>
        </section>

        <section aria-labelledby="subir" className="flex flex-col gap-2">
          <h3 id="subir" className="text-sm font-semibold">Tus documentos del banco</h3>
          <p className="text-sm text-muted-foreground">Fotos de vouchers o boletas, PDF del extracto o Excel. Hasta {LIMITES.archivos - 1} archivos de {LIMITES.megasPorArchivo} MB como máximo cada uno.</p>
          <input ref={entrada} id="docs-banco" type="file" multiple accept={LIMITES.tiposAceptados} className="sr-only" onChange={(e) => agregar(e.target.files)} />
          <Button type="button" variant="outline" className="w-fit" onClick={() => entrada.current?.click()}><FileUpIcon /> Elegir archivos</Button>
          {problemas.length > 0 && <ul role="alert" className="space-y-1 text-sm text-destructive">{problemas.map((p) => <li key={p}>{p}</li>)}</ul>}
          {archivos.length > 0 && (
            <ul className="divide-y border-y text-sm" aria-label="Archivos elegidos">
              {archivos.map((f) => (
                <li key={f.name + f.size} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1 truncate">{f.name}</span><span className="tabular-nums text-muted-foreground">{kb(f.size)}</span>
                  <Button type="button" size="icon-sm" variant="ghost" aria-label={`Quitar ${f.name}`} onClick={() => setArchivos((a) => a.filter((x) => x !== f))}><XIcon /></Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {enviado && (
          <section role="status" aria-labelledby="pasos-gemini" className="flex flex-col gap-2 rounded-lg border px-3 py-3">
            <h3 id="pasos-gemini" className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2Icon className="size-4 text-success" aria-hidden="true" />Ya estás casi: abrimos Gemini en otra pestaña</h3>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li><strong className="font-medium text-foreground">Pega</strong> las instrucciones en el cuadro de texto (ya están copiadas).</li>
              <li><strong className="font-medium text-foreground">Adjunta</strong> con el clip la plantilla que se descargó{archivos.length > 0 ? ` y tus ${archivos.length} ${archivos.length === 1 ? "archivo" : "archivos"} del banco` : " y tus documentos del banco"}.</li>
              <li>Envía el mensaje, guarda el CSV que te devuelva y súbelo aquí, en el paso «Extracto del banco».</li>
            </ol>
          </section>
        )}

        <p className="text-xs text-muted-foreground">Por seguridad, ningún sitio puede adjuntar archivos por ti en Gemini: por eso el paso 2 lo haces tú con un clic. Revisa siempre el resultado antes de subirlo; la IA puede equivocarse con fotos borrosas.</p>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button type="button" variant="outline" onClick={() => descargarPlantilla(periodo)}><DownloadIcon /> Solo descargar la plantilla</Button>
          <Button type="button" onClick={ir}><SparklesIcon /> Ir a generar <ExternalLinkIcon /></Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const VARIANTE: Record<Resultado, "outline" | "secondary" | "destructive"> = { Coincide: "outline", "Monto distinto": "destructive", "No aparece en el banco": "destructive", "Solo en el banco": "secondary" }
const ORDEN: Resultado[] = ["Coincide", "Monto distinto", "No aparece en el banco", "Solo en el banco"]
const clave = (f: FilaVerificacion) => `${f.cuenta}|${f.comprobante}`
const dinero = (n: number | null) => (n === null ? "—" : moneda(n))
const TITULO_CIFRA: Record<Resultado, string> = {
  Coincide: "Coinciden",
  "Monto distinto": "Con monto distinto",
  "No aparece en el banco": "No aparecen en el banco (solo en el sistema)",
  "Solo en el banco": "Solo en el banco (no están en el sistema)",
}

/** Resultado de la comparación de una cuenta: cifras y cómo cuadrar cada diferencia. */
function ResultadoCuenta({ filas, decisiones, onDecidir }: { filas: FilaVerificacion[]; decisiones: Record<string, string>; onDecidir: (f: FilaVerificacion, v: string) => void }) {
  const cuenta = (r: Resultado) => filas.filter((f) => f.resultado === r).length
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid divide-y border-y sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {ORDEN.map((r) => (
          <div key={r} className="flex flex-col gap-1 py-3 sm:px-4 sm:first:pl-0"><dt className="text-xs text-muted-foreground">{TITULO_CIFRA[r]}</dt><dd className="text-xl font-semibold tabular-nums">{cuenta(r)}</dd></div>
        ))}
      </dl>
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader><TableRow><TableHead>Comprobante</TableHead><TableHead>Concepto</TableHead><TableHead className="text-right">En el sistema</TableHead><TableHead className="text-right">En el banco</TableHead><TableHead>Resultado</TableHead><TableHead className="min-w-72">Cómo cuadrarlo</TableHead></TableRow></TableHeader>
          <TableBody>
            {ORDEN.flatMap((r) => filas.filter((f) => f.resultado === r)).map((f) => {
              const opciones = opcionesDeCuadre(f)
              const elegida = decisiones[clave(f)]
              const opcion = opciones.find((o) => o.valor === elegida)
              return (
                <TableRow key={clave(f)}>
                  <TableCell className="tabular-nums">{f.comprobante}{f.recibo !== "—" && <span className="block text-xs text-muted-foreground">{f.recibo}</span>}</TableCell>
                  <TableCell>{f.concepto}</TableCell>
                  <TableCell className="text-right tabular-nums">{dinero(f.sistema)}</TableCell>
                  <TableCell className="text-right tabular-nums">{dinero(f.banco)}</TableCell>
                  <TableCell><Badge variant={VARIANTE[f.resultado]}>{f.resultado}</Badge></TableCell>
                  <TableCell>
                    {opciones.length === 0 ? <span className="text-xs text-muted-foreground">No necesita nada</span> : (
                      <div className="flex flex-col gap-1.5">
                        <Select value={elegida ?? ""} onValueChange={(v) => onDecidir(f, v)}>
                          <SelectTrigger aria-label={`Cómo cuadrar ${f.comprobante}`} className="w-full bg-background"><SelectValue placeholder="Elige una opción" /></SelectTrigger>
                          <SelectContent>{opciones.map((o) => <SelectItem key={o.valor} value={o.valor}>{o.etiqueta}</SelectItem>)}</SelectContent>
                        </Select>
                        {opcion?.enlace && <Button asChild size="sm" variant="outline" className="w-fit"><Link to={opcion.enlace} target="_blank">Ir a hacerlo <ExternalLinkIcon /></Link></Button>}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

/** Paso opcional: verificar los cobros contra el extracto de cada cuenta bancaria. */
export function PasoVerificarBanco({ periodo, cuentas }: { periodo: string; cuentas: string[] }) {
  const [abierto, setAbierto] = React.useState(false)
  const [archivo, setArchivo] = React.useState<string | null>(null)
  const [decisiones, setDecisiones] = React.useState<Record<string, string>>({})
  const entrada = React.useRef<HTMLInputElement>(null)
  const nombres = cuentas.map((c) => c.replace(/ \(•••• \d+\)$/, ""))
  const filas = VERIFICACION_EJEMPLO.filas.filter((f) => nombres.includes(f.cuenta))
  const porCuadrar = filas.filter((f) => opcionesDeCuadre(f).length > 0)
  const cuadradas = porCuadrar.filter((f) => decisiones[clave(f)]).length
  const decidir = (f: FilaVerificacion, v: string) => setDecisiones((d) => ({ ...d, [clave(f)]: v }))
  const pendientes = (c: string) => porCuadrar.filter((f) => f.cuenta === c && !decisiones[clave(f)]).length

  return (
    <>
      <header>
        <h2 className="text-lg font-semibold">Extracto del banco <Badge variant="outline" className="ml-1 align-middle">Opcional</Badge></h2>
        <p className="text-sm text-muted-foreground">Si tienes cuentas bancarias, compara tus cobros con el extracto o los vouchers de cada una. No es obligatorio, pero da más confianza en los datos. Puedes saltarte este paso.</p>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={() => setAbierto(true)}><SparklesIcon /> Generar plantilla con IA</Button>
        <input ref={entrada} id="plantilla-completa" type="file" accept=".csv,.xlsx" className="sr-only" aria-label="Subir la plantilla completada" onChange={(e) => { if (e.target.files?.length) { setArchivo(e.target.files[0]!.name); setDecisiones({}) } }} />
        <Button type="button" variant="outline" onClick={() => entrada.current?.click()}><FileUpIcon /> Subir plantilla completada</Button>
        <Button type="button" variant="ghost" onClick={() => descargarPlantilla(periodo)}><DownloadIcon /> Descargar plantilla vacía</Button>
      </div>
      {archivo ? (
        <section aria-labelledby="res-banco" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="res-banco" className="text-sm font-semibold">Resultado de {archivo} (ejemplo)</h3>
            <p className="text-sm text-muted-foreground" aria-live="polite">{porCuadrar.length === 0 ? "Todo coincide con el banco." : `${cuadradas} de ${porCuadrar.length} diferencias con una decisión.`}</p>
          </div>
          {nombres.length > 1 ? (
            <Tabs defaultValue={nombres[0]} className="gap-4">
              <TabsList className="h-auto flex-wrap">
                {nombres.map((n) => <TabsTrigger key={n} value={n}>{n}{pendientes(n) > 0 && <Badge variant="destructive" className="ml-1.5">{pendientes(n)}</Badge>}</TabsTrigger>)}
              </TabsList>
              {nombres.map((n) => <TabsContent key={n} value={n}><ResultadoCuenta filas={filas.filter((f) => f.cuenta === n)} decisiones={decisiones} onDecidir={decidir} /></TabsContent>)}
            </Tabs>
          ) : <ResultadoCuenta filas={filas} decisiones={decisiones} onDecidir={decidir} />}
          <p className="text-xs text-muted-foreground">Las diferencias no impiden conciliar. Lo que decidas queda guardado junto a la conciliación; lo que requiere un cambio (registrar un cobro, anular un pago) se hace en su pantalla y aquí solo se anota.</p>
        </section>
      ) : <p className="text-sm text-muted-foreground">Cuando subas la plantilla completada verás aquí, cuenta por cuenta, qué cobros coinciden con el banco, cuáles solo están en el banco y cuáles no aparecen, con opciones para cuadrarlos.</p>}
      <GenerarPlantillaIA periodo={periodo} cuentas={cuentas} abierto={abierto} onAbierto={setAbierto} />
    </>
  )
}
