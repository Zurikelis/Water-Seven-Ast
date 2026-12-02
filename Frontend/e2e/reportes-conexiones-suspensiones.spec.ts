// Excepción de carril anotada (RULES §5): prueba escrita por Frontend junto con los reportes de Conexiones y Suspensiones; QA la revisa y la hace suya.
import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { buildApp } from "../../Backend/src/app"
import { hashPassword } from "../../Backend/src/security/crypto"
import { SecurityRepository } from "../../Backend/src/security/repository"
import { SecurityService } from "../../Backend/src/security/service"
import { LocalSecurityPool } from "../../Backend/scripts/local-security-db"
import { initializeDevelopmentFixture, seedDevelopmentFixture } from "../../Backend/scripts/development-fixture"
import { pagarDeuda, seedConexion } from "../../Backend/test/cobros-fixture"

const backendRequire = createRequire(new URL("../../Backend/package.json", import.meta.url))
const { PGlite } = backendRequire("@electric-sql/pglite") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/index.js")
const { btree_gist } = backendRequire("@electric-sql/pglite/contrib/btree_gist") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/contrib/btree_gist.js")

const CLAVE = "Demo.Reportes.2026!"
let db: InstanceType<typeof PGlite>
let app: Awaited<ReturnType<typeof buildApp>>
let apiBase: string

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
  const token = (await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.admin_a", password: CLAVE } })).json().accessToken as string
  const llamar = async (url: string, payload: object, esperado: number) => {
    const r = await app.inject({ method: "POST", url: `/juntas/1${url}`, headers: { authorization: `Bearer ${token}` }, payload })
    expect(r.statusCode, r.body).toBe(esperado)
  }

  // Catálogo financiero mínimo para que un pago genere su ingreso.
  await db.query("INSERT INTO cuentas_bancarias(junta_id,tipo,alias) VALUES($1,$2,$3)", [1, "caja", "Caja de la junta"])
  const categoria = (await db.query<{ id: number }>("INSERT INTO categorias_financieras(nombre,tipo) VALUES($1,$2) RETURNING categoria_id AS id", ["Mensualidades", "ingreso"])).rows[0]!
  for (const tipo of ["mensualidad", "reconexion", "pegue", "multa"]) await db.query("INSERT INTO mapeo_cargo_categoria(tipo_cargo,categoria_id) VALUES($1,$2)", [tipo, categoria.id])

  // CX-001 al día; CX-002 debe 2 meses; CX-003 debe 4 (a suspender); CX-004 debe 5 y queda suspendida; CX-005 debe 4, se suspende y se reconecta.
  const c1 = await seedConexion(db, { juntaId: 1, codigo: "CX-001", mesesVencidos: 0, sector: "Centro", nombre: "Marta" })
  const c2 = await seedConexion(db, { juntaId: 1, codigo: "CX-002", mesesVencidos: 2, sector: "Barrio Nuevo", nombre: "José" })
  const c3 = await seedConexion(db, { juntaId: 1, codigo: "CX-003", mesesVencidos: 4, sector: "Centro", nombre: "Rosa" })
  const c4 = await seedConexion(db, { juntaId: 1, codigo: "CX-004", mesesVencidos: 5, sector: "El Mirador", nombre: "Luis" })
  const c5 = await seedConexion(db, { juntaId: 1, codigo: "CX-005", mesesVencidos: 4, sector: "Barrio Nuevo", nombre: "Carmen" })
  expect([c1, c2, c3].every((c) => c.conexionId > 0)).toBe(true)
  await llamar(`/conexiones/${c4.conexionId}/suspension`, { motivo: "Mora de cinco meses", forzar: true }, 200)
  await llamar(`/conexiones/${c5.conexionId}/suspension`, { motivo: "Mora de cuatro meses", forzar: true }, 200)
  // Una conexión con deuda no se reconecta: se paga todo lo pendiente y luego se reconecta.
  await pagarDeuda(db, c5.conexionId)
  await llamar(`/conexiones/${c5.conexionId}/reconexion`, {}, 200)
})
test.afterAll(async () => {
  if (app) { const cierre = app.close(); app.server.closeAllConnections(); await cierre }
  await db?.close()
})
test.beforeEach(async ({ page }) => {
  await page.route("http://localhost:3101/**", (route) => route.continue({ url: route.request().url().replace("http://localhost:3101", apiBase) }))
})

