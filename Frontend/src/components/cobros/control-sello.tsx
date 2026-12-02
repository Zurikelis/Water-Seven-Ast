import * as React from "react"
import { CircleCheckIcon, Trash2Icon, UploadIcon } from "lucide-react"

import { useAuth } from "@/components/auth-provider"
import { DialogoSello } from "@/components/cobros/dialogo-sello"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { useSelloRecibo } from "@/hooks/use-sello-recibo"
import { avisarError, avisarExito } from "@/lib/avisar"
import { descartarSelloLocal, leerSelloLocal, selloLocalComoBlob } from "@/lib/sello-recibo"

/**
 * Firma o sello de los recibos, en las opciones de «Recibos emitidos». Se guarda en el servidor: es el mismo en cualquier equipo.
 * Sin sello: botón «Cargar firma o sello» (solo con `juntas.editar`), que abre un modal con los requisitos. Con sello: el estado
 * en verde y, con `juntas.editar`, el botón para quitarlo con confirmación. Quien solo ve cobros ve el estado, sin acciones.
 * Si este equipo guardó un sello antes (copia local) y el servidor no tiene ninguno, se ofrece subirlo.
 */
export function ControlSello() {
  const { juntaId } = useAuth()
  const { existe, cargando, error, puedeVer, puedeEditar, subir, quitar, reintentar } = useSelloRecibo()
  const [cargandoModal, setCargandoModal] = React.useState({ abierto: false, clave: 0 })
  const [quitando, setQuitando] = React.useState(false)
  const [ocupado, setOcupado] = React.useState(false)
  const [local, setLocal] = React.useState<string | null>(() => leerSelloLocal(juntaId))
  React.useEffect(() => { setLocal(leerSelloLocal(juntaId)) }, [juntaId])
  if (!puedeVer) return null

  async function subirLocal() {
    const blob = local ? selloLocalComoBlob(local) : null
    if (!blob || !juntaId) { avisarError("No se pudo subir el sello de este equipo", new Error("La copia guardada en este equipo no es válida. Carga la imagen de nuevo.")); return }
    setOcupado(true)
    try {
      await subir(blob)
      descartarSelloLocal(juntaId)
      setLocal(null)
      avisarExito("Sello subido al servidor")
    } catch (razon) {
      avisarError("No se pudo subir el sello de este equipo", razon)
    } finally {
      setOcupado(false)
    }
  }

  async function confirmarQuitar() {
    setOcupado(true)
    try {
      await quitar()
      avisarExito("Firma o sello quitado")
    } catch (razon) {
      avisarError("No se pudo quitar la firma o sello", razon)
    } finally {
      setOcupado(false)
      setQuitando(false)
    }
  }

  return (
    <div className="ml-auto flex flex-col items-end gap-1">
      {cargando ? (
        <p role="status" className="text-sm text-muted-foreground">Revisando el sello…</p>
      ) : error ? (
        <div className="flex items-center gap-2">
          <p role="alert" className="text-sm text-destructive">{error}</p>
          <Button type="button" variant="outline" size="sm" onClick={reintentar}>Reintentar</Button>
        </div>
      ) : existe ? (
        <div className="inline-flex h-9 items-stretch divide-x overflow-hidden rounded-md border bg-background">
          <span role="status" className="flex items-center gap-1.5 bg-success/10 px-3 text-sm font-medium text-success">
            <CircleCheckIcon className="size-4" aria-hidden="true" /> Sello cargado
          </span>
          {puedeEditar && (
            <Button type="button" variant="ghost" size="icon" className="h-full rounded-none text-muted-foreground hover:text-destructive" onClick={() => setQuitando(true)}>
              <Trash2Icon /><span className="sr-only">Quitar la firma o sello</span>
            </Button>
          )}
        </div>
      ) : puedeEditar ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {local && (
            <Button type="button" variant="outline" className="bg-background" disabled={ocupado} onClick={() => void subirLocal()}>
              <UploadIcon /> Subir el sello de este equipo
            </Button>
          )}
          <Button type="button" variant="outline" className="bg-background" onClick={() => setCargandoModal((c) => ({ abierto: true, clave: c.clave + 1 }))}>
            <UploadIcon /> Cargar firma o sello
          </Button>
        </div>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">Sin sello cargado</p>
      )}
      {!cargando && !error && (
        <p className="text-right text-xs text-muted-foreground">
          {existe
            ? "Se imprime en los recibos de esta junta, desde cualquier equipo."
            : puedeEditar ? "PNG sin fondo (transparente), hasta 1 MB. Se guarda en el servidor." : "Solo quien administra la junta puede cargarlo."}
        </p>
      )}

      <DialogoSello key={cargandoModal.clave} open={cargandoModal.abierto} onOpenChange={(abierto) => setCargandoModal((c) => ({ ...c, abierto }))} />

      <AlertDialog open={quitando} onOpenChange={(abierto) => { if (!ocupado) setQuitando(abierto) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Quitar la firma o sello?</AlertDialogTitle>
            <AlertDialogDescription>
              Los recibos que se vean o se descarguen a partir de ahora saldrán sin él, en cualquier equipo. Puedes cargar otra imagen cuando quieras.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ocupado}>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={ocupado} onClick={(e) => { e.preventDefault(); void confirmarQuitar() }}>
              {ocupado ? "Quitando…" : "Quitar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
