import { test, expect, type Page } from "@playwright/test"
import { createRequire } from "node:module"
import { demoPassword, reiniciarDatos } from "./fixtures"
import { buildApp } from "../../Backend/src/app"
import { hashPassword } from "../../Backend/src/security/crypto"
import { SecurityRepository } from "../../Backend/src/security/repository"
import { SecurityService } from "../../Backend/src/security/service"
import { LocalSecurityPool } from "../../Backend/scripts/local-security-db"
import { initializeDevelopmentFixture, seedDevelopmentFixture } from "../../Backend/scripts/development-fixture"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"

const requireBackend = createRequire(new URL("../../Backend/package.json", import.meta.url))
const { PGlite } = requireBackend("@electric-sql/pglite") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/index.js")
const { btree_gist } = requireBackend("@electric-sql/pglite/contrib/btree_gist") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/contrib/btree_gist.js")
let db: InstanceType<typeof PGlite>
let app: Awaited<ReturnType<typeof buildApp>>
let apiBase: string
let hash: string
let correoArchivo: URL

test.beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } })
  await initializeDevelopmentFixture(db)
  hash = await hashPassword(await demoPassword())
  const service = await SecurityService.create(new SecurityRepository(new LocalSecurityPool(db)), "testing-secret-with-at-least-thirty-two-bytes", { async sendReset() {} })
  app = await buildApp({ nodeEnv: "test", host: "127.0.0.1", port: 0, corsOrigins: ["http://localhost:5184"], bodyLimit: 1048576, exposeErrors: false }, { security: { service, secureCookie: false, sameSite: "lax", allowedOrigins: ["http://localhost:5184"], rateLimitMax: 1000 }, invitacionesMailer: { async enviar(mail) { const carpeta = new URL("../../Backend/.local/mail/", import.meta.url); await mkdir(carpeta, { recursive: true }); correoArchivo = new URL(`invitacion-e2e-${randomUUID()}.txt`, carpeta); await writeFile(correoArchivo, `Para: ${mail.email}\nhttp://localhost:5184/invitacion/${mail.token}`, { mode: 0o600 }) } } })
  apiBase = (await app.listen({ host: "127.0.0.1", port: 0 })).replace("127.0.0.1", "localhost")
})
test.afterAll(async () => { try { app?.server.closeAllConnections(); await app?.close() } finally { await db?.close() } })
test.beforeEach(async ({ page }) => {
  await reiniciarDatos(db)
  await seedDevelopmentFixture(db, hash)
  await page.route("http://localhost:3101/**", route => route.continue({ url: route.request().url().replace("http://localhost:3101", apiBase) }))
})
async function entrar(page: Page, user = "demo.admin_a") {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill(user)
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await page.goto("/usuarios/invitaciones?junta=1")
}

async function invitar(page: Page, email: string) {
  await page.getByRole("button", { name: "Invitar usuario", exact: true }).first().click()
  const dialogo = page.getByRole("dialog")
  await dialogo.getByLabel("Correo de la persona", { exact: true }).fill(email)
  await dialogo.getByRole("checkbox").first().check()
  await dialogo.getByRole("button", { name: "Enviar invitación", exact: true }).click()
  await expect(dialogo).toBeHidden()
  await expect(page.getByText(email, { exact: true }).first()).toBeVisible()
}

test("La vista previa de la invitación usa el diseño de la plantilla del correo y su botón no se puede pulsar", async ({ page }) => {
  await entrar(page)
  await invitar(page, "plantilla.correo@example.test")
  const vista = page.getByRole("figure", { name: "Vista previa del correo de invitación" })
  await expect(vista).toBeVisible()
  await expect(vista.getByRole("heading", { name: /^Invitación a / })).toBeVisible()
  await expect(vista).toContainText("plantilla.correo@example.test")
  await expect(vista).toContainText("Vas a elegir tu propio nombre de usuario y tu contraseña")
  await expect(vista).toContainText("Propiedad de los alumnos de Seminario de Software III Parcial de la UNICAH")
  const boton = vista.getByRole("button", { name: "Aceptar invitación", exact: true })
  await expect(boton).toHaveAttribute("aria-disabled", "true")
  await expect(boton).toHaveCSS("pointer-events", "none")
  // El enlace personal nunca llega al navegador: la vista previa no trae ningún enlace.
  await expect(vista.getByRole("link")).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 1700 })
  await vista.screenshot({ path: process.env.CAPTURA_VISTA_PREVIA ?? "test-results/vista-previa-correo.png" })
})

