import { esTextoVacio, soloDinero } from "@/lib/validaciones"
import { aDinero } from "@/lib/modulos/dinero"
import { ErrorCampo, ErrorServidor, useErrorServidor } from "@/components/error-campo"
import { useConfirmarDescarte } from "@/components/descartar-cambios"
import { CampoFecha } from "@/components/campo-fecha"
import * as React from "react"
import { hoyLocal } from "@/lib/operaciones-api"
import { AlertTriangleIcon, CheckIcon } from "lucide-react"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { nombreRepetido } from "@/lib/nombres"
import {
  SIN_SECTOR,
  type Calle,
  type Sector,
  type Tarifa,
  type TarifaFormulario,
  type TipoTarifa,
} from "@/lib/catalogos"

/** Estructura común de los drawers: encabezado, formulario y pie con acciones */
export function FormDrawer({
  open,
  onOpenChange,
  titulo,
  descripcion,
  etiquetaGuardar,
  valido,
  onSubmit,
  ancho = "md",
  confirmar,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  titulo: string
  descripcion: string
  etiquetaGuardar: string
  valido: boolean
  onSubmit: () => unknown
  ancho?: "md" | "3xl"
  /** Acción permanente: en vez de guardar al enviar, abre un modal de peligro que pide escribir la palabra indicada. */
  confirmar?: ConfirmacionPeligro
  children: React.ReactNode
}) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [confirmando, setConfirmando] = React.useState(false)
  const [palabra, setPalabra] = React.useState("")
  const [errorConfirmacion, setErrorConfirmacion] = React.useState<string | null>(null)
  const submitting = React.useRef(false)
  const confirmandoRef = React.useRef(false)
  React.useEffect(() => { confirmandoRef.current = confirmando }, [confirmando])
  // Cerrar sin guardar (clic fuera, Esc, X o «Cancelar») pregunta si hay cambios; tras guardar se cierra directo.
  const descarte = useConfirmarDescarte(onOpenChange)
  const servidor = useErrorServidor()
  const palabraOk = confirmar ? palabra.trim().toUpperCase() === confirmar.palabra.toUpperCase() : false

  /** Envía el formulario; con confirmación, un error de un campo cierra el modal (se corrige en el formulario) y otro se muestra dentro del modal. */
  async function enviar() {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError(null)
    setErrorConfirmacion(null)
    servidor.limpiar()
    try { await onSubmit(); setConfirmando(false); onOpenChange(false) }
    catch (reason) {
      if (servidor.tratar(reason)) setConfirmando(false)
      else if (confirmar) setErrorConfirmacion((reason as Error).message)
      else setError((reason as Error).message)
    }
    finally { submitting.current = false; setBusy(false) }
  }
  return (
    <Drawer open={open} onOpenChange={(value) => { if (!submitting.current && !confirmandoRef.current) descarte.onOpenChange(value) }} direction="right">
      {descarte.dialogo}
      <DrawerContent
        {...descarte.propsContenido}
        className={`data-[vaul-drawer-direction=right]:w-full ${
          ancho === "3xl"
            ? "data-[vaul-drawer-direction=right]:sm:max-w-3xl"
            : "data-[vaul-drawer-direction=right]:sm:max-w-md"
        }`}
      >
        <DrawerHeader>
          <DrawerTitle>{titulo}</DrawerTitle>
          <DrawerDescription>{descripcion}</DrawerDescription>
        </DrawerHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          aria-busy={busy}
          {...servidor.propsFormulario}
          onSubmit={async (e) => {
            e.preventDefault()
            if (!valido || submitting.current) return
            if (confirmar) { setPalabra(""); setErrorConfirmacion(null); setConfirmando(true); return }
            await enviar()
          }}
        >
          <div className="flex-1 overflow-y-auto px-4 pb-4">
            <FieldGroup>{error && <p role="alert" className="text-destructive">{error}</p>}<fieldset disabled={busy} className="flex flex-col gap-6"><ErrorServidor valor={servidor.valor}>{children}</ErrorServidor></fieldset></FieldGroup>
          </div>
          <DrawerFooter className="flex-row justify-between border-t">
            <Button type="button" variant="outline" disabled={busy} onClick={() => descarte.onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!valido || busy}>
              <CheckIcon /> {busy ? "Guardando…" : etiquetaGuardar}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
      {confirmar && (
        <AlertDialog open={confirmando} onOpenChange={(abierto) => { if (busy) return; setConfirmando(abierto); if (!abierto) { setPalabra(""); setErrorConfirmacion(null) } }}>
          <AlertDialogContent className="sm:max-w-lg">
            <AlertDialogHeader>
              <AlertDialogMedia className="bg-destructive/10 text-destructive"><AlertTriangleIcon /></AlertDialogMedia>
              <AlertDialogTitle>{confirmar.titulo}</AlertDialogTitle>
              <AlertDialogDescription>{confirmar.descripcion}</AlertDialogDescription>
            </AlertDialogHeader>
            {confirmar.resumen && <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">{confirmar.resumen.map(([t, v]) => <React.Fragment key={t}><dt className="text-muted-foreground">{t}</dt><dd className="text-right font-medium tabular-nums">{v}</dd></React.Fragment>)}</dl>}
            <form className="contents" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (palabraOk && !busy) void enviar() }}>
              <Field data-invalid={Boolean(errorConfirmacion)}>
                <FieldLabel htmlFor="confirmar-palabra">Para confirmar, escribe <strong className="font-mono">{confirmar.palabra}</strong></FieldLabel>
                <Input id="confirmar-palabra" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={palabra} disabled={busy} aria-invalid={Boolean(errorConfirmacion)} aria-describedby={errorConfirmacion ? "confirmar-palabra-error" : undefined} onChange={(e) => { setPalabra(e.target.value); setErrorConfirmacion(null) }} />
                {errorConfirmacion && <FieldError id="confirmar-palabra-error">{errorConfirmacion}</FieldError>}
              </Field>
              <button type="submit" hidden />
            </form>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel>
              <AlertDialogAction variant="destructive" disabled={!palabraOk || busy} onClick={(e) => { e.preventDefault(); void enviar() }}>{busy ? "Guardando…" : confirmar.etiqueta}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </Drawer>
  )
}

