// Excepción de carril anotada (RULES §5): prueba escrita por Frontend junto con los reportes de Catálogos; QA la revisa y la hace suya.
import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { buildApp } from "../../Backend/src/app"
import { hashPassword } from "../../Backend/src/security/crypto"
import { SecurityRepository } from "../../Backend/src/security/repository"
import { SecurityService } from "../../Backend/src/security/service"
import { LocalSecurityPool } from "../../Backend/scripts/local-security-db"
import { initializeDevelopmentFixture, seedDevelopmentFixture } from "../../Backend/scripts/development-fixture"

const backendRequire = createRequire(new URL("../../Backend/package.json", import.meta.url))
const { PGlite } = backendRequire("@electric-sql/pglite") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/index.js")
const { btree_gist } = backendRequire("@electric-sql/pglite/contrib/btree_gist") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/contrib/btree_gist.js")

const CLAVE = "Demo.Reportes.2026!"
let db: InstanceType<typeof PGlite>
let app: Awaited<ReturnType<typeof buildApp>>
let apiBase: string
let token: string

test.beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } })
  await initializeDevelopmentFixture(db)
  const hash = await hashPassword(CLAVE)
  const service = await SecurityService.create(new SecurityRepository(new LocalSecurityPool(db)), "testing-secret-with-at-least-thirty-two-bytes", { async sendReset() {} })
  app = await buildApp({ nodeEnv: "test", host: "127.0.0.1", port: 0, corsOrigins: ["http://localhost:5184"], bodyLimit: 1048576, exposeErrors: false }, {
    security: { service, secureCookie: false, sameSite: "lax", allowedOrigins: ["http://localhost:5184"], rateLimitMax: 1000 },
  })
  apiBase = (await app.listen({ host: "127.0.0.1", port: 0 })).replace("127.0.0.1", "localhost")
  await seedDevelopmentFixture(db, hash)
  token = (await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.admin_a", password: CLAVE } })).json().accessToken

  const crear = async (ruta: string, data: object) => {
    const r = await app.inject({ method: "POST", url: `/juntas/1${ruta}`, headers: { authorization: `Bearer ${token}` }, payload: data })
    expect(r.statusCode, r.body).toBe(201)
    return r.json() as Record<string, number>
  }
  const desactivar = async (ruta: string, id: number) => {
    const r = await app.inject({ method: "PATCH", url: `/juntas/1${ruta}/${id}/estado`, headers: { authorization: `Bearer ${token}` }, payload: { activo: false } })
    expect(r.statusCode, r.body).toBe(204)
  }
  const centro = await crear("/sectores", { nombre: "Centro", activo: true })
  const barrio = await crear("/sectores", { nombre: "Barrio Nuevo", activo: true })
  const mirador = await crear("/sectores", { nombre: "El Mirador", activo: true })
  for (const [nombre, sector] of [["Avenida Central", centro], ["Calle del Comercio", centro], ["Calle Las Flores", barrio]] as const) await crear("/calles", { nombre, sectorId: sector.sectorId, activa: true })
  const cerrada = await crear("/calles", { nombre: "Calle Cerrada", sectorId: centro.sectorId, activa: true })
  await crear("/calles", { nombre: "Calle del Mirador", sectorId: mirador.sectorId, activa: true })
  await desactivar("/calles", cerrada.calleId!)
  await desactivar("/sectores", mirador.sectorId!)
  const general = await crear("/tipos-tarifa", { nombre: "General", descripcion: "Tarifa común de la junta", activo: true, requiereTerceraEdad: false, requiereCisterna: false, tarifaInicial: { montoMensual: 100, vigenteDesde: "2020-01-01" } })
  await crear("/tipos-tarifa", { nombre: "Tercera edad", descripcion: "Tarifa reducida para personas adultas mayores", activo: true, requiereTerceraEdad: true, requiereCisterna: false, tarifaInicial: { montoMensual: 50, vigenteDesde: "2020-01-01" } })
  await crear("/tipos-tarifa", { nombre: "Con cisterna", descripcion: "Conexiones con cisterna", activo: true, requiereTerceraEdad: false, requiereCisterna: true })
  // Una tarifa nueva cierra la vigente: General queda con L 120.00 vigente y L 100.00 histórica.
  await crear("/tarifas", { tipoTarifaId: general.tipoTarifaId, montoMensual: 120, vigenteDesde: "2024-01-01", reemplazarVigente: true })
})
test.afterAll(async () => {
  if (app) { const cierre = app.close(); app.server.closeAllConnections(); await cierre }
  await db?.close()
})
test.beforeEach(async ({ page }) => {
  await page.route("http://localhost:3101/**", (route) => route.continue({ url: route.request().url().replace("http://localhost:3101", apiBase) }))
})