test("Fase 2: un correo sin dominio se señala junto al campo y no deja enviar la invitación", async ({ page }) => {
  await entrar(page)
  await page.getByRole("button", { name: "Invitar usuario", exact: true }).first().click()
  const dialogo = page.getByRole("dialog")
  const correo = dialogo.getByLabel("Correo de la persona", { exact: true })
  const enviar = dialogo.getByRole("button", { name: "Enviar invitación", exact: true })
  await dialogo.getByRole("checkbox").first().check()
  await correo.fill("ana@correo")
  await expect(dialogo.getByRole("alert").filter({ hasText: "correo válido" })).toBeVisible()
  await expect(correo).toHaveAttribute("aria-invalid", "true")
  await expect(enviar).toBeDisabled()
  await correo.fill("ana@correo.com")
  await expect(dialogo.getByRole("alert").filter({ hasText: "correo válido" })).toHaveCount(0)
  await expect(enviar).toBeEnabled()
})

test("Invitaciones: invitar, correo local, aceptar sin sesión y entrar con cuenta nueva", async ({ page, browser }) => {
  await entrar(page)
  await page.getByRole("button", { name: "Invitar usuario", exact: true }).first().click()
  await page.getByLabel("Correo de la persona", { exact: true }).fill("invitada@example.test")
  await page.getByRole("dialog").getByRole("checkbox").first().check()
  await page.getByRole("button", { name: "Enviar invitación", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  expect((await db.query("SELECT count(*)::int AS total FROM invitaciones")).rows).toEqual([{ total: 1 }])
  await expect(page.getByText("invitada@example.test", { exact: true }).first()).toBeVisible()
  const correo = await readFile(correoArchivo, "utf8")
  const enlace = correo.match(/http:\/\/localhost:5184\/invitacion\/[A-Za-z0-9_-]+/)![0]
  const contexto = await browser.newContext({ viewport: { width: 375, height: 900 } })
  try {
    const invitada = await contexto.newPage()
    await invitada.route("http://localhost:3101/**", r => r.continue({ url: r.request().url().replace("http://localhost:3101", apiBase) }))
    await invitada.goto(enlace)
    await expect(invitada.getByRole("heading", { name: /Demo Junta A/ })).toBeVisible()
    await invitada.getByLabel("DNI", { exact: true }).fill("8500000008888")
    await invitada.getByLabel("Primer nombre", { exact: true }).fill("María")
    await invitada.getByLabel("Primer apellido", { exact: true }).fill("Invitada")
    await invitada.getByLabel("Nombre de usuario", { exact: true }).fill("persona.invitada")
    await invitada.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
    await invitada.getByLabel("Confirmar contraseña", { exact: true }).fill(await demoPassword())
    expect(await invitada.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await invitada.getByRole("button", { name: "Crear mi cuenta", exact: true }).click()
    await expect(invitada.getByRole("heading", { name: "Tu cuenta está lista", exact: true })).toBeVisible()
    await invitada.getByRole("link", { name: "Iniciar sesión", exact: true }).click()
    await invitada.getByLabel("Usuario o correo").fill("persona.invitada")
    await invitada.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
    await invitada.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
    await expect(invitada.getByRole("button", { name: "Entrar a Demo Junta A", exact: true })).toBeVisible()
    await invitada.goto(enlace)
    await expect(invitada.getByRole("heading", { name: "Invitación no disponible", exact: true })).toBeVisible()
  } finally { await contexto.close() }
})

test("Invitaciones: 409 conserva formulario, reenvío429 y revocación invalidan enlace genéricamente", async ({ page }) => {
  await entrar(page)
  await page.getByRole("button", { name: "Invitar usuario", exact: true }).first().click()
  await page.getByLabel("Correo de la persona", { exact: true }).fill("revocada@example.test")
  await page.getByRole("dialog").getByRole("checkbox").first().check()
  const patron = "**/juntas/1/invitaciones"
  await page.route(patron, r => r.request().method() === "POST" ? r.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "CONFLICT", message: "Invitación pendiente existente" } }) }) : r.fallback())
  await page.getByRole("button", { name: "Enviar invitación", exact: true }).click()
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("pendiente existente")
  await expect(page.getByLabel("Correo de la persona", { exact: true })).toHaveValue("revocada@example.test")
  await page.unroute(patron)
  await page.getByRole("button", { name: "Enviar invitación", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  let enlace = (await readFile(correoArchivo, "utf8")).match(/http:\/\/localhost:5184\/invitacion\/[A-Za-z0-9_-]+/)![0]
  await page.getByRole("button", { name: "Reenviar invitación", exact: true }).click()
  await expect(page.getByRole("alert")).toContainText("60")
  // Solo el fixture simula el tiempo transcurrido; no esperar ni cambiar el límite real.
  await db.exec("ALTER TABLE invitaciones DISABLE TRIGGER trg_invitaciones_guarda")
  try { await db.exec("UPDATE invitaciones SET ultimo_envio_en=now()-interval '61 seconds'") }
  finally { await db.exec("ALTER TABLE invitaciones ENABLE TRIGGER trg_invitaciones_guarda") }
  const reenvio = page.waitForResponse(r => /\/invitaciones\/\d+\/reenvio$/.test(r.url()))
  await page.getByRole("button", { name: "Reenviar invitación", exact: true }).click()
  expect((await reenvio).status()).toBe(200)
  const anterior = new URL(enlace).pathname.replace("/invitacion/", "/invitaciones/")
  expect((await app.inject(anterior)).statusCode).toBe(404)
  enlace = (await readFile(correoArchivo, "utf8")).match(/http:\/\/localhost:5184\/invitacion\/[A-Za-z0-9_-]+/)![0]
  page.once("dialog", d => d.accept())
  await page.getByRole("button", { name: "Revocar invitación", exact: true }).click()
  await expect(page.getByText("Revocada", { exact: true }).first()).toBeVisible()
  await page.goto(enlace)
  await expect(page.getByRole("heading", { name: "Invitación no disponible", exact: true })).toBeVisible()
})

