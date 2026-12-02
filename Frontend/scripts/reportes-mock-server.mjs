import { createServer } from "node:http"

const host = "127.0.0.1"
const port = 3101
const frontendOrigin = "http://127.0.0.1:5173"
const demoCookie = "water7_reportes_demo=1"
const demoAccessToken = "water7-reportes-demo"
const demoRootCookie = "water7_reportes_root=1"
const demoRootAccessToken = "water7-reportes-root"
const demoJunta = {
  id: 1,
  name: "Vista previa local · datos ficticios",
  active: true,
}
const demoMembership = {
  id: demoJunta.id,
  name: demoJunta.name,
  roles: [{ id: 4, name: "Administrador" }],
  permissions: ["usuarios.ver", "roles.ver", "juntas.ver", "reclamos.ver", "invitaciones.ver", "bitacora.ver"],
}
const demoSession = {
  accessToken: demoAccessToken,
  expiresIn: 3600,
  user: {
    id: 1,
    dni: "0801-••••-•••••",
    username: "demo.frontend",
    email: "demo.frontend@example.test",
    name: "Cuenta de demostración",
    active: true,
    juntaId: demoJunta.id,
    firstName: "Cuenta",
    middleName: "",
    lastName: "Demostración",
    secondLastName: "",
    superadmin: false,
    mustChangePassword: false,
  },
  juntas: [demoMembership],
}
const demoRootSession = {
  ...demoSession,
  accessToken: demoRootAccessToken,
  user: {
    ...demoSession.user,
    id: 2,
    username: "demo.root",
    email: "demo.root@example.test",
    name: "Superadmin ficticio",
    superadmin: true,
  },
}
const roles = [{
  id: 3,
  code: "admin_j1",
  name: "Administración demo",
  description: "Rol ficticio de solo lectura para previsualizar reportes.",
  permissions: ["usuarios.ver", "roles.ver", "juntas.ver"],
  juntaId: demoJunta.id,
  active: true,
}, {
  id: 4,
  code: "admin_j1_mock",
  name: "Administrador",
  description: "Rol ficticio para previsualizar localmente reportes de Reclamos, Invitaciones y Bitácora.",
  permissions: ["usuarios.ver", "roles.ver", "juntas.ver", "reclamos.ver", "invitaciones.ver", "bitacora.ver"],
  juntaId: demoJunta.id,
  active: true,
}, {
  id: 5,
  code: "operador_j1_mock",
  name: "Operación demo",
  description: "Rol ficticio inactivo sin capacidades.",
  permissions: [],
  juntaId: demoJunta.id,
  active: false,
}]
const usuarios = [
  { id: 10, dni: "0801-••••-•••••", username: "ana.perez", email: "ana.perez@example.test", name: "Ana Pérez", active: true, juntaId: 1, firstName: "Ana", middleName: "", lastName: "Pérez", secondLastName: "", superadmin: false, mustChangePassword: false, roleIds: [3] },
  { id: 11, dni: "0801-••••-•••••", username: "luis.garcia", email: "luis.garcia@example.test", name: "Luis García", active: true, juntaId: 1, firstName: "Luis", middleName: "", lastName: "García", secondLastName: "", superadmin: false, mustChangePassword: false, roleIds: [3] },
  { id: 12, dni: "0801-••••-•••••", username: "marta.lopez", email: "marta.lopez@example.test", name: "Marta López", active: false, juntaId: 1, firstName: "Marta", middleName: "", lastName: "López", secondLastName: "", superadmin: false, mustChangePassword: false, roleIds: [3] },
  { id: 13, dni: "0801-••••-•••••", username: "jorge.mejia", email: "jorge.mejia@example.test", name: "Jorge Mejía", active: true, juntaId: 1, firstName: "Jorge", middleName: "", lastName: "Mejía", secondLastName: "", superadmin: false, mustChangePassword: false, roleIds: [] },
]
const reclamos = [
  { reclamoId: 104, conexionId: 204, conexionCodigo: "CON-004", abonadoNombre: "Jorge Mejía", categoria: "reclamo", tipo: "calidad", descripcion: "El agua llega con sedimentos", estado: "rechazado", fecha: "2026-11-21T14:10:00-06:00", respuesta: "No se encontró una incidencia en la red.", fechaRespuesta: "2026-11-21T16:30:00-06:00", respondidoPor: 1, usuarioId: 1, tieneFoto: false, datosFormulario: {} },
  { reclamoId: 103, conexionId: 203, conexionCodigo: "CON-003", abonadoNombre: "Marta López", categoria: "consulta", tipo: "cobro", descripcion: "Consulta sobre el último recibo", estado: "resuelto", fecha: "2026-11-20T09:00:00-06:00", respuesta: "El recibo corresponde al consumo del mes.", fechaRespuesta: "2026-11-20T11:15:00-06:00", respondidoPor: 1, usuarioId: 1, tieneFoto: false, datosFormulario: {} },
  { reclamoId: 102, conexionId: 202, conexionCodigo: "CON-002", abonadoNombre: "Luis García", categoria: "solicitud", tipo: "sin_agua", descripcion: "Reporta falta de agua desde la mañana", estado: "en_proceso", fecha: "2026-11-19T08:20:00-06:00", respuesta: "Se programó una revisión de la línea.", fechaRespuesta: "2026-11-19T10:00:00-06:00", respondidoPor: 1, usuarioId: 1, tieneFoto: false, datosFormulario: {} },
  { reclamoId: 101, conexionId: 201, conexionCodigo: "CON-001", abonadoNombre: "Ana Pérez", categoria: "reclamo", tipo: "fuga", descripcion: "Fuga visible cerca del medidor", estado: "abierto", fecha: "2026-11-18T10:30:00-06:00", respuesta: null, fechaRespuesta: null, respondidoPor: null, usuarioId: 1, tieneFoto: true, datosFormulario: {} },
  { reclamoId: 100, conexionId: null, conexionCodigo: null, abonadoNombre: null, categoria: "consulta", tipo: "otro", descripcion: "Consulta general sobre el horario de distribución", estado: "abierto", fecha: "2026-11-17T13:45:00-06:00", respuesta: null, fechaRespuesta: null, respondidoPor: null, usuarioId: 1, tieneFoto: false, datosFormulario: {} },
]
const invitaciones = [
  { invitacionId: 104, email: "luz.mejia@example.test", roleIds: [4], estado: "pendiente", creadaEn: "2026-11-22T09:00:00-06:00", expiraEn: "2026-11-29T09:00:00-06:00", aceptadaEn: null, revocadaEn: null, invitadaPor: { usuarioId: 1, nombre: "Cuenta de demostración" }, envios: 2, ultimoEnvioEn: "2026-11-22T11:15:00-06:00", usuarioId: null, mensaje: null },
  { invitacionId: 103, email: "roberto.sosa@example.test", roleIds: [3], estado: "aceptada", creadaEn: "2026-11-18T10:30:00-06:00", expiraEn: "2026-11-25T10:30:00-06:00", aceptadaEn: "2026-11-19T08:20:00-06:00", revocadaEn: null, invitadaPor: { usuarioId: 1, nombre: "Cuenta de demostración" }, envios: 1, ultimoEnvioEn: "2026-11-18T10:30:00-06:00", usuarioId: 14, mensaje: null },
  { invitacionId: 102, email: "ana.garcia@example.test", roleIds: [4], estado: "vencida", creadaEn: "2026-11-10T14:00:00-06:00", expiraEn: "2026-11-17T14:00:00-06:00", aceptadaEn: null, revocadaEn: null, invitadaPor: { usuarioId: 1, nombre: "Cuenta de demostración" }, envios: 1, ultimoEnvioEn: "2026-11-10T14:00:00-06:00", usuarioId: null, mensaje: null },
  { invitacionId: 101, email: "carlos.pineda@example.test", roleIds: [3], estado: "revocada", creadaEn: "2026-11-08T08:45:00-06:00", expiraEn: "2026-11-15T08:45:00-06:00", aceptadaEn: null, revocadaEn: "2026-11-09T12:15:00-06:00", invitadaPor: { usuarioId: 1, nombre: "Cuenta de demostración" }, envios: 1, ultimoEnvioEn: "2026-11-08T08:45:00-06:00", usuarioId: null, mensaje: null },
]
const resumenReclamos = {
  abiertos: reclamos.filter((reclamo) => reclamo.estado === "abierto").length,
  enProceso: reclamos.filter((reclamo) => reclamo.estado === "en_proceso").length,
  resueltos: reclamos.filter((reclamo) => reclamo.estado === "resuelto").length,
  rechazados: reclamos.filter((reclamo) => reclamo.estado === "rechazado").length,
}
const eventosBitacora = [
  { id: "205", juntaId: 1, usuarioId: 2, accion: "EDITAR_ROL", tabla: "roles", registroId: "4", fecha: "2026-11-23 08:30:00-06:00", ipOrigen: "192.0.2.10", modulo: "security", categoria: "edicion", detalle: { fields: ["name"] }, usuario: { nombre: "Ana Pérez", correo: "ana.perez@example.test", roles: ["Superadministrador"] }, junta: { nombre: demoJunta.name } },
  { id: "204", juntaId: 1, usuarioId: 1, accion: "CREAR_INVITACION", tabla: "invitaciones", registroId: "104", fecha: "2026-11-22 15:10:00-06:00", ipOrigen: "192.0.2.11", modulo: "invitaciones", categoria: "creacion", detalle: { fields: ["email", "roles"] }, usuario: { nombre: "Cuenta de demostración", correo: "demo.frontend@example.test", roles: ["Administrador"] }, junta: { nombre: demoJunta.name } },
  { id: "203", juntaId: 1, usuarioId: 1, accion: "PAGO_REGISTRADO", tabla: "pagos", registroId: "83", fecha: "2026-11-22 12:45:00-06:00", ipOrigen: "192.0.2.12", modulo: "cobros", categoria: "creacion", detalle: { fields: ["total"] }, usuario: { nombre: "Cuenta de demostración", correo: "demo.frontend@example.test", roles: ["Administrador"] }, junta: { nombre: demoJunta.name } },
  { id: "202", juntaId: 1, usuarioId: 2, accion: "PAGO_ANULADO", tabla: "pagos", registroId: "71", fecha: "2026-11-21 10:20:00-06:00", ipOrigen: "192.0.2.13", modulo: "cobros", categoria: "anulacion", detalle: { fields: ["anulado"] }, usuario: { nombre: "Ana Pérez", correo: "ana.perez@example.test", roles: ["Superadministrador"] }, junta: { nombre: demoJunta.name } },
  { id: "201", juntaId: 1, usuarioId: null, accion: "GENERAR_MENSUALIDADES", tabla: "cargos", registroId: null, fecha: "2026-11-20 09:00:00-06:00", ipOrigen: null, modulo: "cobros", categoria: "creacion", detalle: {}, usuario: null, junta: { nombre: demoJunta.name } },
  { id: "200", juntaId: 1, usuarioId: 1, accion: "LOGIN", tabla: "auth_sesiones", registroId: "15", fecha: "2026-11-19 08:00:00-06:00", ipOrigen: "192.0.2.14", modulo: "security", categoria: "sesion", detalle: {}, usuario: { nombre: "Cuenta de demostración", correo: "demo.frontend@example.test", roles: ["Administrador"] }, junta: { nombre: demoJunta.name } },
]

