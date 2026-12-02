import * as React from "react"
import { MailIcon, MessageSquareTextIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { avisar, avisarError, avisarExito } from "@/lib/avisar"
import { ICONO_COPIAR, LOGO_GMAIL, LOGO_TELEGRAM, LOGO_WHATSAPP, type LogoMarca } from "@/lib/logos-compartir"
import { ENLACE_PLATAFORMA, reciboAPng, textoParaCompartir, type ModeloRecibo } from "@/lib/recibo"

/** El navegador puede copiar una imagen al portapapeles (Chrome, Edge, Safari y Firefox recientes, en HTTPS o localhost). */
const puedeCopiarImagen = () => typeof ClipboardItem !== "undefined" && typeof navigator !== "undefined" && Boolean(navigator.clipboard?.write)

/** Teléfono o tableta (puntero táctil): ahí tiene sentido «Mensajes» (SMS); en escritorio, el correo web. */
const esTactil = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches

/** Círculo de la opción: el logo de la marca con su estilo, o un ícono genérico sobre el fondo neutro. */
function Circulo({ logo, icono: Icono }: { logo?: LogoMarca; icono?: React.ComponentType<{ className?: string }> }) {
  const base = "flex size-14 items-center justify-center rounded-full transition-[filter,background-color] group-hover:brightness-110 group-focus-visible:brightness-110"
  if (logo?.tipo === "glifo") {
    return (
      <span className={base} style={{ backgroundColor: logo.color }}>
        <svg viewBox="0 0 24 24" className="size-7 fill-white" role="img" aria-label={logo.nombre}><path d={logo.trazo} /></svg>
      </span>
    )
  }
  if (logo?.tipo === "disco") {
    return (
      <span className={`${base} bg-white ring-1 ring-border`}>
        <svg viewBox="0 0 24 24" className="size-14" style={{ fill: logo.color }} role="img" aria-label={logo.nombre}><path d={logo.trazo} /></svg>
      </span>
    )
  }
  if (logo?.tipo === "multicolor") {
    return (
      <span className={`${base} bg-white ring-1 ring-border`}>
        <svg viewBox={logo.viewBox} className="size-8" role="img" aria-label={logo.nombre}>
          {logo.formas.map((f) => <path key={f.d} d={f.d} fill={f.fill} />)}
        </svg>
      </span>
    )
  }
  return <span className={`${base} bg-muted text-foreground group-hover:bg-accent`}>{Icono && <Icono className="size-6" />}</span>
}

/** Opción de la fila: su círculo y el nombre debajo. */
function Opcion({ etiqueta, onClick, ...circulo }: { etiqueta: string; onClick: () => void; logo?: LogoMarca; icono?: React.ComponentType<{ className?: string }> }) {
  return (
    <button
      type="button" onClick={onClick}
      className="group flex flex-col items-center gap-2 rounded-lg p-1 text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <Circulo {...circulo} />
      <span className="text-xs leading-tight">{etiqueta}</span>
    </button>
  )
}

/** Ícono de copiar (dos hojas) con el color del texto, para que siga el tema claro u oscuro. */
function IconoCopiar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
      <path d={ICONO_COPIAR.hoja} />
      <path d={ICONO_COPIAR.atras} opacity="0.5" />
    </svg>
  )
}

/**

 * Compartir el recibo cuando el navegador NO puede compartir archivos de forma nativa (si puede, se abre la hoja del sistema y este
 * diálogo no se usa). Como el de YouTube: una fila de cuatro apps (WhatsApp, Telegram, Gmail o Mensajes según el equipo, y Correo)
 * y debajo «Copiar solo la imagen». La web no puede adjuntar archivos por enlace: cada app copia antes la imagen para pegarla en
 * el mensaje que se abre.
 */