async function entrar(page: Page, ruta: string, usuario = "demo.admin_a") {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill(usuario)
  await page.getByLabel("Contraseña", { exact: true }).fill(CLAVE)
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await page.goto(`${ruta}?junta=1`)
}

async function abrirReporte(page: Page, titulo: string) {
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: titulo })
  await expect(dialogo.getByRole("article", { name: "Reporte" })).toBeVisible()
  return { dialogo, hoja: dialogo.getByRole("article", { name: "Reporte" }) }
}

async function csvDe(page: Page, dialogo: ReturnType<Page["getByRole"]>, nombre: RegExp) {
  const descarga = page.waitForEvent("download")
  await dialogo.getByRole("button", { name: "Descargar CSV", exact: true }).click()
  const archivo = await descarga
  expect(archivo.suggestedFilename()).toMatch(nombre)
  const csv = await readFile((await archivo.path())!, "utf8")
  expect(csv.startsWith("﻿")).toBe(true)
  return csv
}

test("Sectores: el reporte filtra por estado, exporta CSV y se imprime", async ({ page }) => {
  await entrar(page, "/catalogos")
  const { dialogo, hoja } = await abrirReporte(page, "Reporte de sectores")
  await expect(hoja).toContainText("Centro")
  await expect(hoja).toContainText("Barrio Nuevo")
  await expect(hoja).toContainText("El Mirador")
  await expect(hoja).toContainText("Calles")

  await dialogo.getByRole("combobox", { name: "Estado", exact: true }).click()
  await page.getByRole("option", { name: "Inactivos", exact: true }).click()
  await expect(hoja).toContainText("El Mirador")
  await expect(hoja).not.toContainText("Barrio Nuevo")
  await expect(hoja).toContainText("Estado: inactivos")

  const csv = await csvDe(page, dialogo, /^sectores-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(csv).toContain("Sector,Calles,Estado")
  expect(csv).toContain("El Mirador,1,Inactivo")
  expect(csv).not.toContain("Barrio Nuevo")

  await page.evaluate(() => {
    ;(window as unknown as { __impresiones: number }).__impresiones = 0
    window.print = () => { (window as unknown as { __impresiones: number }).__impresiones++ }
  })
  await dialogo.getByRole("button", { name: "Imprimir", exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __impresiones: number }).__impresiones)).toBe(1)
  await page.emulateMedia({ media: "print" })
  await expect(page.locator("[data-reporte-impresion]").getByRole("article", { name: "Reporte" })).toContainText("El Mirador")
  await page.emulateMedia({ media: "screen" })
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  await expect(page.locator("[data-reporte-impresion]")).toHaveCount(0)
})

