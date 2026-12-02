// Excepción de carril anotada (RULES §5): prueba escrita por Frontend junto con el piloto de reportes de Abonados; QA la revisa y la hace suya.
import { test, expect, type Page, type APIRequestContext, type Locator } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { demoPassword, syntheticAbonado, reiniciarDatos } from "./fixtures"
import { buildApp } from "../../Backend/src/app"
import { hashPassword } from "../../Backend/src/security/crypto"
import { SecurityRepository } from "../../Backend/src/security/repository"
import { SecurityService } from "../../Backend/src/security/service"
import { LocalSecurityPool } from "../../Backend/scripts/local-security-db"
import { initializeDevelopmentFixture, seedDevelopmentFixture } from "../../Backend/scripts/development-fixture"

const backendRequire = createRequire(new URL("../../Backend/package.json", import.meta.url))
const { PGlite } = backendRequire("@electric-sql/pglite") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/index.js")
const { btree_gist } = backendRequire("@electric-sql/pglite/contrib/btree_gist") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/contrib/btree_gist.js")
let db: InstanceType<typeof PGlite>
let app: Awaited<ReturnType<typeof buildApp>>
let apiBase: string
let access: string
let hash: string
let tipoId: number

test.beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } })
  await initializeDevelopmentFixture(db)
  hash = await hashPassword(await demoPassword())
  const service = await SecurityService.create(new SecurityRepository(new LocalSecurityPool(db)), "testing-secret-with-at-least-thirty-two-bytes", { async sendReset() {} })
  app = await buildApp({ nodeEnv: "test", host: "127.0.0.1", port: 0, corsOrigins: ["http://localhost:5184"], bodyLimit: 1048576, exposeErrors: false }, {
    security: { service, secureCookie: false, sameSite: "lax", allowedOrigins: ["http://localhost:5184"], rateLimitMax: 1000 },
  })
  apiBase = (await app.listen({ host: "127.0.0.1", port: 0 })).replace("127.0.0.1", "localhost")
})
test.afterAll(async () => { try { await app?.close() } finally { await db?.close() } })
test.beforeEach(async ({ page, request }) => {
  await reiniciarDatos(db)
  await seedDevelopmentFixture(db, hash)
  await page.route("http://localhost:3101/**", route => route.continue({ url: route.request().url().replace("http://localhost:3101", apiBase) }))
  const response = await request.post(`${apiBase}/auth/login`, { data: { login: "demo.admin_a", password: await demoPassword() } })
  expect(response.status()).toBe(200)
  access = (await response.json()).accessToken
  tipoId = (await crear(request, "/tipos-tarifa", { codigo: "GEN", nombre: "General real" })).tipoTarifaId
  await crear(request, "/tarifas", { tipoTarifaId: tipoId, montoMensual: "150.00", vigenteDesde: "2026-01-01" })
})

async function crear(request: APIRequestContext, path: string, data: object, status = 201) {
  if (path === "/abonados") data = { ...syntheticAbonado(), ...data }
  const response = await request.post(`${apiBase}/juntas/1${path}`, { headers: { Authorization: `Bearer ${access}` }, data })
  expect(response.status(), await response.text()).toBe(status)
  return response.json()
}
async function entrar(page: Page) {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill("demo.admin_a")
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await page.goto("/abonados?junta=1")
}
/** Tres abonados: Ana y Carla activas (Carla de tercera edad) y Beto desactivado. */
async function datos(request: APIRequestContext) {
  await crear(request, "/abonados", { primerNombre: "Ana", primerApellido: "Alvarez", dni: "0801199012345", telefono: "99887766", tipoTarifaId: tipoId })
  const beto = await crear(request, "/abonados", { primerNombre: "Beto", primerApellido: "Bonilla", tipoTarifaId: tipoId })
  await crear(request, "/abonados", { primerNombre: "Carla", primerApellido: "Cruz", tipoTarifaId: tipoId })
  const estado = await request.patch(`${apiBase}/juntas/1/abonados/${beto.abonadoId}/estado`, { headers: { Authorization: `Bearer ${access}` }, data: { activo: false } })
  expect([200, 204], await estado.text()).toContain(estado.status())
}
const abrirReporte = async (page: Page) => {
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de abonados" })
  await expect(dialogo.getByRole("article", { name: "Reporte" })).toBeVisible()
  return dialogo
}

