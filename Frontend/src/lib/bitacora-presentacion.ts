import { lempiras } from "@/lib/modulos/formato"

/** Categoría de la acción que calcula el servidor (una sola clasificación para el color y el filtro). */
export type CategoriaAccion = "sesion" | "creacion" | "edicion" | "anulacion"

/** Color de cada categoría con los tokens del tema: se distinguen sin salirse de la paleta del sitio. */
export const CATEGORIAS: Record<CategoriaAccion, { etiqueta: string; clase: string }> = {
  creacion: { etiqueta: "Creación", clase: "border-transparent bg-success/10 text-success dark:bg-success/20" },
  edicion: { etiqueta: "Edición", clase: "border-transparent bg-warning/10 text-warning dark:bg-warning/20" },
  anulacion: { etiqueta: "Anulación", clase: "border-transparent bg-destructive/10 text-destructive dark:bg-destructive/20" },
  sesion: { etiqueta: "Sesión", clase: "border-transparent bg-primary/10 text-primary dark:bg-primary/20" },
}

export const MODULOS: Record<string, string> = {
  security: "Seguridad", cobros: "Cobros", finanzas: "Finanzas", operacion: "Abonados y conexiones", catalogos: "Catálogos",
  juntas: "Juntas", reclamos: "Reclamos", servicio: "Servicio", invitaciones: "Invitaciones", registro: "Registro de juntas",
  foto_perfil: "Fotos de perfil", sello_recibo: "Sello de recibos", sin_clasificar: "Sin clasificar",
}