export function DialogoCompartir({ modelo, open, onOpenChange }: {
  modelo: ModeloRecibo
  open: boolean
  onOpenChange: (abierto: boolean) => void
}) {
  const texto = textoParaCompartir(modelo)
  const asunto = `Recibo ${modelo.numero}`
  const [copiable] = React.useState(puedeCopiarImagen)
  const [tactil] = React.useState(esTactil)
  const [copiando, setCopiando] = React.useState(false)

  /**
   * Copia la imagen del recibo al portapapeles. La promesa va dentro del ClipboardItem: Safari exige que la copia empiece dentro
   * del gesto del clic, así que esto se llama primero y de forma síncrona.
   */
  function copiar(mensaje: string): Promise<boolean> {
    if (!copiable) return Promise.resolve(false)
    return navigator.clipboard.write([new ClipboardItem({ "image/png": reciboAPng(modelo) })]).then(
      () => { avisarExito(mensaje); return true },
      (razon: unknown) => { avisarError("No se pudo copiar la imagen. Descárgala y adjúntala", razon); return false },
    )
  }

  async function copiarImagen() {
    setCopiando(true)
    try { await copiar("Imagen copiada: pégala en el mensaje") } finally { setCopiando(false) }
  }

  /**
   * Abre otra app para enviar el recibo. WhatsApp, Telegram y el correo no aceptan un archivo por enlace (solo texto), así que
   * primero se copia la imagen: en esa app basta pegarla (Ctrl+V o ⌘V). La copia va antes de abrir la ventana porque al abrirla el
   * navegador pasa el foco a la nueva y el portapapeles exige la página enfocada; la ventana se abre enseguida, aún dentro del
   * permiso que da el clic (unos segundos).
   */
  function enviarCon(url: string, enNuevaVentana = true) {
    void copiar("Imagen copiada: pégala en el mensaje (Ctrl+V)").finally(() => {
      if (!enNuevaVentana) { window.location.href = url; return }
      const ventana = window.open(url, "_blank")
      if (!ventana) { avisar.aviso("El navegador bloqueó la ventana", "Permite las ventanas emergentes de este sitio y vuelve a intentar. La imagen ya está copiada."); return }
      try { ventana.opener = null } catch { /* destino de confianza: si no se puede cortar el vínculo, no pasa nada */ }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Compartir recibo</DialogTitle>
          <DialogDescription>Se copia la imagen del recibo y se abre la app: pégala en el mensaje con Ctrl+V (⌘V en Mac).</DialogDescription>
        </DialogHeader>

        <div role="group" aria-label="Enviar a otra app" className="grid grid-cols-4 gap-2">
          <Opcion logo={LOGO_WHATSAPP} etiqueta="WhatsApp" onClick={() => enviarCon(`https://wa.me/?text=${encodeURIComponent(texto)}`)} />
          <Opcion logo={LOGO_TELEGRAM} etiqueta="Telegram" onClick={() => enviarCon(`https://t.me/share/url?url=${encodeURIComponent(`https://${ENLACE_PLATAFORMA}`)}&text=${encodeURIComponent(texto)}`)} />
          {tactil
            ? <Opcion icono={MessageSquareTextIcon} etiqueta="Mensajes" onClick={() => { window.location.href = `sms:?&body=${encodeURIComponent(texto)}` }} />
            : <Opcion logo={LOGO_GMAIL} etiqueta="Gmail" onClick={() => enviarCon(`https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`)} />}
          <Opcion icono={MailIcon} etiqueta="Correo" onClick={() => enviarCon(`mailto:?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`, false)} />
        </div>

        {copiable && (
          <div className="flex flex-col gap-2 border-t pt-4">
            <Button type="button" variant="outline" className="h-auto justify-start gap-3 py-2.5" disabled={copiando} onClick={() => void copiarImagen()}>
              <IconoCopiar className="size-5 shrink-0" />
              <span className="text-left">
                <span className="block text-sm font-medium">{copiando ? "Copiando…" : "Copiar solo la imagen"}</span>
                <span className="block text-xs font-normal text-muted-foreground">Para pegarla en cualquier mensaje o documento</span>
              </span>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