test("el botón Reportes va junto a Nuevo abonado y abre el padrón con sus cifras y campos", async ({ page, request }) => {
  await datos(request)
  await entrar(page)
  const reportes = page.getByRole("button", { name: "Reportes", exact: true })
  const nuevo = page.getByRole("button", { name: "Nuevo abonado", exact: true })
  const [a, b] = [await reportes.boundingBox(), await nuevo.boundingBox()]
  expect(a!.x + a!.width).toBeLessThanOrEqual(b!.x + 1)
  expect(Math.abs(a!.y - b!.y)).toBeLessThan(8)

  const dialogo = await abrirReporte(page)
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  // En escritorio las opciones y la hoja van lado a lado, sin pestañas.
  await expect(dialogo.getByRole("radio", { name: "Opciones", exact: true })).toBeHidden()
  await expect(dialogo.getByRole("radio", { name: "En mora", exact: true })).toBeVisible()
  await expect(hoja).toContainText("Padrón de abonados")
  for (const nombre of ["Ana Alvarez", "Beto Bonilla", "Carla Cruz"]) await expect(hoja).toContainText(nombre)
  // La fecha de registro es el día civil de Honduras (la base la guarda en UTC: de noche ya es «mañana» allá).
  const hoyHonduras = new Intl.DateTimeFormat("es-HN", { timeZone: "America/Tegucigalpa", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date())
  await expect(hoja.getByRole("row", { name: /Ana Alvarez/ })).toContainText(hoyHonduras)
  // El DNI sale enmascarado y el teléfono también, hasta que se pida completo.
  await expect(hoja).toContainText("0801-••••-•••••")
  await expect(hoja).not.toContainText("0801199012345")
  await expect(hoja).not.toContainText("99887766")
  const cifras = hoja.getByLabel("Resumen del reporte")
  await expect(cifras).toContainText("Abonados")
  await expect(cifras.locator("div").filter({ hasText: /^Abonados/ })).toContainText("3")
  await expect(cifras.locator("div").filter({ hasText: /^Activos/ })).toContainText("2")

  await dialogo.getByLabel("Mostrar el teléfono completo").click()
  await expect(hoja).toContainText("99887766")

  // Estado activo: Beto desaparece y las cifras se recalculan con lo que llegó del servidor.
  await dialogo.getByRole("combobox", { name: "Estado del abonado" }).click()
  await page.getByRole("option", { name: "Activos", exact: true }).click()
  await expect(hoja).not.toContainText("Beto Bonilla")
  await expect(hoja).toContainText("Estado: activos")

  // Campos: quitar uno y agregar otro.
  await expect(hoja.getByRole("columnheader", { name: "Correo" })).toHaveCount(0)
  await dialogo.getByLabel("Correo", { exact: true }).click()
  await expect(hoja.getByRole("columnheader", { name: "Correo" })).toBeVisible()
  await dialogo.getByLabel("Teléfono", { exact: true }).click()
  await expect(hoja.getByRole("columnheader", { name: "Teléfono" })).toHaveCount(0)
  await expect(dialogo.getByLabel("Abonado", { exact: true })).toBeDisabled()
})

test("el reporte hereda la búsqueda de la pantalla y el rango de fechas inválido bloquea las acciones", async ({ page, request }) => {
  await datos(request)
  await entrar(page)
  await page.getByLabel("Buscar abonado").fill("Carla")
  await expect(page.getByRole("row", { name: /Carla Cruz/ })).toBeVisible()
  const dialogo = await abrirReporte(page)
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(dialogo.getByLabel("Buscar", { exact: true })).toHaveValue("Carla")
  await expect(hoja).toContainText("Carla Cruz")
  await expect(hoja).not.toContainText("Ana Alvarez")
  await expect(hoja).toContainText("Búsqueda: «Carla»")

  await dialogo.getByLabel("Desde", { exact: true }).fill("20/11/2026")
  await dialogo.getByLabel("Hasta", { exact: true }).fill("01/11/2026")
  await expect(dialogo.getByRole("alert").filter({ hasText: "La fecha inicial no puede ser posterior a la final." })).toBeVisible()
  await expect(dialogo.getByRole("button", { name: "Imprimir", exact: true })).toBeDisabled()
  await expect(dialogo.getByRole("button", { name: "Descargar CSV", exact: true })).toBeDisabled()
})

for (const [nombre, ancho, alto] of [["móvil", 390, 844], ["tableta", 768, 1024]] as const) {
  test(`en ${nombre} el reporte ocupa la pantalla, alterna vista previa y opciones y no se desborda`, async ({ page, request }) => {
    await datos(request)
    await page.setViewportSize({ width: ancho, height: alto })
    await entrar(page)
    await page.getByRole("button", { name: "Reportes", exact: true }).click()
    const dialogo = page.getByRole("dialog", { name: "Reporte de abonados" })
    const hoja = dialogo.getByRole("article", { name: "Reporte" })
    // Abre en la vista previa; las opciones esperan en la otra pestaña.
    await expect(hoja).toBeVisible()
    await expect(dialogo.getByRole("radio", { name: "En mora", exact: true })).toBeHidden()
    expect(await dialogo.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    if (ancho < 640) expect((await dialogo.boundingBox())!.width).toBeCloseTo(ancho, 0)
    await expect(dialogo.getByRole("button", { name: "Imprimir", exact: true })).toBeEnabled()
    expect((await dialogo.getByRole("button", { name: "Imprimir", exact: true }).boundingBox())!.y + 1).toBeLessThanOrEqual(alto)

    await dialogo.getByRole("radio", { name: "Opciones", exact: true }).click()
    await expect(hoja).toBeHidden()
    for (const etiqueta of ["Todos", "En mora", "A suspender"]) {
      const caja = await dialogo.getByRole("radio", { name: etiqueta, exact: true }).boundingBox()
      expect(caja!.x).toBeGreaterThanOrEqual(0)
      expect(caja!.x + caja!.width).toBeLessThanOrEqual(ancho)
    }
    expect(await dialogo.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await dialogo.getByRole("radio", { name: "Vista previa", exact: true }).click()
    await expect(hoja).toBeVisible()
  })
}

test("descargar CSV respeta los campos elegidos y protege contra fórmulas", async ({ page, request }) => {
  await crear(request, "/abonados", { primerNombre: "=Formula", primerApellido: "Peligrosa", dni: "0801199012345", tipoTarifaId: tipoId })
  await entrar(page)
  const dialogo = await abrirReporte(page)
  await dialogo.getByLabel("Teléfono", { exact: true }).click()
  await dialogo.getByLabel("Estado", { exact: true }).click()
  const descarga = page.waitForEvent("download")
  await dialogo.getByRole("button", { name: "Descargar CSV", exact: true }).click()
  const archivo = await descarga
  expect(archivo.suggestedFilename()).toMatch(/^abonados-\d{4}-\d{2}-\d{2}\.csv$/)
  const texto = await readFile((await archivo.path())!, "utf8")
  expect(texto.startsWith("﻿")).toBe(true)
  const [encabezado, fila] = texto.slice(1).split("\r\n")
  expect(encabezado).toBe("Abonado,DNI,Conexiones,Registro")
  expect(fila).toContain("'=Formula Peligrosa")
  expect(fila).toContain("0801-••••-•••••")
})

test("imprimir muestra solo la hoja en el papel, en blanco aunque el tema sea oscuro", async ({ page, request }) => {
  await datos(request)
  await page.addInitScript(() => {
    // El diálogo de impresión no existe en la prueba: se cuenta la llamada y la copia de impresión se queda montada.
    ;(window as unknown as { __impresiones: number }).__impresiones = 0
    window.print = () => { (window as unknown as { __impresiones: number }).__impresiones++ }
  })
  await entrar(page)
  await page.evaluate(() => document.documentElement.classList.add("dark"))
  const dialogo = await abrirReporte(page)
  await expect(dialogo.getByRole("article", { name: "Reporte" })).toHaveCSS("background-color", /^(rgb\(255, 255, 255\)|oklch\(1 0 0\))$/)
  await dialogo.getByRole("button", { name: "Imprimir", exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __impresiones: number }).__impresiones)).toBe(1)

  await page.emulateMedia({ media: "print" })
  const copia = page.locator("[data-reporte-impresion]")
  await expect(copia).toBeVisible()
  await expect(copia.getByRole("article", { name: "Reporte" })).toContainText("Ana Alvarez")
  await expect(copia.getByRole("article", { name: "Reporte" })).toHaveCSS("background-color", /^(rgb\(255, 255, 255\)|oklch\(1 0 0\))$/)
  await expect(page.locator("#root")).toBeHidden()
  await expect(page.getByRole("dialog")).toBeHidden()
  // La copia tiene todas las filas y no la vista previa recortada; sin copia, imprimir la página no cambia (la copia desaparece al terminar).
  await page.emulateMedia({ media: "screen" })
  await expect(copia).toBeHidden()
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  await expect(copia).toHaveCount(0)
})

const moroso = (n: number, sector: string, deuda: string, meses: number, suspender: boolean) => ({
  conexionId: n, codigo: `MORA${n}`, abonadoId: n, dni: "0801-••••-•••••", nombreCompleto: `Moroso ${n}`, sector, calle: null, bloque: null, numeroCasa: null,
  estadoConexion: "activa", mesesAdeudados: meses, deudaMensualidades: deuda, deudaOtros: "0.00", deudaTotal: deuda,
  desdePeriodo: "2026-08-01", hastaPeriodo: "2026-10-01", umbralMeses: 2, candidataSuspension: suspender,
})

test("En mora y A suspender consultan el reporte de morosos, suman la deuda y agrupan por sector", async ({ page, request }) => {
  await datos(request)
  const consultas: string[] = []
  const filas = [moroso(1, "Centro", "450.00", 3, true), moroso(2, "Norte", "150.00", 1, false), moroso(3, "Centro", "300.00", 2, true)]
  await page.route("**/juntas/1/morosos**", route => {
    const url = new URL(route.request().url())
    consultas.push(url.search)
    const items = url.searchParams.get("candidataSuspension") === "true" ? filas.filter(f => f.candidataSuspension) : filas
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items, total: items.length, resumen: { conexiones: 3, deudaTotal: "900.00", candidatas: 2 } }) })
  })
  await entrar(page)
  const dialogo = await abrirReporte(page)
  await dialogo.getByRole("radio", { name: "En mora", exact: true }).click()
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(hoja).toContainText("Abonados en mora")
  await expect(hoja.getByRole("columnheader", { name: "Deuda total" })).toBeVisible()
  const cifras = hoja.getByLabel("Resumen del reporte")
  await expect(cifras.locator("div").filter({ hasText: /^Deuda total/ })).toContainText("L 900.00")
  // Mayor deuda primero por defecto.
  await expect(hoja.getByRole("row").nth(1)).toContainText("Moroso 1")

  await dialogo.getByLabel("Agrupar por sector").click()
  await expect(hoja.getByRole("row", { name: /^Centro · 2/ })).toBeVisible()
  await expect(hoja.getByRole("row", { name: /^Norte · 1/ })).toBeVisible()

  await dialogo.getByRole("radio", { name: "A suspender", exact: true }).click()
  await expect(hoja).toContainText("Abonados a suspender")
  await expect(hoja).not.toContainText("Moroso 2")
  expect(consultas.some(c => c.includes("candidataSuspension=true"))).toBe(true)
  await expect(cifras.locator("div").filter({ hasText: /^Deuda total/ })).toContainText("L 750.00")
})

