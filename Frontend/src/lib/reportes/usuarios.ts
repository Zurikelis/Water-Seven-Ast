import { z } from "zod"

import { api } from "@/lib/api"
import { enmascararDni } from "@/lib/abonados"
import { MAX_FILAS_REPORTE } from "@/hooks/use-carga-completa"
import type { ReporteTabla } from "./tipos"

const usuarioReporteSchema = z.object({
  id: z.number().int().positive(),
  dni: z.string(),
  username: z.string(),
  email: z.string(),
  name: z.string(),
  active: z.boolean(),
  roleIds: z.array(z.number().int()).optional(),
})

const usuariosReporteListaSchema = z.array(usuarioReporteSchema)
const POR_PAGINA = 100

export type UsuarioReporte = z.infer<typeof usuarioReporteSchema>
export type OrdenUsuarios = "defecto" | "name-asc" | "name-desc" | "username-asc" | "active-desc"

export const COLUMNAS_USUARIOS = [
  { id: "nombre", titulo: "Nombre", obligatoria: true, defecto: true },
  { id: "usuario", titulo: "Nombre de usuario", obligatoria: true, defecto: true },
  { id: "dni", titulo: "DNI", defecto: true },
  { id: "roles", titulo: "Roles", defecto: true },
  { id: "estado", titulo: "Estado de cuenta", defecto: true },
  { id: "correo", titulo: "Correo", defecto: false },
] as const

export const CIFRAS_USUARIOS = [
  { id: "total", titulo: "Usuarios", defecto: true },
  { id: "activos", titulo: "Activos", defecto: true },
  { id: "inactivos", titulo: "Inactivos", defecto: true },
  { id: "conRoles", titulo: "Con roles asignados", defecto: false },
] as const

export const ORDENES_USUARIOS: Record<OrdenUsuarios, string> = {
  defecto: "Orden del servidor",
  "name-asc": "Nombre A–Z",
  "name-desc": "Nombre Z–A",
  "username-asc": "Usuario A–Z",
  "active-desc": "Activos primero",
}

export type ConfigUsuarios = {
  busqueda: string
  estado: "todos" | "activos" | "inactivos"
  rolId: string
  columnas: string[]
  cifras: string[]
  orden: OrdenUsuarios
  mostrarFiltros: boolean
  encabezadoJunta: boolean
  orientacion: "vertical" | "horizontal"
}

export const configInicialUsuarios = (parcial: Partial<ConfigUsuarios> = {}): ConfigUsuarios => ({
  busqueda: "",
  estado: "todos",
  rolId: "todos",
  columnas: COLUMNAS_USUARIOS.filter((columna) => columna.defecto).map((columna) => columna.id),
  cifras: CIFRAS_USUARIOS.filter((cifra) => cifra.defecto).map((cifra) => cifra.id),
  orden: "defecto",
  mostrarFiltros: true,
  encabezadoJunta: true,
  orientacion: "vertical",
  ...parcial,
})

export async function cargarUsuariosReporte(
  juntaId: number,
  signal: AbortSignal,
  onProgreso: (cargadas: number) => void,
): Promise<{ filas: UsuarioReporte[]; truncado: boolean }> {
  const filas: UsuarioReporte[] = []
  for (let offset = 0; ; offset += POR_PAGINA) {
    const pagina = usuariosReporteListaSchema.parse(await api(
      `/juntas/${juntaId}/usuarios?limit=${POR_PAGINA}&offset=${offset}`,
      { signal },
    ))
    const restantes = MAX_FILAS_REPORTE - filas.length
    filas.push(...pagina.slice(0, restantes))
    onProgreso(filas.length)
    if (pagina.length < POR_PAGINA) return { filas, truncado: false }
    if (filas.length >= MAX_FILAS_REPORTE) {
      const siguiente = usuariosReporteListaSchema.parse(await api(
        `/juntas/${juntaId}/usuarios?limit=1&offset=${offset + POR_PAGINA}`,
        { signal },
      ))
      return { filas, truncado: siguiente.length > 0 }
    }
  }
}

const comparar = (a: string, b: string) => a.localeCompare(b, "es")

export function armarReporteUsuarios(
  cfg: ConfigUsuarios,
  usuarios: UsuarioReporte[],
  nombreRol: (id: number) => string,
  truncado = false,
): ReporteTabla {
  const query = cfg.busqueda.trim().toLocaleLowerCase("es")
  const filasFiltradas = usuarios.filter((usuario) =>
    (!query || [usuario.name, usuario.email, usuario.username].some((valor) => valor.toLocaleLowerCase("es").includes(query))) &&
    (cfg.estado === "todos" || (cfg.estado === "activos") === usuario.active) &&
    (cfg.rolId === "todos" || usuario.roleIds?.includes(Number(cfg.rolId))),
  )
  const ordenadas = [...filasFiltradas]
  if (cfg.orden === "name-asc") ordenadas.sort((a, b) => comparar(a.name, b.name))
  else if (cfg.orden === "name-desc") ordenadas.sort((a, b) => comparar(b.name, a.name))
  else if (cfg.orden === "username-asc") ordenadas.sort((a, b) => comparar(a.username, b.username))
  else if (cfg.orden === "active-desc") ordenadas.sort((a, b) => Number(b.active) - Number(a.active))

  const columnas = COLUMNAS_USUARIOS.filter((columna) => ("obligatoria" in columna && columna.obligatoria) || cfg.columnas.includes(columna.id))
  const valores: Record<(typeof COLUMNAS_USUARIOS)[number]["id"], (usuario: UsuarioReporte) => string> = {
    nombre: (usuario) => usuario.name,
    usuario: (usuario) => usuario.username,
    dni: (usuario) => enmascararDni(usuario.dni),
    roles: (usuario) => usuario.roleIds?.map(nombreRol).join(", ") || "Sin roles",
    estado: (usuario) => usuario.active ? "Activa" : "Inactiva",
    correo: (usuario) => usuario.email || "—",
  }
  const filtros: string[] = []
  if (cfg.mostrarFiltros) {
    if (cfg.busqueda.trim()) filtros.push(`Búsqueda: «${cfg.busqueda.trim()}»`)
    if (cfg.estado !== "todos") filtros.push(`Estado: ${cfg.estado}`)
    if (cfg.rolId !== "todos") filtros.push(`Rol: ${nombreRol(Number(cfg.rolId))}`)
    if (cfg.orden !== "defecto") filtros.push(`Orden: ${ORDENES_USUARIOS[cfg.orden]}`)
  }
  if (truncado) filtros.push(`Aviso: el reporte se limitó a las primeras ${MAX_FILAS_REPORTE.toLocaleString("es-HN")} cuentas; hay más resultados.`)

  const cifras: Record<(typeof CIFRAS_USUARIOS)[number]["id"], string> = {
    total: String(ordenadas.length),
    activos: String(ordenadas.filter((usuario) => usuario.active).length),
    inactivos: String(ordenadas.filter((usuario) => !usuario.active).length),
    conRoles: String(ordenadas.filter((usuario) => (usuario.roleIds?.length ?? 0) > 0).length),
  }

  return {
    titulo: "Miembros de la junta",
    filtros,
    columnas: columnas.map((columna) => ({ titulo: columna.titulo, alinear: "left" as const })),
    grupos: [{ titulo: null, filas: ordenadas.map((usuario) => columnas.map((columna) => valores[columna.id](usuario))) }],
    cifras: CIFRAS_USUARIOS.filter((cifra) => cfg.cifras.includes(cifra.id)).map((cifra) => ({ titulo: cifra.titulo, valor: cifras[cifra.id] })),
  }
}