function json(response, status, value, headers = {}) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers })
  response.end(JSON.stringify(value))
}

function cors(request, response) {
  const origin = request.headers.origin
  if (origin && origin !== frontendOrigin) return false
  response.setHeader("Access-Control-Allow-Origin", frontendOrigin)
  response.setHeader("Access-Control-Allow-Credentials", "true")
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
  response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type")
  response.setHeader("Vary", "Origin")
  return true
}

async function leerCuerpo(request) {
  let contenido = ""
  for await (const parte of request) {
    contenido += parte
    if (contenido.length > 16_384) throw new Error("Cuerpo demasiado grande")
  }
  return contenido ? JSON.parse(contenido) : {}
}

function autenticado(request) {
  return [demoAccessToken, demoRootAccessToken].some((token) => request.headers.authorization === `Bearer ${token}`)
}

function esSuperadmin(request) {
  return request.headers.authorization === `Bearer ${demoRootAccessToken}`
}

async function atender(request, response) {
  if (!cors(request, response)) return json(response, 403, { error: { code: "FORBIDDEN", message: "Origen no permitido" } })
  if (request.method === "OPTIONS") {
    response.writeHead(204)
    return response.end()
  }

  const url = new URL(request.url ?? "/", `http://${host}:${port}`)
  const path = url.pathname

  if (path === "/health" && request.method === "GET") return json(response, 200, { version: "demo-local" })
  if (path === "/auth/login" && request.method === "POST") {
    const body = await leerCuerpo(request)
    if (body.login === "demo.root" && body.password === "VistaPrevia2026!") {
      return json(response, 200, demoRootSession, { "Set-Cookie": `${demoRootCookie}; HttpOnly; SameSite=Lax; Path=/` })
    }
    if (body.login !== "demo.frontend" || body.password !== "VistaPrevia2026!") {
      return json(response, 401, { error: { code: "UNAUTHORIZED", message: "Credenciales inválidas" } })
    }
    return json(response, 200, demoSession, { "Set-Cookie": `${demoCookie}; HttpOnly; SameSite=Lax; Path=/` })
  }
  if (path === "/auth/refresh" && request.method === "POST") {
    const cookies = request.headers.cookie?.split(";").map((cookie) => cookie.trim()) ?? []
    if (cookies.includes(demoRootCookie)) return json(response, 200, demoRootSession)
    if (cookies.includes(demoCookie)) return json(response, 200, demoSession)
    return json(response, 401, { error: { code: "UNAUTHORIZED", message: "Sesión no válida o vencida" } })
  }
  if (path === "/auth/logout" && request.method === "POST") {
    return json(response, 200, { message: "Sesión demo cerrada" }, { "Set-Cookie": [
      `${demoCookie}; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
      `${demoRootCookie}; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
    ] })
  }
  if (!autenticado(request)) return json(response, 401, { error: { code: "UNAUTHORIZED", message: "Inicia sesión en la vista previa local" } })

  if (path === "/juntas" && request.method === "GET") return json(response, 200, [demoJunta])
  if (path === "/juntas/1" && request.method === "GET") {
    return json(response, 200, { juntaId: 1, nombre: demoJunta.name, direccion: "Datos de prueba; no corresponde a una junta real", personeriaJuridica: null, telefono: null, correo: null, logoBase64: null })
  }
  if (path === "/roles" && request.method === "GET") {
    if (!esSuperadmin(request)) return json(response, 403, { error: { code: "FORBIDDEN", message: "Solo superadmin puede ver todos los roles" } })
    return json(response, 200, roles)
  }
  if (path === "/juntas/1/roles" && request.method === "GET") return json(response, 200, roles)
  if (path === "/permisos" && request.method === "GET") {
    return json(response, 200, ["usuarios.ver", "roles.ver", "juntas.ver", "reclamos.ver", "invitaciones.ver", "abonados.ver", "conexiones.ver", "bitacora.ver"].map((code, id) => ({ id: id + 1, code, description: "Permiso ficticio de vista previa" })))
  }
  if (path === "/juntas/1/usuarios" && request.method === "GET") {
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 25, 1), 100)
    const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0)
    return json(response, 200, usuarios.slice(offset, offset + limit))
  }
  if (path === "/juntas/1/reclamos" && request.method === "GET") {
    const q = url.searchParams.get("q")?.toLocaleLowerCase("es") ?? ""
    const estado = url.searchParams.get("estado")
    const categoria = url.searchParams.get("categoria")
    const tipo = url.searchParams.get("tipo")
    const desde = url.searchParams.get("desde")
    const hasta = url.searchParams.get("hasta")
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 25, 1), 100)
    const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0)
    const encontrados = reclamos
      .filter((reclamo) => !estado || reclamo.estado === estado)
      .filter((reclamo) => !categoria || reclamo.categoria === categoria)
      .filter((reclamo) => !tipo || reclamo.tipo === tipo)
      .filter((reclamo) => !desde || reclamo.fecha.slice(0, 10) >= desde)
      .filter((reclamo) => !hasta || reclamo.fecha.slice(0, 10) <= hasta)
      .filter((reclamo) => !q || `${reclamo.descripcion} ${reclamo.abonadoNombre ?? ""} ${reclamo.conexionCodigo ?? ""}`.toLocaleLowerCase("es").includes(q))
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.reclamoId - a.reclamoId)
    return json(response, 200, { items: encontrados.slice(offset, offset + limit), total: encontrados.length, resumen: resumenReclamos })
  }
  if (path === "/juntas/1/invitaciones" && request.method === "GET") {
    const q = url.searchParams.get("q")?.toLocaleLowerCase("es") ?? ""
    const estado = url.searchParams.get("estado")
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 25, 1), 100)
    const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0)
    const encontrados = invitaciones
      .filter((invitacion) => !estado || invitacion.estado === estado)
      .filter((invitacion) => !q || invitacion.email.toLocaleLowerCase("es").includes(q))
      .sort((a, b) => b.creadaEn.localeCompare(a.creadaEn) || b.invitacionId - a.invitacionId)
    const resumen = {
      total: invitaciones.length,
      pendientes: invitaciones.filter((invitacion) => invitacion.estado === "pendiente").length,
      aceptadas: invitaciones.filter((invitacion) => invitacion.estado === "aceptada").length,
      vencidas: invitaciones.filter((invitacion) => invitacion.estado === "vencida").length,
      revocadas: invitaciones.filter((invitacion) => invitacion.estado === "revocada").length,
    }
    return json(response, 200, { items: encontrados.slice(offset, offset + limit), total: encontrados.length, resumen })
  }
  if ((path === "/juntas/1/bitacora" || path === "/juntas/1/bitacora/resumen") && request.method === "GET") {
    const q = url.searchParams.get("persona")?.toLocaleLowerCase("es") ?? ""
    const categoria = url.searchParams.get("categoria")
    const accion = url.searchParams.get("accion")
    const modulo = url.searchParams.get("modulo")
    const desde = url.searchParams.get("desde")
    const hasta = url.searchParams.get("hasta")
    const encontrados = eventosBitacora
      .filter((evento) => !q || `${evento.usuario?.nombre ?? ""} ${evento.usuario?.correo ?? ""}`.toLocaleLowerCase("es").includes(q))
      .filter((evento) => !categoria || evento.categoria === categoria)
      .filter((evento) => !accion || evento.accion === accion)
      .filter((evento) => !modulo || evento.modulo === modulo)
      .filter((evento) => !desde || Date.parse(evento.fecha.replace(" ", "T")) >= Date.parse(desde))
      .filter((evento) => !hasta || Date.parse(evento.fecha.replace(" ", "T")) <= Date.parse(hasta))
    if (path.endsWith("/resumen")) {
      const porActor = new Map()
      const instante = (fecha) => Date.parse(fecha.replace(" ", "T"))
      const fechaIso = (fecha) => new Date(instante(fecha)).toISOString()
      for (const evento of encontrados) {
        const key = evento.usuarioId === null ? "sistema" : String(evento.usuarioId)
        const actor = porActor.get(key) ?? { usuarioId: evento.usuarioId, eventos: 0, primeraActividad: evento.fecha, ultimaActividad: evento.fecha }
        actor.eventos++
        if (instante(evento.fecha) < instante(actor.primeraActividad)) actor.primeraActividad = evento.fecha
        if (instante(evento.fecha) > instante(actor.ultimaActividad)) actor.ultimaActividad = evento.fecha
        porActor.set(key, actor)
      }
      const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 25, 1), 100)
      const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0)
      const actores = [...porActor.values()].slice(offset, offset + limit).map((actor) => ({
        ...actor,
        primeraActividad: fechaIso(actor.primeraActividad),
        ultimaActividad: fechaIso(actor.ultimaActividad),
      }))
      return json(response, 200, { totalEventos: encontrados.length, totalActores: porActor.size, porActor: actores })
    }
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 25, 1), 100)
    const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0)
    return json(response, 200, encontrados.slice(offset, offset + limit))
  }
  if (request.method !== "GET") {
    return json(response, 403, { error: { code: "FORBIDDEN", message: "La vista previa no permite modificar datos" } })
  }
  return json(response, 404, { error: { code: "NOT_FOUND", message: "Ruta no disponible en la vista previa local" } })
}

const server = createServer((request, response) => {
  void atender(request, response).catch((error) => {
    console.error("Error en el servidor mock local:", error)
    if (!response.headersSent) json(response, 400, { error: { code: "BAD_REQUEST", message: "No se pudo procesar la solicitud demo" } })
    else response.destroy()
  })
})

server.on("error", (error) => {
  console.error(`No se pudo iniciar el mock local en ${host}:${port}:`, error.message)
  process.exitCode = 1
})

server.listen(port, host, () => {
  console.log(`Mock local (solo datos ficticios, solo lectura): http://${host}:${port}`)
})