test("un error al cargar se muestra en el reporte y se puede reintentar", async ({ page, request }) => {
  await datos(request)
  await entrar(page)
  let falla = true
  await page.route("**/juntas/1/abonados?**", route => {
    if (falla && new URL(route.request().url()).searchParams.get("limit") === "100") return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL", message: "No se pudo cargar" } }) })
    return route.fallback()
  })
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de abonados" })
  await expect(dialogo.getByRole("alert").filter({ hasText: "No se pudo cargar" })).toBeVisible()
  await expect(dialogo.getByRole("button", { name: "Imprimir", exact: true })).toBeDisabled()
  falla = false
  await dialogo.getByRole("button", { name: "Reintentar", exact: true }).click()
  await expect(dialogo.getByRole("article", { name: "Reporte" })).toContainText("Ana Alvarez")
})

/** Doce morosos con datos largos en todas las columnas, para que la tabla sea lo más ancha posible. */
const morososLargos = () => Array.from({ length: 12 }, (_, i) => ({
  ...moroso(i + 1, i % 2 === 0 ? "Sector Centro Histórico" : "Sector Norte", `${(i + 1) * 1234}.56`, 3 + i, i % 2 === 0),
  nombreCompleto: `Abonado con un nombre bastante largo número ${i + 1}`, calle: "Avenida Principal de la Colonia Las Delicias", bloque: "B", numeroCasa: `${100 + i}`,
  deudaMensualidades: `${(i + 1) * 1000}.00`, deudaOtros: `${(i + 1) * 234}.56`,
}))
const mockMorosos = (page: Page, items: object[]) => page.route("**/juntas/1/morosos**", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items, total: items.length, resumen: { conexiones: items.length, deudaTotal: "0.00", candidatas: 6 } }) }))
const marcarTodosLosCampos = async (dialogo: Locator) => {
  for (const nombre of ["Calle", "Bloque", "Casa", "Desde", "Hasta", "Mensualidades", "Otros cargos"]) {
    const campo = dialogo.getByRole("checkbox", { name: nombre, exact: true })
    if (await campo.count() && !(await campo.isChecked())) await campo.click()
  }
}