async function entrar(page: Page, ruta: string) {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill("demo.admin_a")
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

test("Conexiones: une abonado y sector, filtra por estado, agrupa y exporta CSV e impresión", async ({ page }) => {
  await entrar(page, "/conexiones")
  const { dialogo, hoja } = await abrirReporte(page, "Reporte de conexiones")
  for (const codigo of ["CX-001", "CX-002", "CX-003", "CX-004", "CX-005"]) await expect(hoja).toContainText(codigo)
  await expect(hoja).toContainText("Marta Prueba")
  await expect(hoja).toContainText("Barrio Nuevo")
  await expect(hoja).toContainText("Suspendida")

  await dialogo.getByRole("combobox", { name: "Estado de la conexión", exact: true }).click()
  await page.getByRole("option", { name: "Suspendida", exact: true }).click()
  await expect(hoja).toContainText("CX-004")
  await expect(hoja).not.toContainText("CX-001")
  await expect(hoja).toContainText("Estado: suspendida")

  let csv = await csvDe(page, dialogo, /^conexiones-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(csv).toContain("Conexión,Abonado,Dirección,Sector,Tarifa,Estado,Fecha de alta")
  expect(csv).toContain("CX-004,Luis Prueba,Dirección de prueba,El Mirador")
  expect(csv).not.toContain("CX-001")
  // La columna Tarifa lleva el nombre del tipo de tarifa, no su código interno (DEF-016).
  const tipo = (await db.query<{ codigo: string; nombre: string }>("SELECT codigo, nombre FROM tipos_tarifa WHERE junta_id = 1 ORDER BY tipo_tarifa_id LIMIT 1")).rows[0]!
  expect(tipo.codigo).not.toBe(tipo.nombre)
  expect(csv).toContain(tipo.nombre)
  expect(csv).not.toContain(`,${tipo.codigo},`)

  await dialogo.getByRole("switch", { name: "Agrupar por sector" }).click()
  csv = await csvDe(page, dialogo, /^conexiones-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(csv).toContain("Sector,Conexión,Abonado,Dirección,Tarifa,Estado,Fecha de alta")
  expect(csv).toContain("El Mirador,CX-004,Luis Prueba")

  await page.evaluate(() => {
    ;(window as unknown as { __impresiones: number }).__impresiones = 0
    window.print = () => { (window as unknown as { __impresiones: number }).__impresiones++ }
  })
  await dialogo.getByRole("button", { name: "Imprimir", exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __impresiones: number }).__impresiones)).toBe(1)
  await page.emulateMedia({ media: "print" })
  await expect(page.locator("[data-reporte-impresion]").getByRole("article", { name: "Reporte" })).toContainText("CX-004")
  await page.emulateMedia({ media: "screen" })
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  await expect(page.locator("[data-reporte-impresion]")).toHaveCount(0)
})

test("Conexiones en mora: muestra deuda y meses, a suspender filtra por el umbral y el DNI sale enmascarado", async ({ page }) => {
  await entrar(page, "/conexiones")
  const { dialogo, hoja } = await abrirReporte(page, "Reporte de conexiones")
  await dialogo.getByRole("radio", { name: "En mora", exact: true }).click()
  await expect(hoja.getByRole("columnheader", { name: "Deuda total" })).toBeVisible()
  await expect(hoja).toContainText("CX-002")
  await expect(hoja).not.toContainText("CX-001")
  await expect(hoja).not.toContainText("0801")

  await dialogo.getByLabel("DNI", { exact: true }).click()
  await expect(hoja).toContainText("0801-••••-•••••")

  await dialogo.getByRole("radio", { name: "A suspender", exact: true }).click()
  await expect(hoja).toContainText("CX-003")
  await expect(hoja).not.toContainText("CX-002")

  const csv = await csvDe(page, dialogo, /^conexiones-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(csv).toContain("Conexión,Abonado,DNI,Sector,Estado,Meses,Deuda total,A suspender")
  expect(csv).toMatch(/CX-003,Rosa Prueba,0801-••••-•••••,Centro,Activa,4,L 400\.00,Sí/)
  expect(csv).not.toContain("CX-002")
})

test("Suspensiones: filtra las suspendidas ahora, busca por código y exporta CSV con estado y reconexión", async ({ page }) => {
  await entrar(page, "/suspensiones")
  const { dialogo, hoja } = await abrirReporte(page, "Reporte de suspensiones")
  await expect(hoja).toContainText("CX-004")
  await expect(hoja).toContainText("CX-005")
  await expect(hoja).toContainText("Mora de cinco meses")
  await expect(hoja).toContainText("Reconectada")

  await dialogo.getByRole("radio", { name: "Suspendidas ahora", exact: true }).click()
  await expect(hoja).toContainText("CX-004")
  await expect(hoja).not.toContainText("CX-005")

  await dialogo.getByRole("radio", { name: "Todas", exact: true }).click()
  await dialogo.getByLabel("Buscar", { exact: true }).fill("CX-005")
  await expect(hoja).toContainText("CX-005")
  await expect(hoja).not.toContainText("CX-004")
  await expect(hoja).toContainText("Búsqueda: «CX-005»")

  const csv = await csvDe(page, dialogo, /^suspensiones-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(csv).toContain("Conexión,Suspendida el,Motivo,Meses adeudados,Estado,Reconectada el")
  expect(csv).toMatch(/CX-005,\d{2}\/\d{2}\/\d{4},Mora de cuatro meses,4,Reconectada,\d{2}\/\d{2}\/\d{4}/)
  expect(csv).not.toContain("CX-004")
})

test("en móvil los reportes de Conexiones y Suspensiones no desbordan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page, "/conexiones")
  let abierto = await abrirReporte(page, "Reporte de conexiones")
  await expect(abierto.dialogo.getByRole("combobox", { name: "Sector", exact: true })).toBeHidden()
  expect(await abierto.dialogo.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await abierto.dialogo.getByRole("radio", { name: "Opciones", exact: true }).click()
  await expect(abierto.hoja).toBeHidden()
  await expect(abierto.dialogo.getByRole("combobox", { name: "Sector", exact: true })).toBeVisible()
  expect(await abierto.dialogo.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await page.keyboard.press("Escape")

  await page.goto("/suspensiones?junta=1")
  abierto = await abrirReporte(page, "Reporte de suspensiones")
  expect(await abierto.dialogo.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
  await abierto.dialogo.getByRole("radio", { name: "Opciones", exact: true }).click()
  await expect(abierto.dialogo.getByLabel("Buscar", { exact: true })).toBeVisible()
  expect(await abierto.dialogo.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true)
})