/** Textos del modal de peligro de un `FormDrawer` (acciones permanentes). */
export type ConfirmacionPeligro = {
  titulo: string
  descripcion: React.ReactNode
  /** Palabra que la persona debe escribir (sin distinguir mayúsculas). */
  palabra: string
  /** Texto del botón que confirma. */
  etiqueta: string
  /** Pares «dato / valor» que resumen lo que se va a guardar. */
  resumen?: [string, React.ReactNode][]
}

type DrawerBase<T> = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** null = crear; con valor = editar */
  item: T | null
}

export function CampoEstado({
  id,
  etiqueta,
  checked,
  onChange,
}: {
  id: string
  etiqueta: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>{etiqueta}</FieldLabel>
      </FieldContent>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </Field>
  )
}

/** Monto de una tarifa como número, con la misma regla de dinero que el resto (la coma solo separa miles) o NaN. */
export const aNumero = (texto: string) => { const dinero = aDinero(texto); return dinero === null ? Number.NaN : Number(dinero) }

// Cada drawer se remonta con una `key` nueva cada vez que se abre (lo hace la página),
// así el formulario siempre parte de los datos correctos y conserva la animación de cierre.

// ---------- Sector ----------

export function SectorDrawer({
  open,
  onOpenChange,
  item,
  sectores,
  onGuardar,
}: DrawerBase<Sector> & { sectores: Sector[]; onGuardar: (sector: Sector) => void | Promise<void> }) {
  const [nombre, setNombre] = React.useState(item?.nombre ?? "")
  const [activo, setActivo] = React.useState(item?.activo ?? true)
  // Un sector se repite aunque cambien las mayúsculas, los acentos o los espacios («Brisas» y « brisas »).
  const repetido = nombreRepetido(sectores, nombre, (x) => x.nombre, item?.id)

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo={item ? "Editar sector" : "Nuevo sector"}
      descripcion="Los sectores agrupan las calles de la junta."
      etiquetaGuardar={item ? "Guardar cambios" : "Crear sector"}
      valido={nombre.trim() !== "" && !repetido}
      onSubmit={() =>
        onGuardar({
          id: item?.id ?? crypto.randomUUID(),
          calles: item?.calles ?? 0,
          conexiones: item?.conexiones ?? 0,
          nombre: nombre.trim(),
          activo,
        })
      }
    >
      <Field>
        <FieldLabel htmlFor="sector-nombre">Nombre del sector *</FieldLabel>
        <Input id="sector-nombre" maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} aria-invalid={repetido} aria-describedby={repetido ? "sector-nombre-error" : undefined} />
        {repetido && <FieldError id="sector-nombre-error">Ya existe un sector con ese nombre en la junta</FieldError>}
        {nombre !== "" && esTextoVacio(nombre) && <FieldError id="sector-nombre-vacio">Escribe un nombre: no puede quedar solo con espacios.</FieldError>}
        <ErrorCampo campo="nombre" />
      </Field>
      <CampoEstado id="sector-activo" etiqueta="Sector activo" checked={activo} onChange={setActivo} />
    </FormDrawer>
  )
}