test("Fase 4 QA (DEF-014): el reporte En mora con todos los campos cabe en la hoja, en pantalla y en el papel", async ({ page }) => {
  await mockMorosos(page, morososLargos())
  await page.addInitScript(() => { window.print = () => undefined })
  await entrar(page)
  const dialogo = await abrirReporte(page)
  await dialogo.getByRole("radio", { name: "En mora", exact: true }).click()
  await marcarTodosLosCampos(dialogo)
  await dialogo.getByRole("radio", { name: "Horizontal", exact: true }).click()
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(hoja.getByRole("columnheader", { name: "A suspender" })).toBeVisible()
  // Vista previa: la tabla cabe en su contenedor y la última columna queda dentro de él.
  const cabe = (contenedor: Locator) => contenedor.evaluate((el) => {
    const tabla = el.querySelector("table")!
    const ultima = [...tabla.querySelectorAll("th")].at(-1)!.getBoundingClientRect()
    return { sinCorte: el.scrollWidth <= el.clientWidth + 1, ultimaDentro: ultima.right <= el.getBoundingClientRect().right + 1 }
  })
  expect(await cabe(hoja.locator("[data-slot=table-container]"))).toEqual({ sinCorte: true, ultimaDentro: true })
  for (const titulo of ["Deuda total", "A suspender", "Otros cargos"]) await expect(hoja.getByRole("columnheader", { name: titulo })).toBeVisible()
  // Papel carta horizontal: 11 in menos los márgenes de 14 mm dejan unos 950 px útiles.
  await page.setViewportSize({ width: 950, height: 700 })
  await dialogo.getByRole("button", { name: "Imprimir", exact: true }).click()
  await page.emulateMedia({ media: "print" })
  const copia = page.locator("[data-reporte-impresion]")
  await expect(copia).toBeVisible()
  expect(await cabe(copia.locator("[data-slot=table-container]").first())).toEqual({ sinCorte: true, ultimaDentro: true })
  await expect(copia.getByRole("columnheader", { name: "A suspender" })).toBeVisible()
})