const ETIQUETAS_ACCION: Record<string, string> = {
  LOGIN: "Inicio de sesión", LOGOUT: "Cierre de sesión", REFRESH: "Sesión renovada", REFRESH_REUTILIZADO: "Sesión revocada por reutilización",
  CAMBIO_PASSWORD: "Cambio de contraseña", SOLICITUD_RECUPERACION: "Recuperación solicitada", RESET_PASSWORD: "Contraseña restablecida",
  RESET_PASSWORD_ADMIN: "Contraseña restablecida por el administrador",
  CREAR_USUARIO: "Usuario creado", EDITAR_USUARIO: "Usuario editado", ESTADO_USUARIO: "Estado de cuenta modificado", ASIGNAR_ROLES: "Roles asignados",
  CREAR_ROL: "Rol creado", EDITAR_ROL: "Rol editado", ESTADO_ROL: "Estado del rol modificado", ASIGNAR_PERMISOS_ROL: "Permisos de rol modificados", EDITAR_PERFIL: "Perfil editado",
  CREAR_JUNTA: "Junta creada", EDITAR_JUNTA: "Junta editada", ESTADO_JUNTA: "Estado de la junta modificado", CONFIGURAR_JUNTA: "Junta configurada",
  CREAR_SECTOR: "Sector creado", EDITAR_SECTOR: "Sector editado", ESTADO_SECTOR: "Estado del sector modificado",
  CREAR_CALLE: "Calle creada", EDITAR_CALLE: "Calle editada", ESTADO_CALLE: "Estado de la calle modificado",
  CREAR_TIPO_TARIFA: "Tipo de tarifa creado", EDITAR_TIPO_TARIFA: "Tipo de tarifa editado", ESTADO_TIPO_TARIFA: "Estado del tipo de tarifa modificado",
  CREAR_TARIFA: "Tarifa creada", EDITAR_TARIFA: "Tarifa editada", CANCELAR_TARIFA: "Tarifa cancelada", EDITAR_EXCEPCION_TARIFA: "Excepción de tarifa modificada",
  CONFIGURAR_DISTRIBUCION: "Distribución configurada", CREAR_TURNO: "Turno creado", EDITAR_TURNO: "Turno editado", CANCELAR_TURNO: "Turno cancelado", GENERAR_DISTRIBUCION: "Distribución generada",
  PAGO_REGISTRADO: "Pago registrado", PAGO_ANULADO: "Pago anulado", PAGO_VERIFICADO: "Pago verificado", PAGO_RECHAZADO: "Pago rechazado",
  REGISTRAR_GASTO: "Gasto registrado", ANULAR_MOVIMIENTO: "Movimiento anulado", REGISTRAR_SALDO_CORTE: "Saldo de corte registrado",
  GENERAR_MENSUALIDADES: "Mensualidades generadas", GENERAR_CARGOS_ANTICIPADOS: "Cargos anticipados generados", CREAR_CARGO_PEGUE: "Cargo de pegue creado", ANULAR_CARGO: "Cargo anulado",
  CONEXION_SUSPENDIDA: "Conexión suspendida", CONEXION_RECONECTADA: "Conexión reconectada", INTENTAR_RECONEXION: "Reconexión pendiente de pago",
  CREAR_ABONADO: "Abonado creado", EDITAR_ABONADO: "Abonado editado", ESTADO_ABONADO: "Estado del abonado modificado",
  CREAR_CONEXION: "Conexión creada", EDITAR_CONEXION: "Conexión editada", ACTIVAR_CONEXION: "Conexión activada", CANCELAR_CONEXION: "Conexión cancelada",
  CREAR_CUENTA_BANCARIA: "Cuenta bancaria creada", EDITAR_CUENTA_BANCARIA: "Cuenta bancaria editada", ESTADO_CUENTA_BANCARIA: "Estado de la cuenta bancaria modificado",
  CREAR_CATEGORIA_FINANCIERA: "Categoría financiera creada", EDITAR_CATEGORIA_FINANCIERA: "Categoría financiera editada",
  ESTADO_CATEGORIA_FINANCIERA: "Estado de la categoría financiera modificado", ACTUALIZAR_MAPEO_CARGO: "Destino contable actualizado",
  CREAR_RECLAMO: "Reclamo creado", EDITAR_RECLAMO: "Reclamo editado", RESPONDER_RECLAMO: "Reclamo respondido", FOTO_RECLAMO: "Foto del reclamo modificada",
  CREAR_INVITACION: "Invitación creada", REENVIAR_INVITACION: "Invitación reenviada", REVOCAR_INVITACION: "Invitación revocada", ACEPTAR_INVITACION: "Invitación aceptada",
  CARGAR_SELLO_JUNTA: "Sello cargado", QUITAR_SELLO_JUNTA: "Sello quitado", FOTO_PERFIL_ACTUALIZAR: "Foto de perfil actualizada", FOTO_PERFIL_ELIMINAR: "Foto de perfil eliminada",
  APROBAR_REGISTRO_JUNTA: "Registro de junta aprobado", RECHAZAR_REGISTRO_JUNTA: "Registro de junta rechazado",
  CREAR_INTERRUPCION: "Interrupción creada", EDITAR_INTERRUPCION: "Interrupción editada", CREAR_MANTENIMIENTO: "Mantenimiento creado",
  EDITAR_MANTENIMIENTO: "Mantenimiento editado", SUBIR_FOTO_MANTENIMIENTO: "Foto de mantenimiento subida",
}

