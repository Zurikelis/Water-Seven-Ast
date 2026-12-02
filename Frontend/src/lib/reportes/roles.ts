import type { ApiRole } from "@/lib/api"
import type { ReporteTabla } from "./tipos"

export type EstadoRoles = "todos" | "activos" | "inactivos"
export type CapacidadRoles = "todas" | "con" | "sin"
export type OrdenRoles = "defecto" | "name-asc" | "name-desc" | "active-desc"

export const SIN_PERMISOS_ROLES = "Sin administración de usuarios"

export const COLUMNAS_ROLES = [
  { id: "nombre", titulo: "Rol", obligatoria: true, defecto: true },
  { id: "descripcion", titulo: "Descripción", defecto: true },
  { id: "estado", titulo: "Estado", obligatoria: true, defecto: true },
  { id: "cantidadPermisos", titulo: "N.º de permisos", defecto: true },
  { id: "permisos", titulo: "Permisos asignados", defecto: false },
] as const

export const CIFRAS_ROLES = [
  { id: "total", titulo: "Roles", defecto: true },
  { id: "activos", titulo: "Activos", defecto: true },
  { id: "inactivos", titulo: "Inactivos", defecto: true },
  { id: "conPermisos", titulo: "Con permisos", defecto: false },
  { id: "sinPermisos", titulo: "Sin permisos", defecto: false },
] as const

export const ORDENES_ROLES: Record<OrdenRoles, string> = {
  defecto: "Orden del servidor",
  "name-asc": "Nombre A–Z",
  "name-desc": "Nombre Z–A",
  "active-desc": "Activos primero",
}

export type ConfigRoles = {
  busqueda: string
  estado: EstadoRoles
  capacidad: CapacidadRoles
  columnas: string[]
  cifras: string[]
  orden: OrdenRoles
  mostrarFiltros: boolean
  encabezadoJunta: boolean
  orientacion: "vertical" | "horizontal"
}

export const configInicialRoles = (parcial: Partial<ConfigRoles> = {}): ConfigRoles => ({
  busqueda: "",
  estado: "todos",
  capacidad: "todas",
  columnas: COLUMNAS_ROLES.filter((columna) => columna.defecto).map((columna) => columna.id),
  cifras: CIFRAS_ROLES.filter((cifra) => cifra.defecto).map((cifra) => cifra.id),
  orden: "defecto",
  mostrarFiltros: true,
  encabezadoJunta: true,
  orientacion: "vertical",
  ...parcial,
})

const comparar = (a: string, b: string) => a.localeCompare(b, "es")

export function armarReporteRoles(cfg: ConfigRoles, roles: ApiRole[], juntaNombre: string): ReporteTabla {
  const query = cfg.busqueda.trim().toLowerCase()
  const filtrados = roles.filter((role) =>
    (!query || [role.name, role.description ?? ""].some((valor) => valor.toLowerCase().includes(query))) &&
    (cfg.estado === "todos" || (cfg.estado === "activos") === role.active) &&
    (cfg.capacidad === "todas" || (cfg.capacidad === "con") === (role.permissions.length > 0)),
  )
  const ordenados = [...filtrados]
  if (cfg.orden === "name-asc") ordenados.sort((a, b) => comparar(a.name, b.name))
  else if (cfg.orden === "name-desc") ordenados.sort((a, b) => comparar(b.name, a.name))
  else if (cfg.orden === "active-desc") ordenados.sort((a, b) => Number(b.active) - Number(a.active))

  const columnas = COLUMNAS_ROLES.filter((columna) =>
    ("obligatoria" in columna && columna.obligatoria) || cfg.columnas.includes(columna.id),
  )
  const valores: Record<(typeof COLUMNAS_ROLES)[number]["id"], (role: ApiRole) => string> = {
    nombre: (role) => role.name,
    descripcion: (role) => role.description || "—",
    estado: (role) => role.active ? "Activo" : "Inactivo",
    cantidadPermisos: (role) => String(role.permissions.length),
    permisos: (role) => role.permissions.join(", ") || SIN_PERMISOS_ROLES,
  }

  const filtros: string[] = []
  if (cfg.mostrarFiltros) {
    filtros.push(`Junta: ${juntaNombre}`)
    if (cfg.busqueda.trim()) filtros.push(`Búsqueda: «${cfg.busqueda.trim()}»`)
    if (cfg.estado !== "todos") filtros.push(`Estado: ${cfg.estado}`)
    if (cfg.capacidad !== "todas") filtros.push(`Capacidades: ${cfg.capacidad === "con" ? "Con permisos" : SIN_PERMISOS_ROLES}`)
    if (cfg.orden !== "defecto") filtros.push(`Orden: ${ORDENES_ROLES[cfg.orden]}`)
  }

  const cifras: Record<(typeof CIFRAS_ROLES)[number]["id"], string> = {
    total: String(ordenados.length),
    activos: String(ordenados.filter((role) => role.active).length),
    inactivos: String(ordenados.filter((role) => !role.active).length),
    conPermisos: String(ordenados.filter((role) => role.permissions.length > 0).length),
    sinPermisos: String(ordenados.filter((role) => role.permissions.length === 0).length),
  }

  return {
    titulo: "Roles y permisos",
    filtros,
    columnas: columnas.map((columna) => ({
      titulo: columna.titulo,
      alinear: columna.id === "cantidadPermisos" ? "right" as const : "left" as const,
    })),
    grupos: [{
      titulo: null,
      filas: ordenados.map((role) => columnas.map((columna) => valores[columna.id](role))),
    }],
    cifras: CIFRAS_ROLES.filter((cifra) => cfg.cifras.includes(cifra.id)).map((cifra) => ({
      titulo: cifra.titulo,
      valor: cifras[cifra.id],
    })),
  }
}