// ---------- Calle ----------

export function CalleDrawer({
  open,
  onOpenChange,
  item,
  sectores,
  calles,
  onGuardar,
}: DrawerBase<Calle> & { sectores: Sector[]; calles: Calle[]; onGuardar: (calle: Calle) => void | Promise<void> }) {
  const [nombre, setNombre] = React.useState(item?.nombre ?? "")
  const [sectorId, setSectorId] = React.useState(item?.sectorId ?? SIN_SECTOR)
  const [activa, setActiva] = React.useState(item?.activa ?? true)
  // Dos sectores pueden tener una calle con el mismo nombre; dentro de un mismo sector, no.
  const repetido = sectorId !== SIN_SECTOR && nombreRepetido(calles.filter((c) => c.sectorId === sectorId), nombre, (x) => x.nombre, item?.id)

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo={item ? "Editar calle" : "Nueva calle"}
      descripcion="Cada calle pertenece a un sector de esta junta."
      etiquetaGuardar={item ? "Guardar cambios" : "Crear calle"}
      valido={nombre.trim() !== "" && sectorId !== SIN_SECTOR && !repetido}
      onSubmit={() =>
        onGuardar({
          id: item?.id ?? crypto.randomUUID(),
          conexiones: item?.conexiones ?? 0,
          nombre: nombre.trim(),
          sectorId: sectorId === SIN_SECTOR ? null : sectorId,
          activa,
        })
      }
    >
      <Field>
        <FieldLabel htmlFor="calle-nombre">Nombre de la calle *</FieldLabel>
        <Input id="calle-nombre" maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} aria-invalid={repetido} aria-describedby={repetido ? "calle-nombre-error" : undefined} />
        {repetido && <FieldError id="calle-nombre-error">Ya existe una calle con ese nombre en este sector</FieldError>}
        {nombre !== "" && esTextoVacio(nombre) && <FieldError id="calle-nombre-vacio">Escribe un nombre: no puede quedar solo con espacios.</FieldError>}
        <ErrorCampo campo="nombre" />
      </Field>
      <Field>
        <FieldLabel htmlFor="calle-sector">Sector *</FieldLabel>
        <Select value={sectorId} onValueChange={setSectorId}>
          <SelectTrigger id="calle-sector">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SIN_SECTOR} disabled>Selecciona un sector</SelectItem>
            {sectores.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <CampoEstado id="calle-activa" etiqueta="Calle activa" checked={activa} onChange={setActiva} />
    </FormDrawer>
  )
}


// ---------- Tipo de tarifa ----------

type NuevoTipo = { tipo: TipoTarifa; tarifaInicial: Tarifa | null }

