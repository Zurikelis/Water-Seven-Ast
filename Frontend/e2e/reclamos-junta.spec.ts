import { test, expect, type Page } from "@playwright/test"
import { createRequire } from "node:module"
import { readFile } from "node:fs/promises"
import { demoPassword, reiniciarDatos } from "./fixtures"
import { buildApp } from "../../Backend/src/app"
import { hashPassword } from "../../Backend/src/security/crypto"
import { SecurityRepository } from "../../Backend/src/security/repository"
import { SecurityService } from "../../Backend/src/security/service"
import { LocalSecurityPool } from "../../Backend/scripts/local-security-db"
import { initializeDevelopmentFixture, seedDevelopmentFixture } from "../../Backend/scripts/development-fixture"
import { seedConexion } from "../../Backend/test/cobros-fixture"

const requireBackend = createRequire(new URL("../../Backend/package.json", import.meta.url))
const { PGlite } = requireBackend("@electric-sql/pglite") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/index.js")
const { btree_gist } = requireBackend("@electric-sql/pglite/contrib/btree_gist") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/contrib/btree_gist.js")
let db: InstanceType<typeof PGlite>
let app: Awaited<ReturnType<typeof buildApp>>
let apiBase: string
let hash: string
let access: string
let conexionId: number
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9e0AAAAASUVORK5CYII=", "base64")

