import { expect, test, type Page } from "@playwright/test"

const consulta = "**/juntas/*/asistente-ia/consultas"
const historial = /\/juntas\/\d+\/asistente-ia\/conversaciones(?:\?.*)?$/
const detalle = "**/juntas/*/asistente-ia/conversaciones/*"
const sugerencia = "¿Cuántos abonados tiene la junta?"
const juntas = [
  { id: 1, name: "Junta Norte", active: true },
  { id: 2, name: "Junta Sur", active: true },
]
const respuesta = {
  conversacionId: "31",
  texto: "Hay 3 abonados registrados.",
  respuesta: { tipo: "abonados", codigo: "IA-01", total: 3, activos: 2, inactivos: 1, fechaConsulta: "2026-12-02" },
}

async function simularSesion(page: Page, permissions: string[], superadmin = false) {
  const user = { id: 1, name: "Ana Pérez", juntaId: 1, active: true, superadmin, mustChangePassword: false }
  const perfil = { user, juntas: juntas.map(({ id, name }) => ({ id, name, permissions, roles: [] })) }
  const frontend = test.info().project.use.baseURL
  await page.route(/.*/, (route) => {
    const url = new URL(route.request().url())
    if (url.origin === frontend && !url.pathname.startsWith("/api/")) return route.continue()
    const path = url.pathname.replace(/^\/api(?=\/)/, "")
    if (path === "/auth/refresh") return route.fulfill({ json: { ...perfil, accessToken: "token-simulado", expiresIn: 3600 } })
    if (path === "/auth/me") return route.fulfill({ json: perfil })
    if (path === "/juntas") return route.fulfill({ json: juntas })
    return route.abort()
  })
  await page.route(historial, (route) => route.fulfill({ json: { items: [], total: 0 } }))
}

test("Mizu envía sugerencias, bloquea el doble envío y permite reintentar la misma pregunta", async ({ page }) => {
  await simularSesion(page, ["ia.consultar"])
  const preguntas: string[] = []
  let responder = () => {}
  const primeraConsulta = new Promise<void>((resolve) => { responder = resolve })
  await page.route(consulta, async (route) => {
    expect(route.request().method()).toBe("POST")
    expect(route.request().headers().authorization).toBe("Bearer token-simulado")
    preguntas.push(route.request().postDataJSON().pregunta)
    if (preguntas.length === 1) {
      await primeraConsulta
      await route.fulfill({ status: 429, json: { error: { code: "TOO_MANY_REQUESTS", message: "Detalle interno" } } })
    } else {
      await route.fulfill({ json: respuesta })
    }
  })

  await page.goto("/asistente-ia")
  await expect(page.getByRole("link", { name: "Asistente IA", exact: true })).toBeVisible()
  const bienvenida = page.getByRole("region", { name: "Bienvenida" })
  const log = page.getByRole("log")
  const campo = page.getByRole("textbox", { name: "Escribe tu consulta" })
  const preguntaSugerida = page.getByLabel("Preguntas sugeridas").getByRole("button", { name: sugerencia, exact: true })
  await expect(bienvenida).toContainText("Hola, Ana")
  try {
    await preguntaSugerida.click()
    await expect(bienvenida).toHaveCount(0)
    await expect(log).toContainText("Mizu está preparando una respuesta")
    await expect(page.getByRole("button", { name: "Enviar", exact: true })).toBeDisabled()
    await expect(preguntaSugerida).toBeDisabled()
    await campo.press("Enter")
  } finally {
    responder()
  }

  await expect(page.getByRole("alert")).toContainText("Demasiadas consultas, espera un minuto")
  await expect(campo).toHaveValue(sugerencia)
  await page.getByRole("button", { name: "Reintentar" }).click()
  await expect(log).toContainText(respuesta.texto)
  await expect(log.getByText("Total registrado")).toBeVisible()
  await expect(log.getByText(sugerencia, { exact: true })).toHaveCount(1)
  await expect(campo).toBeFocused()
  expect(preguntas).toEqual([sugerencia, sugerencia])

  await campo.fill("Dame un resumen")
  await campo.press("Shift+Enter")
  await campo.press("End")
  await campo.pressSequentially("de abonados")
  await expect(campo).toHaveValue("Dame un resumen\nde abonados")
  await campo.press("Enter")
  await expect(log.getByText(respuesta.texto, { exact: true })).toHaveCount(2)
  expect(preguntas[2]).toBe("Dame un resumen\nde abonados")
})

