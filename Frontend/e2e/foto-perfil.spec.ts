import { test, expect, type Page } from "@playwright/test"
import { createRequire } from "node:module"
import { demoPassword, reiniciarDatos } from "./fixtures"
import { buildApp } from "../../Backend/src/app"
import { hashPassword } from "../../Backend/src/security/crypto"
import { SecurityRepository } from "../../Backend/src/security/repository"
import { SecurityService } from "../../Backend/src/security/service"
import { LocalSecurityPool } from "../../Backend/scripts/local-security-db"
import { initializeDevelopmentFixture, seedDevelopmentFixture } from "../../Backend/scripts/development-fixture"
import { AlmacenamientoFotosMemoria } from "../../Backend/test/almacenamiento-fotos-memoria"

const requireBackend = createRequire(new URL("../../Backend/package.json", import.meta.url))
const { PGlite } = requireBackend("@electric-sql/pglite") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/index.js")
const { btree_gist } = requireBackend("@electric-sql/pglite/contrib/btree_gist") as typeof import("../../Backend/node_modules/@electric-sql/pglite/dist/contrib/btree_gist.js")
let db: InstanceType<typeof PGlite>
let app: Awaited<ReturnType<typeof buildApp>>
let apiBase: string
let hash: string
const almacenamiento = new AlmacenamientoFotosMemoria()
let access: string
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9e0AAAAASUVORK5CYII=", "base64")

test.beforeAll(async () => {
  db = new PGlite({ extensions: { btree_gist } })
  await initializeDevelopmentFixture(db)
  hash = await hashPassword(await demoPassword())
  const service = await SecurityService.create(new SecurityRepository(new LocalSecurityPool(db)), "testing-secret-with-at-least-thirty-two-bytes", { async sendReset() {} })
  app = await buildApp({ nodeEnv: "test", host: "127.0.0.1", port: 0, corsOrigins: ["http://localhost:5184"], bodyLimit: 1048576, exposeErrors: false }, { security: { service, secureCookie: false, sameSite: "lax", allowedOrigins: ["http://localhost:5184"], rateLimitMax: 1000 }, almacenamientoFotos: almacenamiento })
  apiBase = (await app.listen({ host: "127.0.0.1", port: 0 })).replace("127.0.0.1", "localhost")
})
test.afterAll(async () => { try { app?.server.closeAllConnections(); await app?.close() } finally { await db?.close() } })
test.beforeEach(async ({ page }) => {
  await reiniciarDatos(db)
  await seedDevelopmentFixture(db, hash)
  almacenamiento.reset()
  await page.route("https://memoria.example.test/**", route => { const clave = new URL(route.request().url()).pathname.slice(1); const objeto = almacenamiento.objetos.get(clave); return objeto ? route.fulfill({ contentType: objeto.tipo, body: objeto.bytes }) : route.fulfill({ status: 404 }) })
  access = (await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.admin_a", password: await demoPassword() } })).json().accessToken
  await page.route("http://localhost:3101/**", route => route.continue({ url: route.request().url().replace("http://localhost:3101", apiBase) }))
})
async function entrar(page: Page, user = "demo.admin_a") {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill(user)
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await page.goto("/mi-perfil?junta=1")
  await expect(page.getByLabel("Archivo de foto de perfil", { exact: true })).toBeEnabled()
}

test("Foto de perfil: vista previa, subida en memoria, menú y tabla, confirmación al quitar", async ({ page }) => {
  await entrar(page)
  await page.getByLabel("Archivo de foto de perfil", { exact: true }).setInputFiles({ name: "perfil.png", mimeType: "image/png", buffer: png })
  await expect(page.getByRole("img", { name: "Vista previa de tu foto", exact: true })).toBeVisible()
  expect(almacenamiento.objetos.size).toBe(0)
  await page.getByRole("button", { name: "Guardar foto", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByRole("img", { name: "Foto de perfil", exact: true })).toHaveAttribute("src", /^https:\/\/memoria\.example\.test\//)
  expect(almacenamiento.objetos.size).toBe(1)
  await expect(page.getByRole("button", { name: /demo\.admin_a@example\.test/ }).getByRole("img")).toHaveAttribute("src", /^https:\/\/memoria\.example\.test\//)
  await page.goto("/usuarios?junta=1")
  await expect(page.getByRole("row").filter({ hasText: "demo.admin_a" }).getByRole("img")).toHaveAttribute("src", /^https:\/\/memoria\.example\.test\//)
  await page.goto("/mi-perfil?junta=1")
  await expect(page.getByLabel("Archivo de foto de perfil", { exact: true })).toBeEnabled()
  await page.getByRole("button", { name: "Quitar foto de perfil", exact: true }).click()
  expect(almacenamiento.objetos.size).toBe(1)
  await page.getByRole("dialog").getByRole("button", { name: "Quitar foto", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByRole("img", { name: "Foto de perfil", exact: true })).toHaveCount(0)
  expect(almacenamiento.objetos.size).toBe(0)
})

test("Foto de perfil: archivo inválido no se sube y error502 conserva vista previa para reintentar", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await entrar(page)
  await page.getByLabel("Archivo de foto de perfil", { exact: true }).setInputFiles({ name: "perfil.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") })
  await expect(page.getByRole("alert")).toContainText("JPEG, PNG o WebP")
  expect(almacenamiento.objetos.size).toBe(0)
  await page.getByLabel("Archivo de foto de perfil", { exact: true }).setInputFiles({ name: "perfil.png", mimeType: "image/png", buffer: png })
  almacenamiento.falloSubir = true
  await page.getByRole("button", { name: "Guardar foto", exact: true }).click()
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("almacenamiento")
  await expect(page.getByRole("img", { name: "Vista previa de tu foto", exact: true })).toBeVisible()
  almacenamiento.falloSubir = false
  await page.getByRole("button", { name: "Guardar foto", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  expect(almacenamiento.objetos.size).toBe(1)
})

test("Foto de perfil: vuelve a pedir la URL al acercarse el vencimiento", async ({ page }) => {
  expect((await app.inject({ method: "PUT", url: "/auth/me/foto", headers: { authorization: `Bearer ${access}`, "content-type": "image/png" }, payload: png })).statusCode).toBe(200)
  let lecturas = 0
  // Expiración corta solo en la respuesta del fixture; sin pausas fijas ni modificar el TTL real.
  await page.route("**/auth/me/foto", async route => {
    if (route.request().method() !== "GET") return route.fallback()
    const response = await route.fetch({ url: `${apiBase}/auth/me/foto` })
    const data = await response.json()
    lecturas++
    data.expiraEn = new Date(Date.now() + 6000).toISOString()
    await route.fulfill({ response, json: data })
  })
  await entrar(page)
  await expect(page.getByRole("img", { name: "Foto de perfil", exact: true })).toBeVisible()
  const antes = lecturas
  await expect.poll(() => lecturas).toBeGreaterThan(antes)
})

test("Foto opcional: almacenamiento503 muestra iniciales y reintento sin bloquear el perfil", async ({ page }) => {
  await page.route("**/auth/me/foto", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { code: "ALMACENAMIENTO_NO_CONFIGURADO", message: "Almacenamiento no configurado" } }) }))
  await entrar(page)
  await expect(page.getByRole("button", { name: "Reintentar foto", exact: true })).toBeVisible()
  await expect(page.getByRole("alert")).toHaveCount(0)
  await expect(page.getByRole("img", { name: "Foto de perfil", exact: true })).toHaveCount(0)
  await expect(page.getByLabel("Primer nombre", { exact: true })).toBeEnabled()
})
