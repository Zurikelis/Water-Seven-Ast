import { useEffect, useRef, useState } from "react"
import { CameraIcon, Trash2Icon } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { Progress } from "@/components/ui/progress"
import { api } from "@/lib/api"
import { useAuth } from "@/components/auth-provider"
import { avisarExito } from "@/lib/avisar"
import { actualizarFotos, fotoGuardadaSchema, useFotoPerfil } from "@/hooks/use-foto-perfil"

const iniciales = (nombre: string) => nombre.split(" ").map(p => p[0]).slice(0, 2).join("").toUpperCase()
export function FotoUsuarioAvatar({ usuarioId, nombre, className }: { usuarioId: number; nombre: string; className?: string }) {
  const foto = useFotoPerfil(usuarioId)
  return <Avatar className={className}><AvatarImage src={foto.url ?? undefined} alt={`Foto de ${nombre}`} /><AvatarFallback>{iniciales(nombre)}</AvatarFallback></Avatar>
}

export function FotoPerfilControl({ nombre }: { nombre: string }) {
  const auth = useAuth()
  const foto = useFotoPerfil()
  const [modo, setModo] = useState<"cambiar" | "quitar" | null>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const enviando = useRef(false)
  const vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  function cerrar() { if (!enviando.current) { setModo(null); setArchivo(null); setPreview(null); setError(null); if (input.current) input.current.value = "" } }
  async function guardar() {
    if (enviando.current || (modo === "cambiar" && !archivo)) return
    enviando.current = true; setBusy(true); setError(null)
    try {
      if (modo === "quitar") await api("/auth/me/foto", { method: "DELETE" })
      else fotoGuardadaSchema.parse(await api("/auth/me/foto", { method: "PUT", headers: { "Content-Type": archivo!.type }, body: archivo }))
      if (!vivo.current) return
      actualizarFotos(); avisarExito(modo === "quitar" ? "Foto eliminada" : "Foto actualizada")
      setModo(null); setArchivo(null); setPreview(null); if (input.current) input.current.value = ""
    } catch (reason) { if (vivo.current) setError(reason instanceof Error ? reason.message : "No se pudo guardar la foto.") }
    finally { enviando.current = false; if (vivo.current) setBusy(false) }
  }
  return <div className="flex shrink-0 flex-col items-center gap-2">
    <Button type="button" variant="ghost" size="icon" disabled={auth.contextLoading} className="group relative size-20 rounded-full p-0" aria-label="Cambiar foto de perfil" onClick={() => input.current?.click()}>
      <Avatar className="size-20"><AvatarImage src={foto.url ?? undefined} alt="Foto de perfil" /><AvatarFallback className="text-lg">{iniciales(nombre)}</AvatarFallback></Avatar>
      <span className="absolute inset-x-0 bottom-0 flex justify-center rounded-b-full bg-background/90 py-1 text-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:transition-opacity"><CameraIcon className="size-4" aria-hidden="true" /></span>
    </Button>
    <input ref={input} aria-label="Archivo de foto de perfil" disabled={auth.contextLoading} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => {
      const seleccion = e.target.files?.[0]; if (!seleccion) return
      if (!["image/jpeg", "image/png", "image/webp"].includes(seleccion.type) || seleccion.size === 0 || seleccion.size > 2097152) { setError("Elige una imagen JPEG, PNG o WebP de hasta 2 MiB."); e.target.value = ""; return }
      setArchivo(seleccion); setPreview(URL.createObjectURL(seleccion)); setError(null); setModo("cambiar")
    }} />
    {foto.url && <Button variant="ghost" size="icon" aria-label="Quitar foto de perfil" onClick={() => { setError(null); setModo("quitar") }}><Trash2Icon className="size-4" /></Button>}
    {modo === null && error && <p role="alert" className="max-w-48 text-xs text-destructive">{error}</p>}
    {modo === null && foto.error && !error && <div className="max-w-48 text-xs"><p role="status" className="text-muted-foreground">Foto no disponible.</p><Button variant="link" size="sm" onClick={foto.reload}>Reintentar foto</Button></div>}
    <Drawer open={modo !== null} onOpenChange={open => { if (!open) cerrar() }} direction="right"><DrawerContent className="data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:sm:max-w-md">
      <DrawerHeader><DrawerTitle>{modo === "quitar" ? "Quitar foto de perfil" : "Tu nueva foto de perfil"}</DrawerTitle><DrawerDescription>{modo === "quitar" ? "Se quitará tu foto y volverán a mostrarse tus iniciales." : "Revisa la vista previa antes de guardar. JPEG, PNG o WebP de hasta 2 MiB."}</DrawerDescription></DrawerHeader>
      <div className="flex min-h-0 flex-1 flex-col items-center gap-4 overflow-y-auto px-4 pb-4">
        {modo === "cambiar" && preview ? <img src={preview} alt="Vista previa de tu foto" className="size-56 max-w-full rounded-2xl border object-cover" /> : <Avatar className="size-24"><AvatarImage src={foto.url ?? undefined} alt="Foto actual" /><AvatarFallback>{iniciales(nombre)}</AvatarFallback></Avatar>}
        {busy && <div role="status" className="w-full space-y-2"><p>Guardando foto…</p><Progress value={100} aria-label="Guardando foto, progreso indeterminado" className="motion-safe:animate-pulse" /></div>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </div>
      <DrawerFooter className="flex-row justify-between border-t"><Button variant="outline" disabled={busy} onClick={cerrar}>Cancelar</Button><Button variant={modo === "quitar" ? "destructive" : "default"} disabled={busy} onClick={() => void guardar()}>{busy ? "Guardando…" : modo === "quitar" ? "Quitar foto" : "Guardar foto"}</Button></DrawerFooter>
    </DrawerContent></Drawer>
  </div>
}