/** Texto legible de la acción; si no está en el diccionario, se humaniza el código («CREAR_SECTOR» → «Crear sector»). */
export function etiquetaAccion(accion: string): string {
  if (ETIQUETAS_ACCION[accion]) return ETIQUETAS_ACCION[accion]
  const texto = accion.toLowerCase().replaceAll("_", " ")
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

const ENTIDADES: Record<string, string> = {
  usuarios: "usuario", usuarios_roles: "roles del usuario", roles: "rol", juntas: "junta", sectores: "sector", calles: "calle",
  tipos_tarifa: "tipo de tarifa", tarifas: "tarifa", auth_sesiones: "sesión", distribucion_programada: "turno de distribución",
  abonados: "abonado", conexiones: "conexión", pagos: "pago", cargos: "cargo", movimientos: "movimiento", cuentas_bancarias: "cuenta bancaria",
  categorias_financieras: "categoría financiera", mapeo_cargo_categoria: "destino contable", saldos_bancarios: "saldo de corte",
  reclamos: "reclamo", mantenimientos: "mantenimiento", interrupciones: "interrupción", invitaciones: "invitación",
  solicitudes_registro_junta: "solicitud de registro", usuarios_fotos: "foto de perfil", juntas_sellos: "sello de la junta",
}

const CAMPOS: Record<string, string> = {
  montoMensual: "monto mensual", vigenteDesde: "inicio de vigencia", vigenteHasta: "fin de vigencia", direccion: "dirección",
  telefono: "teléfono", tipoTarifaId: "tipo de tarifa", estado: "estado", motivo: "motivo", nombre: "nombre", correo: "correo",
  foto: "foto", sello: "sello", tipoTarifaAnterior: "tipo de tarifa anterior", tipoTarifaNueva: "tipo de tarifa nuevo",
  activo: "activo", activa: "activa", sectorId: "sector", calleId: "calle", terceraEdad: "tercera edad", tieneCisterna: "cisterna",
  requisitosCompletos: "requisitos completos", requiereTerceraEdad: "requiere tercera edad", requiereCisterna: "requiere cisterna",
  excepcionTarifaId: "excepción de tarifa", mesesSuspension: "meses para suspender", diaVencimientoMes: "día de vencimiento",
  costoReconexion: "costo de reconexión", costoPegue: "costo de pegue", codigo: "código",
  categoria: "categoría", conexionId: "conexión", respondidoPor: "respondido por", titulo: "título", fechaReporte: "fecha de reporte",
  fechaResolucion: "fecha de resolución", fechaInicio: "inicio", fechaFin: "fin", medioNotificacion: "medio de aviso", notificada: "avisada",
  programada: "programada", costo: "costo", banco: "banco", alias: "alias", saldoInicial: "saldo inicial", categoriaId: "categoría contable",
  descripcion: "descripción", horaInicio: "hora de inicio", horaFin: "hora de fin", cicloDias: "días del ciclo",
  horasTurno: "horas por turno", fechaBase: "fecha base", fecha: "fecha",
  estado_verificacion: "verificación", meses_adeudados: "meses adeudados", recibo: "recibo", total: "total",
}

/** Nombre legible de un campo: del diccionario o, si no está, de su nombre en camelCase o snake_case. */
export function etiquetaCampo(campo: string): string {
  if (CAMPOS[campo]) return CAMPOS[campo]
  return campo.replace(/([A-Z])/g, " $1").replaceAll("_", " ").trim().toLowerCase()
}

export type Cambio = { campo: string; antes: unknown; despues: unknown }

/** Lee `detalle.cambios` (antes y después) si el servidor lo trae; lo que no tenga la forma esperada se ignora. */
export function leerCambios(detalle: Record<string, unknown>): Cambio[] {
  const crudo = detalle.cambios
  if (!Array.isArray(crudo)) return []
  return crudo.flatMap((c) => (c && typeof c === "object" && typeof (c as { campo?: unknown }).campo === "string"
    ? [{ campo: (c as Cambio).campo, antes: (c as Cambio).antes ?? null, despues: (c as Cambio).despues ?? null }] : []))
}

export function leerCampos(detalle: Record<string, unknown>): string[] {
  return Array.isArray(detalle.fields) ? detalle.fields.filter((f): f is string => typeof f === "string") : []
}

/** Valor legible: «sin valor», sí/no, dinero con lempiras cuando el campo es un importe, o el texto tal cual. */
export function valorLegible(campo: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "sin valor"
  if (typeof valor === "boolean") return valor ? "sí" : "no"
  if (typeof valor === "string" && /^-?\d+\.\d{2}$/.test(valor) && /monto|total|saldo|costo|importe/i.test(campo)) return lempiras(valor)
  if (typeof valor === "string" && /^estado/.test(campo)) return valor.replaceAll("_", " ")
  return String(valor)
}

function lista(items: string[]) {
  return items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`
}

/** Frase corta de lo que ocurrió: el qué (entidad y registro) y el cambio si se conoce. La acción ya la dice la insignia. */
export function describir(e: { accion: string; categoria: CategoriaAccion; tabla: string | null; registro: string | null; detalle: Record<string, unknown>; persona: string | null }): string {
  if (e.categoria === "sesion") return e.persona ? `${etiquetaAccion(e.accion)} de ${e.persona}.` : `${etiquetaAccion(e.accion)}.`
  const entidad = e.tabla ? ENTIDADES[e.tabla] ?? e.tabla.replaceAll("_", " ") : "registro"
  const cabeza = `${entidad.charAt(0).toUpperCase()}${entidad.slice(1)}${e.registro ? ` n.º ${e.registro}` : ""}`
  const cambios = leerCambios(e.detalle)
  if (cambios.length > 0) {
    return `${cabeza}: ${cambios.map((c) => `se modificó ${etiquetaCampo(c.campo)}, antes ${valorLegible(c.campo, c.antes)} y ahora ${valorLegible(c.campo, c.despues)}`).join("; ")}.`
  }
  const campos = leerCampos(e.detalle)
  if (campos.length > 0) return `${cabeza}. Campos modificados: ${lista(campos.map(etiquetaCampo))}.`
  if (Array.isArray(e.detalle.roleIds)) return `${cabeza}. Roles asignados: ${e.detalle.roleIds.length}.`
  if (typeof e.detalle.active === "boolean") return `${cabeza}. Quedó ${e.detalle.active ? "activo" : "inactivo"}.`
  // Suspensión de una conexión: el servidor entrega el motivo y si fue forzada (sin pasar por el umbral de mora).
  if (typeof e.detalle.motivo === "string" && e.detalle.motivo !== "") return `${cabeza}. ${e.detalle.forzada === true ? "Suspensión forzada. " : ""}Motivo: ${e.detalle.motivo}.`
  return `${cabeza}.`
}

/**
 * Categoría de una acción para agrupar el filtro. Es la misma regla que aplica el servidor al clasificar cada evento
 * (Backend/src/modules/bitacora/bitacora.repository.ts); el servidor es la fuente de verdad del color y del filtro.
 */
export function categoriaDeAccion(accion: string): CategoriaAccion {
  if (["LOGIN", "LOGOUT", "REFRESH", "REFRESH_REUTILIZADO", "CAMBIO_PASSWORD", "SOLICITUD_RECUPERACION", "RESET_PASSWORD"].includes(accion)) return "sesion"
  if (/^(ANULAR|CANCELAR|QUITAR|ELIMINAR|REVOCAR|RECHAZAR)_/.test(accion) || /_(ELIMINAR|ANULADO|RECHAZADO|SUSPENDIDA)$/.test(accion)) return "anulacion"
  if (/^(CREAR|REGISTRAR|APROBAR|ACEPTAR|ACTIVAR|GENERAR|CARGAR|SUBIR|IMPORTACION)_/.test(accion) || ["PAGO_REGISTRADO", "INFRACCION_REGISTRADA"].includes(accion)) return "creacion"
  return "edicion"
}

export const ACCIONES_BITACORA = [
  "LOGIN", "LOGOUT", "REFRESH", "REFRESH_REUTILIZADO", "CAMBIO_PASSWORD", "SOLICITUD_RECUPERACION", "RESET_PASSWORD", "CREAR_USUARIO", "EDITAR_USUARIO",
  "ESTADO_USUARIO", "ASIGNAR_ROLES", "CREAR_ROL", "EDITAR_ROL", "EDITAR_PERFIL", "CREAR_JUNTA", "EDITAR_JUNTA", "ESTADO_JUNTA", "CONFIGURAR_JUNTA",
  "CREAR_SECTOR", "EDITAR_SECTOR", "ESTADO_SECTOR", "CREAR_CALLE", "EDITAR_CALLE", "ESTADO_CALLE", "CREAR_TIPO_TARIFA", "EDITAR_TIPO_TARIFA",
  "ESTADO_TIPO_TARIFA", "CREAR_TARIFA", "EDITAR_TARIFA", "CONFIGURAR_DISTRIBUCION", "CREAR_TURNO", "EDITAR_TURNO", "CANCELAR_TURNO", "GENERAR_DISTRIBUCION",
  "PAGO_REGISTRADO", "PAGO_ANULADO", "PAGO_VERIFICADO", "PAGO_RECHAZADO", "REGISTRAR_GASTO", "ANULAR_MOVIMIENTO", "REGISTRAR_SALDO_CORTE",
  "GENERAR_MENSUALIDADES", "GENERAR_CARGOS_ANTICIPADOS", "CREAR_CARGO_PEGUE", "ANULAR_CARGO", "CONEXION_SUSPENDIDA", "CONEXION_RECONECTADA",
  "INTENTAR_RECONEXION", "CREAR_ABONADO", "EDITAR_ABONADO", "ESTADO_ABONADO", "CREAR_CONEXION", "EDITAR_CONEXION", "ACTIVAR_CONEXION",
  "CANCELAR_CONEXION", "EDITAR_EXCEPCION_TARIFA", "CANCELAR_TARIFA", "ASIGNAR_PERMISOS_ROL", "ESTADO_ROL", "RESET_PASSWORD_ADMIN",
  "CREAR_CUENTA_BANCARIA", "EDITAR_CUENTA_BANCARIA", "ESTADO_CUENTA_BANCARIA", "CREAR_CATEGORIA_FINANCIERA", "EDITAR_CATEGORIA_FINANCIERA",
  "ESTADO_CATEGORIA_FINANCIERA", "ACTUALIZAR_MAPEO_CARGO", "CREAR_RECLAMO", "EDITAR_RECLAMO", "RESPONDER_RECLAMO", "FOTO_RECLAMO", "CREAR_INVITACION",
  "REENVIAR_INVITACION", "REVOCAR_INVITACION", "ACEPTAR_INVITACION", "CARGAR_SELLO_JUNTA", "QUITAR_SELLO_JUNTA", "FOTO_PERFIL_ACTUALIZAR",
  "FOTO_PERFIL_ELIMINAR", "APROBAR_REGISTRO_JUNTA", "RECHAZAR_REGISTRO_JUNTA", "CREAR_INTERRUPCION", "EDITAR_INTERRUPCION", "CREAR_MANTENIMIENTO",
  "EDITAR_MANTENIMIENTO", "SUBIR_FOTO_MANTENIMIENTO",
]

const ORDEN_CATEGORIAS: CategoriaAccion[] = ["creacion", "edicion", "anulacion", "sesion"]
export const ACCIONES_POR_CATEGORIA = ORDEN_CATEGORIAS.map((categoria) => ({
  categoria,
  acciones: ACCIONES_BITACORA.filter((accion) => categoriaDeAccion(accion) === categoria)
    .sort((a, b) => etiquetaAccion(a).localeCompare(etiquetaAccion(b), "es")),
}))

export type Periodo = "hoy" | "semana" | "mes"
export const PERIODOS: Record<Periodo, string> = { hoy: "Hoy", semana: "Esta semana", mes: "Este mes" }

/** Rango de fechas de un periodo respecto de `ahora`: el día, la semana de lunes a domingo o el mes calendario. */
export function rangoPeriodo(periodo: Periodo, ahora: Date = new Date()): { from: Date; to: Date } {
  const dia = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
  if (periodo === "hoy") return { from: dia, to: dia }
  if (periodo === "semana") {
    const lunes = new Date(dia)
    lunes.setDate(dia.getDate() - ((dia.getDay() + 6) % 7))
    const domingo = new Date(lunes)
    domingo.setDate(lunes.getDate() + 6)
    return { from: lunes, to: domingo }
  }
  return { from: new Date(dia.getFullYear(), dia.getMonth(), 1), to: new Date(dia.getFullYear(), dia.getMonth() + 1, 0) }
}

/** «Administrador» o «Administrador +2»: el primer rol y cuántos más tiene. */
export function rolCorto(roles: string[]): string {
  if (roles.length === 0) return "Sin rol"
  return roles.length === 1 ? roles[0]! : `${roles[0]} +${roles.length - 1}`
}