export function TipoDrawer({
  open,
  onOpenChange,
  item,
  tipos,
  onGuardar,
}: DrawerBase<TipoTarifa> & { tipos: TipoTarifa[]; onGuardar: (resultado: NuevoTipo) => void | Promise<void> }) {
  const [nombre, setNombre] = React.useState(item?.nombre ?? "")
  const repetido = nombreRepetido(tipos, nombre, (x) => x.nombre, item?.id)
  const [descripcion, setDescripcion] = React.useState(item?.descripcion ?? "")
  const [activo, setActivo] = React.useState(item?.activo ?? true)
  const [requiereTerceraEdad, setRequiereTerceraEdad] = React.useState(item?.requiereTerceraEdad ?? false)
  const [requiereCisterna, setRequiereCisterna] = React.useState(item?.requiereCisterna ?? false)
  const [monto, setMonto] = React.useState("")
  const [desde, setDesde] = React.useState(hoyLocal)

  const esNuevo = item === null
  const montoValido = Number.isFinite(aNumero(monto)) && aNumero(monto) > 0
  const errorMonto = monto.trim() === "" || montoValido ? null : "Escribe un monto mayor que 0, solo con números y punto decimal (ej. 150.00)."

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo={item ? "Editar tipo de tarifa" : "Nuevo tipo de tarifa"}
      descripcion={
        item
          ? "Modifica los datos del tipo. Los precios se gestionan en la pestaña Tarifas."
          : "Define el tipo y su tarifa mensual inicial."
      }
      etiquetaGuardar={item ? "Guardar cambios" : "Crear tipo"}
      valido={nombre.trim() !== "" && !repetido && (!esNuevo || (montoValido && desde !== ""))}
      onSubmit={() => {
        const id = item?.id ?? crypto.randomUUID()
        return onGuardar({
          tipo: {
            id,
            conexiones: item?.conexiones ?? 0,
            nombre: nombre.trim(),
            descripcion: descripcion.trim(),
            activo,
            requiereTerceraEdad,
            requiereCisterna,
          },
          tarifaInicial: esNuevo
            ? { id: crypto.randomUUID(), tipoId: id, monto: aNumero(monto), desde, hasta: null }
            : null,
        })
      }}
    >
      <Field>
        <FieldLabel htmlFor="tipo-nombre">Nombre *</FieldLabel>
        <Input id="tipo-nombre" maxLength={60} value={nombre} onChange={(e) => setNombre(e.target.value)} aria-invalid={repetido} aria-describedby={repetido ? "tipo-nombre-error" : undefined} />
        {repetido && <FieldError id="tipo-nombre-error">Ya existe un tipo de tarifa con ese nombre en la junta</FieldError>}
        {nombre !== "" && esTextoVacio(nombre) && <FieldError id="tipo-nombre-vacio">Escribe un nombre: no puede quedar solo con espacios.</FieldError>}
        <ErrorCampo campo="nombre" />
      </Field>
      <Field>
        <FieldLabel htmlFor="tipo-descripcion">Descripción</FieldLabel>
        <Textarea
          id="tipo-descripcion"
          maxLength={200}
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
        />
      </Field>
      {esNuevo && (
        <>
          <Field>
            <FieldLabel htmlFor="tipo-monto">Tarifa mensual *</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText>L</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                id="tipo-monto"
                inputMode="decimal"
                value={monto}
                aria-invalid={Boolean(errorMonto)}
                aria-describedby={errorMonto ? "tipo-monto-error" : undefined}
                onChange={(e) => setMonto(soloDinero(e.target.value))}
              />
            </InputGroup>
            {errorMonto && <FieldError id="tipo-monto-error">{errorMonto}</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor="tipo-desde">Vigente desde *</FieldLabel>
            <CampoFecha id="tipo-desde" required value={desde} onChange={setDesde} />
          </Field>
        </>
      )}
      <CampoEstado id="tipo-activo" etiqueta="Tipo activo" checked={activo} onChange={setActivo} />
      <CampoEstado id="tipo-tercera-edad" etiqueta="Requiere tercera edad" checked={requiereTerceraEdad} onChange={setRequiereTerceraEdad} />
      <CampoEstado id="tipo-cisterna" etiqueta="Requiere cisterna" checked={requiereCisterna} onChange={setRequiereCisterna} />
      <FieldDescription>Solo puede existir un tipo activo por cada combinación de tercera edad y cisterna en esta junta.</FieldDescription>
    </FormDrawer>
  )
}