test("Fase 4 QA (DEF-015): agrupar por sector exporta una sola columna Sector en el CSV", async ({ page }) => {
  await mockMorosos(page, morososLargos())
  await entrar(page)
  const dialogo = await abrirReporte(page)
  await dialogo.getByRole("radio", { name: "En mora", exact: true }).click()
  await dialogo.getByLabel("Agrupar por sector").click()
  const descarga = page.waitForEvent("download")
  await dialogo.getByRole("button", { name: "Descargar CSV", exact: true }).click()
  const texto = await readFile((await (await descarga).path())!, "utf8")
  const [encabezado, primera] = texto.slice(1).split("\r\n")
  expect(encabezado!.split(",").filter((c) => c === "Sector")).toHaveLength(1)
  expect(encabezado!.startsWith("Sector,Abonado")).toBe(true)
  expect(primera!.startsWith("Sector ")).toBe(true)
})

test("Fase 4 QA (M-24): En mora marca la cifra «Abonados» y aclara que cada fila es una conexión", async ({ page }) => {
  // Dos conexiones del mismo abonado: la cifra cuenta personas, no filas.
  const items = [moroso(1, "Centro", "450.00", 3, true), { ...moroso(2, "Centro", "300.00", 2, true), abonadoId: 1 }, moroso(3, "Norte", "150.00", 1, false)]
  await mockMorosos(page, items)
  await entrar(page)
  const dialogo = await abrirReporte(page)
  await dialogo.getByRole("radio", { name: "En mora", exact: true }).click()
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  const cifras = hoja.getByLabel("Resumen del reporte")
  await expect(cifras.locator("div").filter({ hasText: /^Conexiones en mora/ })).toContainText("3")
  await expect(cifras.locator("div").filter({ hasText: /^Abonados/ })).toContainText("2")
  await expect(hoja).toContainText("Una fila por conexión")
  await dialogo.getByRole("radio", { name: "A suspender", exact: true }).click()
  await expect(hoja).toContainText("Una fila por conexión")
})

test("Fase 4 QA (M-30): el teléfono completo se exporta sin el «+» ni la comilla de protección", async ({ page, request }) => {
  await crear(request, "/abonados", { primerNombre: "Telma", primerApellido: "Telefonista", dni: "0801199012399", telefono: "+504 9988-7766", tipoTarifaId: tipoId })
  await entrar(page)
  const dialogo = await abrirReporte(page)
  await dialogo.getByLabel("Mostrar el teléfono completo").click()
  const descarga = page.waitForEvent("download")
  await dialogo.getByRole("button", { name: "Descargar CSV", exact: true }).click()
  const texto = await readFile((await (await descarga).path())!, "utf8")
  const fila = texto.split("\r\n").find((f) => f.includes("Telma"))!
  expect(fila).toContain("504 9988-7766")
  expect(fila).not.toContain("+504")
  expect(fila).not.toContain("'504")
  // El teléfono enmascarado (por defecto) no cambia.
  await dialogo.getByLabel("Mostrar el teléfono completo").click()
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(hoja).toContainText("••••-••66")
})
