import { api, jsonBody } from "@/lib/api"
import { consultaIARespuestaSchema, detalleConversacionIASchema, listaConversacionesIASchema } from "@/lib/modulos/contratos-asistente-ia"

export async function consultarAsistenteIA(juntaId: number, pregunta: string, conversacionId: string | null, signal: AbortSignal) {
  const body = conversacionId === null ? { pregunta } : { pregunta, conversacionId }
  const datos = await api<unknown>(`/juntas/${juntaId}/asistente-ia/consultas`, { method: "POST", body: jsonBody(body), signal })
  return consultaIARespuestaSchema.parse(datos)
}

const rutaConversaciones = (juntaId: number) => `/juntas/${juntaId}/asistente-ia/conversaciones`

export async function listarConversacionesIA(juntaId: number, { limit, offset }: { limit: number; offset: number }, signal: AbortSignal) {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  return listaConversacionesIASchema.parse(await api<unknown>(`${rutaConversaciones(juntaId)}?${query}`, { signal }))
}

export async function leerConversacionIA(juntaId: number, conversacionId: string, signal: AbortSignal) {
  return detalleConversacionIASchema.parse(await api<unknown>(`${rutaConversaciones(juntaId)}/${encodeURIComponent(conversacionId)}`, { signal }))
}

export async function borrarConversacionIA(juntaId: number, conversacionId: string) {
  await api<void>(`${rutaConversaciones(juntaId)}/${encodeURIComponent(conversacionId)}`, { method: "DELETE" })
}
