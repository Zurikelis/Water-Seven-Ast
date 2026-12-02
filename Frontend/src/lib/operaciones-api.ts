import { hoyHonduras } from "@/lib/hora-honduras"
export type ApiJunta = {
  id: number; nombre: string; direccion: string | null; personeriaJuridica: string | null;
  telefono: string | null; correo: string | null; logoBase64: string | null; activa: boolean; fechaCreacion: string
}
export type ApiConfiguracion = {
  mesesSuspension: number; diaVencimientoMes: number; moneda: "HNL";
  costoReconexion: string; costoPegue: string
}
export type ApiSector = { sectorId: number; juntaId: number; nombre: string; activo: boolean }
export type ApiCalle = { calleId: number; juntaId: number; sectorId: number; nombre: string; activa: boolean }
export type ApiTipo = { tipoTarifaId: number; juntaId: number; codigo: string; nombre: string; descripcion: string | null; activo: boolean; requiereTerceraEdad:boolean; requiereCisterna:boolean }
export type ApiTarifa = { tarifaId: number; juntaId: number; tipoTarifaId: number; montoMensual: number; vigenteDesde: string; vigenteHasta: string | null; estado?: "activa" | "cancelada"; canceladaEn?: string | null; motivoCancelacion?: string | null }
export type ApiEvento = {
  id: string; juntaId: number | null; usuarioId: number | null; accion: string; tabla: string | null;
  registroId: string | null; fecha: string; ipOrigen: string | null; modulo?: string; detalle: Record<string, unknown>
  /** Clasificación del servidor para el color y el filtro. */
  categoria?: "sesion" | "creacion" | "edicion" | "anulacion"
  /** Quién lo hizo (nombre, correo y roles activos en la junta del evento); null si lo hizo el sistema. */
  usuario?: { nombre: string; correo: string; roles: string[] } | null
  junta?: { nombre: string } | null
}
export type ApiResumenBitacora = {
  totalEventos: number; totalActores: number;
  porActor: { usuarioId: number | null; eventos: number; primeraActividad: string; ultimaActividad: string }[]
}
export const hoyLocal = hoyHonduras // fecha de hoy en Honduras, como fn_hoy() de la base
export const vigenteEn = (desde: string, hasta: string | null, dia = hoyLocal()) => desde <= dia && (!hasta || hasta >= dia)