test("Invitaciones sin permiso: aviso y cero consultas de usuarios o invitaciones", async ({ page }) => {
  const llamadas: string[] = []
  page.on("request", r => { if (/\/juntas\/1\/(usuarios|invitaciones)(?:[/?]|$)/.test(r.url())) llamadas.push(r.url()) })
  await entrar(page, "demo.tesorero")
  await expect(page.getByRole("alert")).toContainText("No tienes permisos")
  expect(llamadas).toEqual([])
})

test("Invitaciones: error de roles ofrece reintento y conserva correo y mensaje", async ({ page }) => {
  await page.route("**/juntas/1/roles", route => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Catálogo de roles no disponible" } }) }))
  await entrar(page)
  await page.getByRole("button", { name: "Invitar usuario", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Correo de la persona", { exact: true }).fill("recuperable@example.test")
  await dialog.getByLabel("Mensaje (opcional)", { exact: true }).fill("Conservar invitación")
  await expect(dialog.getByRole("alert")).toContainText("Catálogo de roles no disponible")
  await expect(dialog.getByRole("button", { name: "Enviar invitación", exact: true })).toBeDisabled()
  await page.unroute("**/juntas/1/roles")
  await dialog.getByRole("button", { name: "Reintentar roles", exact: true }).click()
  await expect(dialog.getByRole("checkbox").first()).toBeVisible()
  await expect(dialog.getByLabel("Correo de la persona", { exact: true })).toHaveValue("recuperable@example.test")
  await expect(dialog.getByLabel("Mensaje (opcional)", { exact: true })).toHaveValue("Conservar invitación")
  await dialog.getByRole("checkbox").first().check()
  await dialog.getByRole("button", { name: "Enviar invitación", exact: true }).click()
  await expect(dialog).toBeHidden()
  expect((await db.query("SELECT correo FROM invitaciones")).rows).toEqual([{ correo: "recuperable@example.test" }])
})

test("Reporte de invitaciones: hereda filtros y exporta e imprime los mismos resultados", async ({ page }) => {
  await entrar(page)
  await invitar(page, "reporte.alpha@example.test")
  await invitar(page, "reporte.beta@example.test")

  const filtroLista = page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.pathname.endsWith("/juntas/1/invitaciones") && url.searchParams.get("q") === "reporte.alpha"
  })
  await page.getByLabel("Buscar invitaciones por correo", { exact: true }).fill("reporte.alpha")
  await filtroLista
  await page.getByRole("tab", { name: /^Sin responder/ }).click()
  const cargaInicial = page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.pathname.endsWith("/juntas/1/invitaciones") && url.searchParams.get("limit") === "100" && url.searchParams.get("q") === "reporte.alpha"
  })
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de invitaciones" })
  await cargaInicial
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(dialogo.getByLabel("Buscar por correo", { exact: true })).toHaveValue("reporte.alpha")
  await expect(dialogo.getByRole("combobox", { name: "Estado" })).toContainText("Pendiente")
  await expect(hoja).toContainText("reporte.alpha@example.test")
  await expect(hoja).not.toContainText("reporte.beta@example.test")

  const busquedaReporte = page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.pathname.endsWith("/juntas/1/invitaciones") && url.searchParams.get("limit") === "100" && url.searchParams.get("q") === "reporte.beta"
  })
  await dialogo.getByLabel("Buscar por correo", { exact: true }).fill("reporte.beta")
  await busquedaReporte
  await expect(hoja).toContainText("reporte.beta@example.test")
  await expect(hoja).not.toContainText("reporte.alpha@example.test")

  await dialogo.getByLabel("Invitada por", { exact: true }).click()
  await expect(hoja.getByRole("columnheader", { name: "Invitada por" })).toBeVisible()
  const descarga = page.waitForEvent("download")
  await dialogo.getByRole("button", { name: "Descargar CSV", exact: true }).click()
  const archivo = await descarga
  const csv = await readFile((await archivo.path())!, "utf8")
  expect(csv.startsWith("﻿")).toBe(true)
  expect(csv).toContain("reporte.beta@example.test")
  expect(csv).not.toContain("reporte.alpha@example.test")
  expect(csv).toContain("Invitada por")

  await page.evaluate(() => { window.print = () => {} })
  await dialogo.getByRole("button", { name: "Imprimir", exact: true }).click()
  await expect(page.locator("[data-reporte-impresion]").getByRole("article", { name: "Reporte", includeHidden: true })).toContainText("reporte.beta@example.test")
  await page.emulateMedia({ media: "print" })
  await expect(page.locator("[data-reporte-impresion]")).toContainText("Estado: Pendiente")
  await page.emulateMedia({ media: "screen" })
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  await expect(page.locator("[data-reporte-impresion]")).toHaveCount(0)
})