test("sugerencias por capacidad envían la pregunta", async ({ page }) => {
  await simularSesion(page, ["ia.consultar"])
  const respuestaCuentas = {
    conversacionId: respuesta.conversacionId,
    texto: "Hay 2 abonados activos al día.",
    respuesta: { tipo: "cuentas", codigo: "IA-02", alDia: 2, enMora: 0, poblacion: 2, fechaCorte: "2026-12-02" },
  }
  await page.route(consulta, (route) => route.fulfill({ json: respuestaCuentas }))
  await page.goto("/asistente-ia")
  const sugerencias = page.getByLabel("Preguntas sugeridas")
  const abonados = sugerencias.getByRole("button", { name: "Resumen de abonados", exact: true })
  const cuentas = sugerencias.getByRole("button", { name: "Estado de cuentas", exact: true })
  await expect(abonados).toHaveAttribute("aria-expanded", "true")
  await cuentas.press("Enter")
  await expect(abonados).toHaveAttribute("aria-expanded", "false")
  await expect(cuentas).toHaveAttribute("aria-expanded", "true")

  const pregunta = "¿Cuántos abonados activos están al día?"
  const solicitud = page.waitForRequest((request) => request.url().endsWith("/asistente-ia/consultas"))
  await sugerencias.getByRole("button", { name: pregunta, exact: true }).click()
  const peticion = await solicitud
  expect(peticion.method()).toBe("POST")
  expect(peticion.postDataJSON()).toEqual({ pregunta })
  await expect(page.getByRole("log")).toContainText(respuestaCuentas.texto)
})

test("Mizu descarta la consulta pendiente al cambiar de junta", async ({ page }) => {
  await simularSesion(page, ["ia.consultar"])
  let responder = () => {}
  const primeraConsulta = new Promise<void>((resolve) => { responder = resolve })
  await page.route(consulta, async (route) => {
    if (route.request().url().includes("/juntas/1/")) await primeraConsulta
    await route.fulfill({ json: respuesta })
  })

  await page.goto("/asistente-ia")
  const campo = page.getByRole("textbox", { name: "Escribe tu consulta" })
  await campo.fill(sugerencia)
  const solicitud = page.waitForRequest((request) => request.url().includes("/juntas/1/asistente-ia/consultas"))
  await page.getByRole("button", { name: "Enviar", exact: true }).click()
  const anterior = await solicitud
  const cancelada = page.waitForEvent("requestfailed", { predicate: (request) => request === anterior })
  try {
    await page.getByRole("button", { name: "Cambiar de junta" }).click()
    await page.getByRole("option", { name: "Junta Sur" }).click()
    await expect(page.getByRole("region", { name: "Bienvenida" })).toBeVisible()
    await expect(campo).toHaveValue("")
    await cancelada
  } finally {
    responder()
  }
  await expect(page.getByRole("log")).toBeEmpty()
})

for (const superadmin of [false, true]) {
  test(superadmin ? "Mizu bloquea al superadministrador aunque tenga el permiso" : "Mizu exige ia.consultar en el menú y la ruta", async ({ page }) => {
    await simularSesion(page, superadmin ? ["ia.consultar"] : [], superadmin)
    await page.goto("/asistente-ia")
    if (superadmin) {
      await expect(page).toHaveURL(/\/juntas$/)
    } else {
      await expect(page.getByRole("alert")).toContainText("No tienes permisos para acceder a esta sección")
    }
    await expect(page.getByRole("link", { name: "Asistente IA", exact: true })).toHaveCount(0)
    await expect(page.getByRole("textbox", { name: "Escribe tu consulta" })).toHaveCount(0)
  })
}