test("Calles: filtra por sector y agrupa por sector en la hoja y en el CSV", async ({ page }) => {
  await entrar(page, "/catalogos/calles")
  const { dialogo, hoja } = await abrirReporte(page, "Reporte de calles")
  await expect(hoja).toContainText("Avenida Central")
  await expect(hoja).toContainText("Calle Las Flores")
  await expect(hoja).toContainText("Calle Cerrada")

  await dialogo.getByRole("combobox", { name: "Sector", exact: true }).click()
  await page.getByRole("option", { name: "Centro", exact: true }).click()
  await expect(hoja).toContainText("Avenida Central")
  await expect(hoja).not.toContainText("Calle Las Flores")
  await expect(hoja).toContainText("Sector: Centro")

  await dialogo.getByRole("switch", { name: "Agrupar por sector" }).click()
  const csv = await csvDe(page, dialogo, /^calles-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(csv).toContain("Sector,Calle,Estado")
  expect(csv).toContain("Centro,Avenida Central,Activo")
  expect(csv).toContain("Centro,Calle Cerrada,Inactivo")
  expect(csv).not.toContain("Calle Las Flores")
})

test("Tipos de tarifa: muestra la tarifa vigente de cada tipo o que no tiene", async ({ page }) => {
  await entrar(page, "/catalogos/tipos")
  const { dialogo, hoja } = await abrirReporte(page, "Reporte de tipos de tarifa")
  await expect(hoja).toContainText("L 120.00 / mes")
  await expect(hoja).toContainText("L 50.00 / mes")
  await expect(hoja).toContainText("Sin tarifa vigente")
  await dialogo.getByLabel("Tercera edad", { exact: true }).click()
  await expect(hoja.getByRole("columnheader", { name: "Tercera edad" })).toBeVisible()

  const csv = await csvDe(page, dialogo, /^tipos-de-tarifa-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(csv).toContain("Tipo de tarifa,Descripción,Tercera edad,Tarifa vigente,Estado")
  expect(csv).toContain("Con cisterna,Conexiones con cisterna,No,Sin tarifa vigente,Activo")
  expect(csv).toContain("Tercera edad,Tarifa reducida para personas adultas mayores,Sí,L 50.00 / mes,Activo")
})

test("Tarifas: separa vigentes e históricas, agrupa por tipo y exporta CSV", async ({ page }) => {
  await entrar(page, "/catalogos/tarifas")
  const { dialogo, hoja } = await abrirReporte(page, "Reporte de tarifas")
  // Parte del tipo que se veía en la pantalla (el primero activo); «Con cisterna» no tiene tarifas.
  await expect(hoja).toContainText("Tipo de tarifa: Con cisterna")
  await expect(hoja).toContainText("No hay datos con estos filtros.")
  await dialogo.getByRole("combobox", { name: "Tipo de tarifa", exact: true }).click()
  await page.getByRole("option", { name: "Todos los tipos", exact: true }).click()
  await expect(hoja).toContainText("L 120.00")
  await expect(hoja).toContainText("L 100.00")
  await expect(hoja).toContainText("Vigente")
  await expect(hoja).toContainText("Histórica")

  await dialogo.getByRole("combobox", { name: "Estado de la tarifa", exact: true }).click()
  await page.getByRole("option", { name: "Histórica", exact: true }).click()
  await expect(hoja).toContainText("L 100.00")
  await expect(hoja).not.toContainText("L 120.00")
  await expect(hoja).toContainText("Estado: Histórica")

  const csv = await csvDe(page, dialogo, /^tarifas-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(csv).toContain("Tipo de tarifa,Monto mensual,Vigente desde,Vigente hasta,Estado")
  expect(csv).toContain("General,L 100.00,01/01/2020,31/12/2023,Histórica")
  expect(csv).not.toContain("L 120.00")
})

// Retirado: «cambio de junta cierra el reporte» de Catálogos. Solo el superadmin cambiaba de junta y ya no entra a Catálogos (módulo cerrado para él).
// El reporte se cierra al cambiar de contexto por el mismo mecanismo que prueban los reportes administrativos (bitácora, cuentas, roles).

test("en móvil alterna opciones y vista previa sin desbordar el reporte", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page, "/catalogos/calles")
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de calles" })
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(hoja).toBeVisible()
  await expect(dialogo.getByRole("combobox", { name: "Sector", exact: true })).toBeHidden()
  expect(await dialogo.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await dialogo.getByRole("radio", { name: "Opciones", exact: true }).click()
  await expect(hoja).toBeHidden()
  await expect(dialogo.getByRole("combobox", { name: "Sector", exact: true })).toBeVisible()
  expect(await dialogo.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await dialogo.getByRole("radio", { name: "Vista previa", exact: true }).click()
  await expect(hoja).toBeVisible()
})