test("Reporte de invitaciones: opciones móviles y orientación de la hoja", async ({ page }) => {
  await entrar(page)
  await invitar(page, "reporte.movil@example.test")
  await page.setViewportSize({ width: 390, height: 844 })
  // En móvil la invitación recién enviada abre su detalle: se vuelve a la lista, donde está «Reportes».
  await page.getByRole("button", { name: "Invitaciones", exact: true }).click()
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de invitaciones" })
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(hoja).toBeVisible()
  await expect(dialogo.getByRole("combobox", { name: "Estado" })).toBeHidden()
  expect(await dialogo.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialogo.getByRole("radio", { name: "Opciones", exact: true }).click()
  await expect(hoja).toBeHidden()
  await expect(dialogo.getByRole("combobox", { name: "Estado" })).toBeVisible()
  expect(await dialogo.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialogo.getByRole("radio", { name: "Vista previa", exact: true }).click()
  await expect(hoja).toBeVisible()

  await page.setViewportSize({ width: 1280, height: 900 })
  const vertical = (await hoja.boundingBox())!.width
  await dialogo.getByRole("radio", { name: "Horizontal", exact: true }).click()
  await expect.poll(async () => (await hoja.boundingBox())!.width).toBeGreaterThan(vertical + 40)
  const horizontal = (await hoja.boundingBox())!.width
  await dialogo.getByRole("radio", { name: "Vertical", exact: true }).click()
  // Vuelve a ser la hoja estrecha: no se compara al píxel porque la barra de desplazamiento de la vista previa mueve entre 7 y 20 px según la altura.
  await expect.poll(async () => (await hoja.boundingBox())!.width).toBeLessThan(horizontal - 40)
})

test("Reporte de invitaciones: muestra error de carga y permite reintentar", async ({ page }) => {
  await entrar(page)
  await invitar(page, "reporte.reintento@example.test")
  let falla = true
  await page.route("**/juntas/1/invitaciones?**", route => {
    const url = new URL(route.request().url())
    if (falla && url.searchParams.get("limit") === "100") {
      return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL", message: "No se pudo cargar el reporte" } }) })
    }
    return route.fallback()
  })
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de invitaciones" })
  await expect(dialogo.getByRole("alert").filter({ hasText: "No se pudo cargar el reporte" })).toBeVisible()
  await expect(dialogo.getByRole("button", { name: "Imprimir", exact: true })).toBeDisabled()
  falla = false
  await dialogo.getByRole("button", { name: "Reintentar", exact: true }).click()
  await expect(dialogo.getByRole("article", { name: "Reporte" })).toContainText("reporte.reintento@example.test")
})