function chat(conversacionId: string, titulo: string, diasAtras = 0) {
  const fecha = new Date()
  fecha.setDate(fecha.getDate() - diasAtras)
  return { conversacionId, titulo, actualizadaEn: fecha.toISOString() }
}

async function simularHistorial(page: Page, items: ReturnType<typeof chat>[]) {
  await page.route(historial, (route) => {
    expect(route.request().method()).toBe("GET")
    const { searchParams } = new URL(route.request().url())
    expect(searchParams.get("limit")).toBe("30")
    expect(searchParams.get("offset")).toBe("0")
    return route.fulfill({ json: { items, total: items.length } })
  })
}

const anterior = chat("17", "Resumen anterior", 1)
const textoRestringido = "Ya no tienes permiso para ver este dato."
const detalleAnterior = {
  conversacionId: anterior.conversacionId,
  titulo: anterior.titulo,
  mensajes: [
    { mensajeId: "9007199254740993", rol: "usuario", texto: "Pregunta del chat anterior", respuesta: null, creadoEn: anterior.actualizadaEn },
    {
      mensajeId: "9007199254740994", rol: "asistente", texto: respuesta.texto,
      respuesta: respuesta.respuesta, creadoEn: anterior.actualizadaEn,
    },
    {
      mensajeId: "9007199254740995", rol: "asistente", texto: textoRestringido, creadoEn: anterior.actualizadaEn,
      respuesta: { tipo: "rechazo", motivo: "sin_permiso", mensaje: textoRestringido },
    },
  ],
}

const panel = (page: Page) => page.getByRole("navigation", { name: "Historial de chats" })
const campo = (page: Page) => page.getByRole("textbox", { name: "Escribe tu consulta" })
const bienvenida = (page: Page) => page.getByRole("region", { name: "Bienvenida" })

test("historial plegable recuerda la preferencia", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await simularSesion(page, ["ia.consultar"])
  await simularHistorial(page, [anterior])
  await page.goto("/asistente-ia")
  const ocultar = page.getByRole("button", { name: "Ocultar historial", exact: true })
  const mostrar = page.getByRole("button", { name: "Mostrar historial", exact: true })
  const chatAnterior = panel(page).getByRole("button", { name: anterior.titulo, exact: true })
  await expect(chatAnterior).toBeVisible()
  await expect(ocultar).toHaveAttribute("aria-expanded", "true")
  await ocultar.press("Enter")
  await expect(mostrar).toBeFocused()
  await expect(chatAnterior).toBeHidden()

  await page.reload()
  await expect(mostrar).toHaveAttribute("aria-expanded", "false")
  await expect(chatAnterior).toBeHidden()
  await campo(page).fill("Borrador")
  const nuevo = panel(page).getByRole("button", { name: "Nuevo chat", exact: true })
  await nuevo.press("Enter")
  await expect(campo(page)).toHaveValue("")
  await expect(mostrar).toBeVisible()

  await mostrar.press("Enter")
  await expect(ocultar).toBeFocused()
  await expect(ocultar).toHaveAttribute("aria-expanded", "true")
  await expect(chatAnterior).toBeVisible()
})

test("nuevo chat y continuar", async ({ page }) => {
  await simularSesion(page, ["ia.consultar"])
  const items = [chat("19", "Otro chat de hoy"), chat("18", "Chat de la semana", 4), chat("16", "Chat antiguo", 10)]
  await simularHistorial(page, items)
  const cuerpos: unknown[] = []
  const primeraPregunta = "Dame el resumen de abonados"
  const segundaPregunta = "¿Cuántos están activos?"
  await page.route(consulta, (route) => {
    cuerpos.push(route.request().postDataJSON())
    if (cuerpos.length === 1) items.unshift(chat(respuesta.conversacionId, primeraPregunta))
    return route.fulfill({ json: respuesta })
  })

  await page.goto("/asistente-ia")
  await panel(page).getByRole("button", { name: "Nuevo chat" }).click()
  await campo(page).fill(primeraPregunta)
  await campo(page).press("Enter")
  const chatNuevo = panel(page).getByRole("button", { name: primeraPregunta, exact: true })
  await expect(chatNuevo).toHaveAttribute("aria-current", "true")
  const hoy = panel(page).locator("section").filter({ has: page.getByRole("heading", { name: "Hoy", exact: true }) })
  await expect(hoy.getByRole("listitem").first()).toContainText(primeraPregunta)
  await expect(panel(page).getByRole("heading", { name: "Últimos 7 días" })).toBeVisible()
  await expect(panel(page).getByRole("heading", { name: "Anteriores" })).toBeVisible()
  await campo(page).fill(segundaPregunta)
  await campo(page).press("Enter")
  await expect(page.getByRole("log").getByText(respuesta.texto, { exact: true })).toHaveCount(2)
  expect(cuerpos).toEqual([
    { pregunta: primeraPregunta },
    { pregunta: segundaPregunta, conversacionId: respuesta.conversacionId },
  ])
})