// ---------- Tarifa ----------

/**
 * Alta y corrección de una tarifa. Al corregir (`item`) el tipo no cambia; se pueden ajustar monto, inicio y fin de vigencia.
 * Si la tarifa ya tiene cargos emitidos el servidor solo permite cerrar su vigencia y responde con el motivo: el formulario
 * lo muestra y conserva lo escrito.
 */
export function TarifaDrawer({
  open,
  onOpenChange,
  tipos,
  tipoInicialId,
  item = null,
  onGuardar,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tipos: TipoTarifa[]
  tipoInicialId: string
  item?: Tarifa | null
  onGuardar: (tarifa: TarifaFormulario) => void | Promise<void>
}) {
  const [tipoId, setTipoId] = React.useState(item?.tipoId ?? tipoInicialId)
  const [monto, setMonto] = React.useState(item ? String(item.monto) : "")
  const [desde, setDesde] = React.useState(item?.desde ?? hoyLocal())
  const [hasta, setHasta] = React.useState(item?.hasta ?? "")

  const montoValido = Number.isFinite(aNumero(monto)) && aNumero(monto) > 0
  const errorMonto = monto.trim() === "" || montoValido ? null : "Escribe un monto mayor que 0, solo con números y punto decimal (ej. 150.00)."
  const rangoValido = hasta === "" || hasta >= desde
  const cambio = !item || aNumero(monto) !== item.monto || desde !== item.desde || hasta !== (item.hasta ?? "")

  return (
    <FormDrawer
      open={open}
      onOpenChange={onOpenChange}
      titulo={item ? "Corregir tarifa" : "Nueva tarifa"}
      descripcion={item ? "Corrige el monto o las fechas de este precio. Si ya tiene cargos emitidos, solo se podrá cerrar su vigencia." : "Registra un nuevo precio mensual para un tipo de tarifa."}
      etiquetaGuardar={item ? "Guardar cambios" : "Crear tarifa"}
      valido={tipoId !== "" && montoValido && desde !== "" && rangoValido && cambio}
      onSubmit={() => onGuardar({ tipoId, monto: aNumero(monto), desde, hasta: hasta === "" ? null : hasta })}
    >
      <Field>
        <FieldLabel htmlFor="tarifa-tipo">Tipo de tarifa *</FieldLabel>
        <Select value={tipoId} onValueChange={setTipoId} disabled={Boolean(item)}>
          <SelectTrigger id="tarifa-tipo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {tipos.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field>
        <FieldLabel htmlFor="tarifa-monto">Monto mensual *</FieldLabel>
        <InputGroup>
          <InputGroupAddon>
            <InputGroupText>L</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput
            id="tarifa-monto"
            inputMode="decimal"
            value={monto}
            aria-invalid={Boolean(errorMonto)}
            aria-describedby={errorMonto ? "tarifa-monto-error" : undefined}
            onChange={(e) => setMonto(soloDinero(e.target.value))}
          />
        </InputGroup>
        {errorMonto && <FieldError id="tarifa-monto-error">{errorMonto}</FieldError>}
      </Field>
      <Field>
        <FieldLabel htmlFor="tarifa-desde">Vigente desde *</FieldLabel>
        <CampoFecha id="tarifa-desde" required value={desde} onChange={setDesde} />
        {!item && (
          <FieldDescription>
            La tarifa vigente actual se cerrará el día anterior a esta fecha.
          </FieldDescription>
        )}
      </Field>
      {item && (
        <Field>
          <FieldLabel htmlFor="tarifa-hasta">Vigente hasta</FieldLabel>
          <CampoFecha id="tarifa-hasta" value={hasta} aria-invalid={!rangoValido} onChange={setHasta} />
          {rangoValido
            ? <FieldDescription>Déjalo vacío si la tarifa no tiene fecha final.</FieldDescription>
            : <FieldError>La fecha final no puede ser anterior al inicio.</FieldError>}
        </Field>
      )}
    </FormDrawer>
  )
}
