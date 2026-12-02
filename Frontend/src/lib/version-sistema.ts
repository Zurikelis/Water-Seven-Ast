/**
 * Versión del sistema, para imprimirla en el recibo. `GET /health` vive siempre en la raíz del servidor (sin el prefijo de la API)
 * y no consulta la base. Si el pedido falla o tarda, el recibo sale sin versión: nunca bloquea la pantalla.
 */
const base = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "")

function direccionHealth(): string {
  try { return `${new URL(base).origin}/health` } catch { return "/health" }
}

export async function leerVersionSistema(señal?: AbortSignal): Promise<string | null> {
  try {
    const respuesta = await fetch(direccionHealth(), { cache: "no-store", signal: señal })
    if (!respuesta.ok) return null
    const cuerpo = (await respuesta.json()) as { version?: unknown }
    return typeof cuerpo.version === "string" && /^[\w.+-]{1,32}$/.test(cuerpo.version) ? cuerpo.version : null
  } catch {
    return null
  }
}