test("abrir chat anterior", async ({ page }) => {
  await simularSesion(page, ["ia.consultar"])
  await simularHistorial(page, [anterior])
  await page.route(detalle, (route) => {
    expect(route.request().method()).toBe("GET")
    expect(route.request().url()).toMatch(/\/17$/)
    return route.fulfill({ json: detalleAnterior })
  })
  await page.goto("/asistente-ia")
  await expect(panel(page).getByRole("heading", { name: "Ayer", exact: true })).toBeVisible()
  const abrir = panel(page).getByRole("button", { name: anterior.titulo, exact: true })
  await abrir.focus()
  await abrir.press("Enter")
  await expect(abrir).toHaveAttribute("aria-current", "true")
  const log = page.getByRole("log")
  await expect(log.getByText("Pregunta del chat anterior")).toBeVisible()
  await expect(log.getByText("Total registrado")).toBeVisible()
  await expect(log.getByText("Sin permiso para esta consulta")).toBeVisible()
  await expect(log.getByText(textoRestringido)).toBeVisible()
  await expect(bienvenida(page)).toHaveCount(0)
})

test("borrar chat", async ({ page }) => {
  await simularSesion(page, ["ia.consultar"])
  const items = [anterior]
  await simularHistorial(page, items)
  let borrados = 0
  await page.route(detalle, (route) => {
    if (route.request().method() === "DELETE") {
      expect(route.request().url()).toMatch(/\/17$/)
      borrados++
      items.pop()
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: detalleAnterior })
  })
  await page.goto("/asistente-ia")
  const abrir = panel(page).getByRole("button", { name: anterior.titulo, exact: true })
  await abrir.click()
  await expect(page.getByRole("log").getByText("Pregunta del chat anterior")).toBeVisible()
  const opciones = panel(page).getByRole("button", { name: `Opciones de ${anterior.titulo}` })
  const dialogo = page.getByRole("alertdialog", { name: "¿Borrar conversación?" })
  await opciones.press("Enter")
  await page.getByRole("menuitem", { name: "Borrar" }).press("Enter")
  await expect(dialogo.getByRole("button", { name: "Cancelar" })).toBeFocused()
  await dialogo.getByRole("button", { name: "Cancelar" }).click()
  await expect(dialogo).toBeHidden()
  await expect(opciones).toBeFocused()
  expect(borrados).toBe(0)
  await opciones.click()
  await page.getByRole("menuitem", { name: "Borrar" }).click()
  await dialogo.getByRole("button", { name: "Borrar", exact: true }).click()
  await expect(panel(page).getByText("Aún no tienes conversaciones")).toBeVisible()
  await expect(panel(page).getByRole("button", { name: "Nuevo chat" })).toBeFocused()
  await expect(abrir).toHaveCount(0)
  await expect(bienvenida(page)).toBeVisible()
  expect(borrados).toBe(1)
})

