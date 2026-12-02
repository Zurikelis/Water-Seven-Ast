import type { Cargo, Cuenta, EstadoConexionApi, Mantenimiento, MetodoPago, Pago } from "./contratos"

type VarianteBadge = "default" | "secondary" | "destructive" | "outline"

export const ETIQUETA_TIPO_CARGO: Record<Cargo["tipo"], string> = {
  mensualidad: "Mensualidad", reconexion: "Reconexión", pegue: "Pegue", multa: "Multa",
}

export const ETIQUETA_ESTADO_CARGO: Record<Cargo["estado"], string> = {
  pendiente: "Pendiente", parcial: "Parcial", pagado: "Pagado", anulado: "Anulado",
}

export const VARIANTE_ESTADO_CARGO: Record<Cargo["estado"], VarianteBadge> = {
  pendiente: "outline", parcial: "secondary", pagado: "default", anulado: "destructive",
}

export const ETIQUETA_METODO: Record<MetodoPago, string> = {
  efectivo: "Efectivo", transferencia: "Transferencia", deposito: "Depósito", cheque: "Cheque",
}

export const ETIQUETA_VERIFICACION: Record<Pago["estadoVerificacion"], string> = {
  no_requerida: "No requerida", pendiente: "Pendiente de verificar", verificado: "Verificado", rechazado: "Rechazado",
}

export const VARIANTE_VERIFICACION: Record<Pago["estadoVerificacion"], VarianteBadge> = {
  no_requerida: "outline", pendiente: "secondary", verificado: "default", rechazado: "destructive",
}

export const ETIQUETA_ESTADO_CONEXION: Record<EstadoConexionApi, string> = {
  solicitada: "Solicitada", activa: "Activa", suspendida: "Suspendida", cancelada: "Cancelada",
}

export const VARIANTE_ESTADO_CONEXION: Record<EstadoConexionApi, VarianteBadge> = {
  solicitada: "secondary", activa: "default", suspendida: "destructive", cancelada: "outline",
}

export const ETIQUETA_TIPO_CUENTA: Record<Cuenta["tipo"], string> = { ahorro: "Ahorro", corriente: "Corriente", caja: "Caja" }

export const ETIQUETA_TIPO_MANTENIMIENTO: Record<Mantenimiento["tipo"], string> = { preventivo: "Preventivo", correctivo: "Correctivo" }

export const ETIQUETA_ESTADO_MANTENIMIENTO: Record<Mantenimiento["estado"], string> = {
  pendiente: "Pendiente", en_proceso: "En proceso", resuelto: "Resuelto", cancelado: "Cancelado",
}

export const VARIANTE_ESTADO_MANTENIMIENTO: Record<Mantenimiento["estado"], VarianteBadge> = {
  pendiente: "secondary", en_proceso: "outline", resuelto: "default", cancelado: "destructive",
}