test.beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } })
  await initializeDevelopmentFixture(db)
  hash = await hashPassword(await demoPassword())
  const service = await SecurityService.create(new SecurityRepository(new LocalSecurityPool(db)), "testing-secret-with-at-least-thirty-two-bytes", { async sendReset() {} })
  app = await buildApp({ nodeEnv: "test", host: "127.0.0.1", port: 0, corsOrigins: ["http://localhost:5184"], bodyLimit: 1048576, exposeErrors: false }, { security: { service, secureCookie: false, sameSite: "lax", allowedOrigins: ["http://localhost:5184"], rateLimitMax: 1000 } })
  apiBase = (await app.listen({ host: "127.0.0.1", port: 0 })).replace("127.0.0.1", "localhost")
})
test.afterAll(async () => { try { app?.server.closeAllConnections(); await app?.close() } finally { await db?.close() } })
test.beforeEach(async ({ page }) => {
  await reiniciarDatos(db)
  await seedDevelopmentFixture(db, hash)
  conexionId = (await seedConexion(db, { juntaId: 1, codigo: "REC-1", mesesVencidos: 0 })).conexionId
  await seedConexion(db, { juntaId: 2, codigo: "REC-1", mesesVencidos: 0 })
  access = (await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.admin_a", password: await demoPassword() } })).json().accessToken
  await page.route("http://localhost:3101/**", route => route.continue({ url: route.request().url().replace("http://localhost:3101", apiBase) }))
})
async function entrar(page: Page, user = "demo.admin_a") {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill(user)
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await page.goto("/reclamos?junta=1")
}
async function crear(descripcion = "Fuga persistida") {
  const r = await app.inject({ method: "POST", url: "/juntas/1/reclamos", headers: { authorization: `Bearer ${access}` }, payload: { categoria: "reclamo", tipo: "fuga", descripcion, conexionId } })
  expect(r.statusCode, r.body).toBe(201)
  return r.json()
}
async function elegir(page: Page, campo: string, opcion: string) {
  await page.getByRole("dialog").getByLabel(campo, { exact: true }).click()
  await page.getByRole("option", { name: opcion, exact: true }).click()
}

async function crearEn(payload: object) {
  const r = await app.inject({ method: "POST", url: "/juntas/1/reclamos", headers: { authorization: `Bearer ${access}` }, payload })
  expect(r.statusCode, r.body).toBe(201)
  return r.json()
}

test("M-02 lista global: toda la junta con resumen, búsqueda en servidor, respuesta desde la lista y enlace a la ficha", async ({ page }) => {
  const otra = (await seedConexion(db, { juntaId: 1, codigo: "REC-2", mesesVencidos: 0 })).conexionId
  await crearEn({ categoria: "reclamo", tipo: "fuga", descripcion: "Fuga en REC-1", conexionId })
  await crearEn({ categoria: "reclamo", tipo: "sin_agua", descripcion: "Sin agua en REC-2", conexionId: otra })
  await crearEn({ categoria: "consulta", tipo: "otro", descripcion: "Consulta general sin conexión" })
  await entrar(page)
  await expect(page.getByRole("heading", { name: "Reclamos", exact: true, level: 1 })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Ver reclamo #/ })).toHaveCount(3)
  await expect(page.getByRole("region", { name: "Resumen de reclamos" })).toContainText("3")
  await expect(page.getByRole("tab", { name: "Abiertos (3)", exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "REC-1", exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "REC-2", exact: true })).toBeVisible()
  await expect(page.getByText("Sin conexión", { exact: true })).toBeVisible()
  // La creación global queda fuera de esta lista: solo se registra desde la ficha.
  await expect(page.getByRole("button", { name: "Nuevo reclamo", exact: true })).toHaveCount(0)

  const consulta = page.waitForResponse(r => /\/reclamos\?/.test(r.url()) && new URL(r.url()).searchParams.get("q") === "REC-2")
  await page.getByLabel("Buscar reclamos", { exact: true }).fill("REC-2")
  expect((await consulta).status()).toBe(200)
  await expect(page.getByRole("button", { name: /^Ver reclamo #/ })).toHaveCount(1)
  // El conteo de los atajos es de toda la junta, no del filtro.
  await expect(page.getByRole("tab", { name: "Abiertos (3)", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Limpiar", exact: true }).click()
  await expect(page.getByRole("button", { name: /^Ver reclamo #/ })).toHaveCount(3)

  await page.getByRole("button", { name: "Ver reclamo #2", exact: true }).click()
  await elegir(page, "Estado", "Resuelto")
  await page.getByLabel("Respuesta", { exact: true }).fill("Agua restablecida desde la lista")
  await page.getByRole("button", { name: "Guardar respuesta", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByRole("tab", { name: "Abiertos (2)", exact: true })).toBeVisible()
  await expect(page.getByRole("tab", { name: "Resueltos (1)", exact: true })).toBeVisible()
  const respuesta = (await app.inject({ url: "/juntas/1/reclamos/2", headers: { authorization: `Bearer ${access}` } })).json()
  expect(respuesta).toMatchObject({ estado: "resuelto", respuesta: "Agua restablecida desde la lista" })

  const porEstado = page.waitForResponse(r => /\/reclamos\?/.test(r.url()) && new URL(r.url()).searchParams.get("estado") === "resuelto")
  await page.getByRole("tab", { name: "Resueltos (1)", exact: true }).click()
  expect((await porEstado).status()).toBe(200)
  await expect(page.getByRole("button", { name: /^Ver reclamo #/ })).toHaveCount(1)

  await page.getByRole("link", { name: "REC-2", exact: true }).click()
  await expect(page).toHaveURL(/\/abonados\/conexiones\/REC-2/)
})

test("M-02 reporte: hereda filtros, aplica fechas y categoría, y exporta e imprime los mismos resultados", async ({ page }) => {
  const fuga = await crearEn({ categoria: "reclamo", tipo: "fuga", descripcion: "Reporte fuga Alfa", conexionId })
  await crearEn({ categoria: "reclamo", tipo: "sin_agua", descripcion: "Reporte sin agua Beta", conexionId })
  await crearEn({ categoria: "consulta", tipo: "otro", descripcion: "Reporte consulta Gamma" })
  await entrar(page)

  const busquedaLista = page.waitForResponse(r => /\/reclamos\?/.test(r.url()) && new URL(r.url()).searchParams.get("q") === "Reporte")
  await page.getByLabel("Buscar reclamos", { exact: true }).fill("Reporte")
  await busquedaLista
  await page.getByRole("tab", { name: "Abiertos (3)", exact: true }).click()
  await page.getByRole("button", { name: "Reportes", exact: true }).click()

  const dialogo = page.getByRole("dialog", { name: "Reporte de reclamos" })
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(dialogo.getByLabel("Buscar", { exact: true })).toHaveValue("Reporte")
  await expect(dialogo.getByRole("combobox", { name: "Estado" })).toContainText("Abierto")
  await expect(hoja).toContainText("Reporte fuga Alfa")
  await expect(hoja).toContainText("Reporte sin agua Beta")
  await expect(hoja).toContainText("Reporte consulta Gamma")

  await dialogo.getByRole("combobox", { name: "Categoría" }).click()
  await page.getByRole("option", { name: "Reclamo", exact: true }).click()
  await expect(hoja).toContainText("Reporte fuga Alfa")
  await expect(hoja).toContainText("Reporte sin agua Beta")
  await expect(hoja).not.toContainText("Reporte consulta Gamma")

  const busquedaReporte = page.waitForResponse(r => /\/reclamos\?/.test(r.url()) && new URL(r.url()).searchParams.get("q") === "Beta")
  await dialogo.getByLabel("Buscar", { exact: true }).fill("Beta")
  await busquedaReporte
  await expect(hoja).toContainText("Reporte sin agua Beta")
  await expect(hoja).not.toContainText("Reporte fuga Alfa")

  const restaurarBusqueda = page.waitForResponse(r => /\/reclamos\?/.test(r.url()) && new URL(r.url()).searchParams.get("q") === "Reporte")
  await dialogo.getByLabel("Buscar", { exact: true }).fill("Reporte")
  await restaurarBusqueda

  const dia = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Tegucigalpa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(fuga.fecha))
  const rangoFecha = page.waitForResponse(r => {
    const url = new URL(r.url())
    return /\/reclamos\?/.test(r.url()) && url.searchParams.get("hasta") === dia
  })
  await dialogo.getByLabel("Desde", { exact: true }).fill(dia)
  await dialogo.getByLabel("Hasta", { exact: true }).fill(dia)
  await rangoFecha
  await expect(hoja).toContainText("Reporte fuga Alfa")
  await expect(hoja).toContainText("Reporte sin agua Beta")

  await dialogo.getByRole("combobox", { name: "Tipo de problema" }).click()
  await page.getByRole("option", { name: "Fuga", exact: true }).click()
  await expect(hoja).toContainText("Reporte fuga Alfa")
  await expect(hoja).not.toContainText("Reporte sin agua Beta")

  const mostrarFiltros = dialogo.getByRole("switch", { name: "Mostrar filtros en la hoja" })
  await mostrarFiltros.click()
  await expect(hoja).not.toContainText("Filtros:")
  await expect(hoja).toContainText("Reporte fuga Alfa")
  await mostrarFiltros.click()
  await expect(hoja).toContainText("Categoría: Reclamo")

  await dialogo.getByLabel("Respuesta", { exact: true }).click()
  await expect(hoja.getByRole("columnheader", { name: "Respuesta" })).toBeVisible()
  const descarga = page.waitForEvent("download")
  await dialogo.getByRole("button", { name: "Descargar CSV", exact: true }).click()
  const archivo = await descarga
  const csv = await readFile((await archivo.path())!, "utf8")
  expect(csv.startsWith("﻿")).toBe(true)
  expect(csv).toContain("Reporte fuga Alfa")
  expect(csv).not.toContain("Reporte sin agua Beta")
  expect(csv).not.toContain("Reporte consulta Gamma")

  await page.evaluate(() => { window.print = () => {} })
  await dialogo.getByRole("button", { name: "Imprimir", exact: true }).click()
  await expect(page.locator("[data-reporte-impresion]").getByRole("article", { name: "Reporte", includeHidden: true })).toContainText("Reporte fuga Alfa")
  await page.emulateMedia({ media: "print" })
  await expect(page.locator("[data-reporte-impresion]")).toContainText("Categoría: Reclamo")
  await page.emulateMedia({ media: "screen" })
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  await expect(page.locator("[data-reporte-impresion]")).toHaveCount(0)
})

test("M-02 reporte: opciones móviles y orientación cambian la vista previa", async ({ page }) => {
  await crearEn({ categoria: "reclamo", tipo: "fuga", descripcion: "Reporte móvil", conexionId })
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page)
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de reclamos" })
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(hoja).toBeVisible()
  await expect(dialogo.getByRole("combobox", { name: "Estado" })).toBeHidden()
  expect(await dialogo.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialogo.getByRole("radio", { name: "Opciones", exact: true }).click()
  await expect(hoja).toBeHidden()
  await expect(dialogo.getByRole("combobox", { name: "Estado" })).toBeVisible()
  await dialogo.getByRole("radio", { name: "Vista previa", exact: true }).click()
  await expect(hoja).toBeVisible()

  await page.setViewportSize({ width: 1280, height: 900 })
  const vertical = (await hoja.boundingBox())!.width
  await dialogo.getByRole("radio", { name: "Horizontal", exact: true }).click()
  await expect.poll(async () => (await hoja.boundingBox())!.width).toBeGreaterThan(vertical + 40)
  await dialogo.getByRole("radio", { name: "Vertical", exact: true }).click()
  await expect.poll(async () => (await hoja.boundingBox())!.width).toBe(vertical)
})

test("M-02 reporte: muestra el error de carga y permite reintentar", async ({ page }) => {
  await crearEn({ categoria: "reclamo", tipo: "fuga", descripcion: "Reporte reintento", conexionId })
  await entrar(page)
  let falla = true
  await page.route("**/juntas/1/reclamos?**", (route) => {
    const url = new URL(route.request().url())
    if (falla && url.searchParams.get("limit") === "100") {
      return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL", message: "No se pudo cargar el reporte" } }) })
    }
    return route.fallback()
  })
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de reclamos" })
  await expect(dialogo.getByRole("alert").filter({ hasText: "No se pudo cargar el reporte" })).toBeVisible()
  await expect(dialogo.getByRole("button", { name: "Imprimir", exact: true })).toBeDisabled()
  falla = false
  await dialogo.getByRole("button", { name: "Reintentar", exact: true }).click()
  await expect(dialogo.getByRole("article", { name: "Reporte" })).toContainText("Reporte reintento")
})

test("M-02 acceso: el menú ofrece «Reclamos» con reclamos.ver y la ficha enlaza a la lista de la junta", async ({ page }) => {
  await crear("Fuga para el menú")
  await entrar(page)
  await expect(page.getByRole("link", { name: "Reclamos", exact: true })).toBeVisible()
  await page.goto("/abonados/conexiones/REC-1?junta=1&tab=reclamos")
  await page.getByRole("link", { name: "Ver los reclamos de toda la junta" }).click()
  await expect(page).toHaveURL(/\/reclamos\?junta=1/)
  await expect(page.getByRole("button", { name: "Ver reclamo #1", exact: true })).toBeVisible()
})

test("M-02 permisos: sin reclamos.ver no aparece «Reclamos» en el menú y la ruta no hace peticiones", async ({ page }) => {
  await crear("No debe verse")
  await db.query("INSERT INTO roles_permisos(rol_id,permiso_id) SELECT 3,permiso_id FROM permisos WHERE codigo=ANY($1::text[])", [["abonados.ver", "conexiones.ver"]])
  const peticiones: string[] = []
  page.on("request", r => { if (/\/juntas\/\d+\/reclamos(?:[/?]|$)/.test(r.url())) peticiones.push(r.url()) })
  await entrar(page, "demo.tesorero")
  await expect(page.getByRole("alert")).toContainText("No tienes permisos")
  await expect(page.getByText("No debe verse", { exact: true })).toHaveCount(0)
  await page.goto("/abonados?junta=1")
  await expect(page.getByRole("heading", { name: "Abonados", exact: true, level: 1 })).toBeVisible()
  await expect(page.getByRole("link", { name: "Reclamos", exact: true })).toHaveCount(0)
  expect(peticiones).toEqual([])
})

// Retirado: «V14 cambio de junta» en este módulo. Una cuenta pertenece a una sola junta y el superadmin (el único que cambiaba de junta) ya no entra a los módulos;
// V14 sigue cubierto en las pantallas administrativas (security, bitácora, catálogos).