test("chat borrado en otra pestaña", async ({ page }) => {
  await simularSesion(page, ["ia.consultar"])
  const items = [anterior]
  await simularHistorial(page, items)
  await page.route(detalle, (route) => route.fulfill({ json: detalleAnterior }))
  const cuerpos: unknown[] = []
  await page.route(consulta, (route) => {
    cuerpos.push(route.request().postDataJSON())
    if (cuerpos.length > 1) return route.fulfill({ json: respuesta })
    items.pop()
    return route.fulfill({ status: 404, json: { error: { code: "NOT_FOUND", message: "No encontrado" } } })
  })

  await page.goto("/asistente-ia")
  await panel(page).getByRole("button", { name: anterior.titulo, exact: true }).click()
  await expect(page.getByRole("log").getByText("Pregunta del chat anterior")).toBeVisible()
  await campo(page).fill(sugerencia)
  await campo(page).press("Enter")
  await expect(bienvenida(page)).toBeVisible()
  await expect(page.getByRole("alert")).toContainText("Tu pregunta quedó en el campo")
  await expect(campo(page)).toHaveValue(sugerencia)
  await expect(campo(page)).toBeFocused()
  await expect(panel(page).getByText("Aún no tienes conversaciones")).toBeVisible()
  await expect(page.getByRole("log")).toBeEmpty()
  await campo(page).press("Enter")
  await expect(page.getByRole("log").getByText(respuesta.texto)).toBeVisible()
  expect(cuerpos).toEqual([{ pregunta: sugerencia, conversacionId: "17" }, { pregunta: sugerencia }])
})

test("cambio de junta", async ({ page }) => {
  await simularSesion(page, ["ia.consultar"])
  const sur = chat("27", "Conversación de la Junta Sur")
  let responder = () => {}
  const liberarDetalle = new Promise<void>((resolve) => { responder = resolve })
  await page.route(historial, (route) => {
    const items = route.request().url().includes("/juntas/1/") ? [anterior, chat("21", "Otro chat de la Junta Norte")] : [sur]
    return route.fulfill({ json: { items, total: items.length } })
  })
  await page.route(detalle, async (route) => {
    if (route.request().url().endsWith("/21")) await liberarDetalle
    await route.fulfill({ json: detalleAnterior })
  })

  await page.goto("/asistente-ia")
  await panel(page).getByRole("button", { name: anterior.titulo, exact: true }).click()
  await expect(page.getByRole("log").getByText("Pregunta del chat anterior")).toBeVisible()
  await campo(page).fill("Borrador de la Junta Norte")
  const solicitud = page.waitForRequest((request) => request.url().endsWith("/asistente-ia/conversaciones/21"))
  await panel(page).getByRole("button", { name: "Otro chat de la Junta Norte", exact: true }).click()
  const pendiente = await solicitud
  const cancelada = page.waitForEvent("requestfailed", { predicate: (request) => request === pendiente })
  try {
    await page.getByRole("button", { name: "Cambiar de junta" }).click()
    await page.getByRole("option", { name: "Junta Sur" }).click()
    await expect(bienvenida(page)).toBeVisible()
    await expect(campo(page)).toHaveValue("")
    await expect(panel(page).getByRole("button", { name: sur.titulo, exact: true })).toBeVisible()
    await expect(panel(page).getByRole("button", { name: anterior.titulo, exact: true })).toHaveCount(0)
    await cancelada
  } finally {
    responder()
  }
  await expect(page.getByRole("log")).toBeEmpty()
})

test("móvil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await simularSesion(page, ["ia.consultar"])
  await simularHistorial(page, [anterior])
  await page.route(detalle, (route) => route.fulfill({ json: detalleAnterior }))
  await page.goto("/asistente-ia")
  const historialMovil = page.getByRole("button", { name: "Historial", exact: true })
  await expect(panel(page)).toHaveCount(0)
  await historialMovil.click()
  const hoja = page.getByRole("dialog", { name: "Historial" })
  await expect(hoja).toBeVisible()
  await expect(hoja.getByRole("button", { name: "Cerrar historial" })).toBeVisible()
  await hoja.press("Escape")
  await expect(hoja).toBeHidden()
  await expect(historialMovil).toBeFocused()
  await historialMovil.click()
  await panel(page).getByRole("button", { name: anterior.titulo, exact: true }).click()
  await expect(hoja).toBeHidden()
  await expect(page.getByRole("log").getByText("Pregunta del chat anterior")).toBeVisible()
})
