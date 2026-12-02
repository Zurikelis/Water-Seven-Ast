import * as React from "react"
import { DownloadIcon, Share2Icon } from "lucide-react"

import { DialogoCompartir } from "@/components/cobros/dialogo-compartir"
import { Button } from "@/components/ui/button"
import { avisarError, avisarExito } from "@/lib/avisar"
import { nombreArchivoRecibo, puedeCompartirArchivos, reciboAPng, textoParaCompartir, type ModeloRecibo } from "@/lib/recibo"

/**
 * Descargar o compartir el recibo como imagen PNG.
 * - Donde el navegador puede compartir archivos (teléfonos y tabletas, Safari, y Chrome o Edge en Windows y Mac): abre directamente la
 *   hoja del sistema, con la imagen adjunta, sin pegar nada.
 * - Donde no (Firefox y Brave de escritorio, Linux): un diálogo con WhatsApp, Telegram, Gmail, Correo y «Copiar solo la imagen».
 */
export function AccionesRecibo({ modelo }: { modelo: ModeloRecibo }) {
  const [trabajando, setTrabajando] = React.useState<"descargar" | "compartir" | null>(null)
  const [nativo] = React.useState(puedeCompartirArchivos)
  const [dialogo, setDialogo] = React.useState(false)

  async function descargar() {
    setTrabajando("descargar")
    try {
      const png = await reciboAPng(modelo)
      const url = URL.createObjectURL(png)
      const enlace = document.createElement("a")
      enlace.href = url
      enlace.download = nombreArchivoRecibo(modelo)
      document.body.append(enlace)
      enlace.click()
      enlace.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
      avisarExito("Recibo descargado")
    } catch (razon) {
      avisarError("No se pudo descargar el recibo", razon)
    } finally {
      setTrabajando(null)
    }
  }

  async function compartirNativo() {
    setTrabajando("compartir")
    try {
      const png = await reciboAPng(modelo)
      const archivo = new File([png], nombreArchivoRecibo(modelo), { type: "image/png" })
      await navigator.share({ files: [archivo], title: `Recibo ${modelo.numero}`, text: textoParaCompartir(modelo) })
    } catch (razon) {
      // Cerrar la hoja de compartir no es un error.
      if (!(razon instanceof DOMException && razon.name === "AbortError")) avisarError("No se pudo compartir el recibo", razon)
    } finally {
      setTrabajando(null)
    }
  }

  const ocupado = trabajando !== null
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" disabled={ocupado} onClick={() => void descargar()}>
        <DownloadIcon /> {trabajando === "descargar" ? "Generando…" : "Descargar PNG"}
      </Button>
      <Button type="button" variant="outline" disabled={ocupado} onClick={() => (nativo ? void compartirNativo() : setDialogo(true))}>
        <Share2Icon /> {trabajando === "compartir" ? "Preparando…" : "Compartir"}
      </Button>
      <DialogoCompartir modelo={modelo} open={dialogo} onOpenChange={setDialogo} />
    </div>
  )
}
