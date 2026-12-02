import { test, expect, type Page } from "@playwright/test"
import { createRequire } from "node:module"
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
  await page.goto("/abonados/conexiones/REC-1?junta=1&tab=reclamos")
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
test("Fase 8: un rango de fechas invertido se avisa junto al filtro y se corrige al ordenarlo", async ({ page }) => {
  await entrar(page)
  await page.getByRole("button", { name: /Más filtros/ }).click()
  await page.getByLabel("Desde", { exact: true }).fill("2026-11-20")
  await page.getByLabel("Hasta", { exact: true }).fill("2026-11-10")
  await expect(page.getByRole("alert").filter({ hasText: "«desde» no puede ser posterior a «hasta»" })).toBeVisible()
  await expect(page.getByLabel("Hasta", { exact: true })).toHaveAttribute("aria-invalid", "true")
  await page.getByLabel("Hasta", { exact: true }).fill("2026-11-25")
  await expect(page.getByRole("alert").filter({ hasText: "«desde» no puede ser posterior a «hasta»" })).toHaveCount(0)
})

test("Reclamos: alta y edición abierta persistidas, respuesta y estado final", async ({ page }) => {
  await entrar(page)
  await page.getByRole("button", { name: "Nuevo reclamo", exact: true }).click()
  // Fase 7: una descripción de solo espacios se explica junto al campo y bloquea el registro.
  await page.getByRole("dialog").getByLabel("Descripción", { exact: true }).fill("   ")
  await expect(page.getByRole("dialog").getByRole("alert").filter({ hasText: "solo con espacios" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar reclamo", exact: true })).toBeDisabled()
  await page.getByRole("dialog").getByLabel("Descripción", { exact: true }).fill("Fuga persistida")
  await page.getByRole("button", { name: "Registrar reclamo", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await page.getByRole("button", { name: "Editar reclamo #1", exact: true }).click()
  await page.getByRole("dialog").getByLabel("Descripción", { exact: true }).fill("Fuga editada")
  await elegir(page, "Tipo de problema", "Calidad del agua")
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await page.getByRole("button", { name: "Ver reclamo #1", exact: true }).click()
  await elegir(page, "Estado", "En proceso")
  await page.getByRole("button", { name: "Guardar respuesta", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await page.getByRole("button", { name: "Ver reclamo #1", exact: true }).click()
  await elegir(page, "Estado", "Resuelto")
  // Resolver exige respuesta: se dice por qué no se puede guardar (vacía o solo espacios).
  await expect(page.getByRole("dialog").getByRole("alert").filter({ hasText: "es obligatoria para resolver o rechazar" })).toBeVisible()
  await page.getByLabel("Respuesta", { exact: true }).fill("   ")
  await expect(page.getByRole("dialog").getByRole("alert").filter({ hasText: "solo con espacios" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Guardar respuesta", exact: true })).toBeDisabled()
  await page.getByLabel("Respuesta", { exact: true }).fill("Agua restablecida")
  await page.getByRole("button", { name: "Guardar respuesta", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByRole("button", { name: "Editar reclamo #1", exact: true })).toHaveCount(0)
  const result = (await app.inject({ url: "/juntas/1/reclamos/1", headers: { authorization: `Bearer ${access}` } })).json()
  expect(result).toMatchObject({ descripcion: "Fuga editada", tipo: "calidad", estado: "resuelto", respuesta: "Agua restablecida" })
})

test("V15 foto: alta persistida y PUT fallido reintenta solo foto, binario autenticado y revocado", async ({ page }) => {
  await entrar(page)
  const posts: string[] = []
  page.on("request", r => { if (r.method() === "POST" && /\/reclamos$/.test(r.url())) posts.push(r.url()) })
  await page.addInitScript(() => { const revoke = URL.revokeObjectURL.bind(URL); (window as unknown as { revoked: string[] }).revoked = []; URL.revokeObjectURL = url => { (window as unknown as { revoked: string[] }).revoked.push(url); revoke(url) } })
  await page.reload()
  await page.getByRole("button", { name: "Nuevo reclamo", exact: true }).click()
  await page.getByLabel("Descripción", { exact: true }).fill("Reclamo con foto")
  await page.getByLabel("Foto (opcional)", { exact: true }).setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png })
  await page.route("**/juntas/1/reclamos/1/foto", route => route.request().method() === "PUT" ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Foto temporalmente no disponible" } }) }) : route.fallback())
  await page.getByRole("button", { name: "Registrar reclamo", exact: true }).click()
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Foto temporalmente no disponible")
  await expect(page.getByLabel("Descripción", { exact: true })).toHaveValue("Reclamo con foto")
  await page.unroute("**/juntas/1/reclamos/1/foto")
  await page.getByRole("button", { name: "Reintentar foto", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  expect(posts).toHaveLength(1)
  const getFoto = page.waitForRequest(r => /\/reclamos\/1\/foto$/.test(r.url()) && r.method() === "GET")
  await page.getByRole("button", { name: "Ver reclamo #1", exact: true }).click()
  expect((await getFoto).headers().authorization).toMatch(/^Bearer /)
  const imagen = page.getByRole("img", { name: "Foto del reclamo", exact: true })
  await expect(imagen).toHaveAttribute("src", /^blob:/)
  const url = await imagen.getAttribute("src")
  await expect.poll(() => imagen.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1)
  await page.getByRole("button", { name: "Cancelar", exact: true }).click()
  await expect.poll(() => page.evaluate(u => (window as unknown as { revoked: string[] }).revoked.includes(u!), url)).toBe(true)
})

test("V15 edición 409 conserva campos y refresca estado real sin pisar la edición", async ({ page }) => {
  await crear()
  await entrar(page)
  await page.getByRole("button", { name: "Editar reclamo #1", exact: true }).click()
  await page.getByLabel("Descripción", { exact: true }).fill("Edición local conservada")
  await app.inject({ method: "POST", url: "/juntas/1/reclamos/1/respuesta", headers: { authorization: `Bearer ${access}` }, payload: { estado: "en_proceso" } })
  const detalle = page.waitForResponse(r => r.url().endsWith("/juntas/1/reclamos/1") && r.request().method() === "GET")
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).click()
  expect((await detalle).status()).toBe(200)
  await expect(page.getByLabel("Descripción", { exact: true })).toHaveValue("Edición local conservada")
  await expect(page.getByRole("dialog")).toContainText("Estado actual: En proceso")
  await expect(page.getByRole("button", { name: "Guardar cambios", exact: true })).toBeDisabled()
})

test("V15 respuesta 409 conserva texto y actualiza estado final", async ({ page }) => {
  await crear()
  await entrar(page)
  await page.getByRole("button", { name: "Ver reclamo #1", exact: true }).click()
  await elegir(page, "Estado", "Resuelto")
  await page.getByLabel("Respuesta", { exact: true }).fill("Texto local conservado")
  await app.inject({ method: "POST", url: "/juntas/1/reclamos/1/respuesta", headers: { authorization: `Bearer ${access}` }, payload: { estado: "rechazado", respuesta: "Resuelto por otro actor" } })
  await page.getByRole("button", { name: "Guardar respuesta", exact: true }).click()
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible()
  await expect(page.getByLabel("Respuesta", { exact: true })).toHaveValue("Texto local conservado")
  await expect(page.getByRole("dialog")).toContainText("Rechazado")
  await expect(page.getByRole("button", { name: "Guardar respuesta", exact: true })).toBeDisabled()
})

test("V15 PATCH persistido y foto 409 refresca detalle y permite PUT en proceso", async ({ page }) => {
  await crear()
  await entrar(page)
  await page.getByRole("button", { name: "Editar reclamo #1", exact: true }).click()
  await page.getByLabel("Descripción", { exact: true }).fill("Editado antes de foto")
  await page.getByLabel("Foto (opcional)", { exact: true }).setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png })
  let fallo = true
  await page.route("**/juntas/1/reclamos/1/foto", async route => {
    if (route.request().method() !== "PUT" || !fallo) return route.fallback()
    fallo = false
    await app.inject({ method: "POST", url: "/juntas/1/reclamos/1/respuesta", headers: { authorization: `Bearer ${access}` }, payload: { estado: "en_proceso" } })
    await route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "CONFLICT", message: "Cambio concurrente" } }) })
  })
  const detalle = page.waitForResponse(r => r.url().endsWith("/juntas/1/reclamos/1") && r.request().method() === "GET")
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).click()
  await detalle
  await expect(page.getByRole("dialog").getByRole("alert").first()).toContainText("Cambio concurrente")
  await expect(page.getByRole("button", { name: "Reintentar foto", exact: true })).toBeEnabled()
  await page.getByRole("button", { name: "Reintentar foto", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
})

test("Reclamos: rango rechazado sigue editable, filtros literales y recuperación de error", async ({ page }) => {
  await crear("Fuga 100% en A_B")
  await entrar(page)
  await page.getByRole("button", { name: /Más filtros/ }).click()
  await page.getByLabel("Desde", { exact: true }).fill("2026-11-14")
  await page.getByLabel("Hasta", { exact: true }).fill("2026-11-13")
  await expect(page.getByRole("alert")).toBeVisible()
  await page.getByLabel("Hasta", { exact: true }).fill("2099-11-15")
  await expect(page.getByRole("button", { name: "Ver reclamo #1", exact: true })).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByLabel("Buscar reclamos", { exact: true }).fill("100% en A_B")
  await expect(page.getByRole("button", { name: /^Ver reclamo #/ })).toHaveCount(1)
  await page.getByLabel("Buscar reclamos", { exact: true }).fill("no existe")
  await expect(page.getByText("Ningún reclamo coincide", { exact: true })).toBeVisible()
})

for (const permiso of ["ninguno", "ver", "crear", "responder"] as const) {
  test(`V4 Reclamos: permisos independientes ${permiso}`, async ({ page }) => {
    await crear()
    const codigos = ["abonados.ver", "conexiones.ver", ...(permiso === "ninguno" ? [] : [`reclamos.${permiso}`]), ...(permiso === "crear" || permiso === "responder" ? ["reclamos.ver"] : [])]
    await db.query("INSERT INTO roles_permisos(rol_id,permiso_id) SELECT 3,permiso_id FROM permisos WHERE codigo=ANY($1::text[])", [codigos])
    const requests: string[] = []
    page.on("request", r => { if (/\/juntas\/\d+\/reclamos(?:[/?]|$)/.test(r.url())) requests.push(r.url()) })
    await entrar(page, "demo.tesorero")
    if (permiso === "ninguno") {
      await expect(page.getByRole("alert")).toContainText("No tienes permisos para ver los reclamos")
      expect(requests).toEqual([])
    } else {
      await expect(page.getByRole("button", { name: "Ver reclamo #1", exact: true })).toBeVisible()
      await expect(page.getByRole("button", { name: "Nuevo reclamo", exact: true })).toHaveCount(permiso === "crear" ? 1 : 0)
      await expect(page.getByRole("button", { name: "Editar reclamo #1", exact: true })).toHaveCount(permiso === "crear" ? 1 : 0)
      await page.getByRole("button", { name: "Ver reclamo #1", exact: true }).click()
      await expect(page.getByRole("dialog").getByLabel("Estado", { exact: true })).toHaveCount(permiso === "responder" ? 1 : 0)
      await expect(page.getByRole("dialog").getByLabel("Cambiar foto", { exact: true })).toHaveCount(permiso === "crear" ? 1 : 0)
      if (permiso === "responder") {
        await elegir(page, "Estado", "Rechazado")
        await expect(page.getByRole("button", { name: "Guardar respuesta", exact: true })).toBeDisabled()
        await page.getByLabel("Respuesta", { exact: true }).fill("Respuesta con permiso independiente")
        await page.getByRole("button", { name: "Guardar respuesta", exact: true }).click()
        await expect(page.getByRole("dialog")).toBeHidden()
      }
    }
  })
}

// Retirado: «V14 cambio de junta» en este módulo. Una cuenta pertenece a una sola junta y el superadmin (el único que cambiaba de junta) ya no entra a los módulos;
// V14 sigue cubierto en las pantallas administrativas (security, bitácora, catálogos).

for (const mode of ["light", "dark"] as const) {
  test(`Reclamos: campos nuevos 375px ${mode}, teclado y movimiento reducido`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 375, height: 900 })
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.addInitScript(m => localStorage.setItem("preferencias-diseno", JSON.stringify({ mode: m, preset: "blue" })), mode)
    await entrar(page)
    const nuevo = page.getByRole("button", { name: "Nuevo reclamo", exact: true })
    await nuevo.focus(); await page.keyboard.press("Enter")
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    await dialog.getByRole("radio", { name: "Reclamo", exact: true }).focus()
    await page.keyboard.down("ArrowRight")
    await expect(dialog.getByRole("radio", { name: "Solicitud", exact: true })).toBeChecked()
    await page.keyboard.up("ArrowRight")
    await dialog.getByLabel("Tipo de problema", { exact: true }).focus()
    await page.keyboard.press("Enter")
    await expect(page.getByRole("listbox")).toBeVisible()
    await page.keyboard.press("End")
    await expect(page.getByRole("option", { name: "Otro", exact: true })).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(dialog.getByLabel("Tipo de problema", { exact: true })).toContainText("Otro")
    await dialog.getByLabel("Descripción", { exact: true }).fill("Consulta accesible desde teclado")
    // Vaul añade ::after fuera de pantalla; medir el formulario visible, no ese respaldo de animación.
    await expect.poll(() => dialog.locator("form").evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true)
    await expect.poll(() => dialog.getByLabel("Descripción", { exact: true }).evaluate(e => e.getBoundingClientRect().right <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: testInfo.outputPath(`reclamo-375-${mode}.png`), fullPage: true, animations: "disabled" })
    await dialog.getByRole("button", { name: "Registrar reclamo", exact: true }).focus()
    await page.keyboard.press("Enter")
    await expect(dialog).toBeHidden()
    await expect(page.getByText("Consulta accesible desde teclado", { exact: true })).toBeVisible()
  })
}

test("V15 foto inválida se descarta y permite alta sin perder descripción", async ({ page }) => {
  await entrar(page)
  await page.getByRole("button", { name: "Nuevo reclamo", exact: true }).click()
  await page.getByLabel("Descripción", { exact: true }).fill("Alta sin foto inválida")
  await page.getByLabel("Foto (opcional)", { exact: true }).setInputFiles({ name: "foto.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") })
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("JPEG, PNG o WebP")
  await page.getByRole("button", { name: "Descartar foto", exact: true }).click()
  await expect(page.getByLabel("Descripción", { exact: true })).toHaveValue("Alta sin foto inválida")
  await page.getByRole("button", { name: "Registrar reclamo", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  expect((await app.inject({ url: "/juntas/1/reclamos/1", headers: { authorization: `Bearer ${access}` } })).json()).toMatchObject({ descripcion: "Alta sin foto inválida", tieneFoto: false })
})

test("Reclamos: crear sin ver sigue independiente y foto con firma falsa conserva alta", async ({ page }) => {
  await db.query("INSERT INTO roles_permisos SELECT 3,permiso_id FROM permisos WHERE codigo=ANY($1::text[])", [["abonados.ver", "conexiones.ver", "reclamos.crear"]])
  await entrar(page, "demo.tesorero")
  await expect(page.getByRole("alert")).toContainText("No tienes permisos para ver los reclamos")
  await page.getByRole("button", { name: "Nuevo reclamo", exact: true }).click()
  await page.getByLabel("Descripción", { exact: true }).fill("Creación independiente")
  await page.getByLabel("Foto (opcional)", { exact: true }).setInputFiles({ name: "falsa.png", mimeType: "image/png", buffer: Buffer.from("imagen falsa") })
  await page.getByRole("button", { name: "Registrar reclamo", exact: true }).click()
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible()
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("Reclamo #1 guardado")
  await page.getByLabel("Foto (opcional)", { exact: true }).setInputFiles({ name: "real.png", mimeType: "image/png", buffer: png })
  await page.getByRole("button", { name: "Reintentar foto", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  expect((await app.inject({ url: "/juntas/1/reclamos", headers: { authorization: `Bearer ${access}` } })).json()).toMatchObject({ total: 1, items: [{ tieneFoto: true }] })
})

test("Reclamos: paginación del servidor y resumen global independiente del filtro", async ({ page }) => {
  for (let i = 0; i < 9; i++) await crear(`Fuga paginada ${i}`)
  await app.inject({ method: "POST", url: "/juntas/1/reclamos", headers: { authorization: `Bearer ${access}` }, payload: { categoria: "consulta", tipo: "otro", descripcion: "Sin conexión" } })
  await entrar(page)
  await expect(page.getByRole("status").filter({ hasText: "Mostrando 1–8 de 9 reclamos" })).toBeVisible()
  await expect(page.getByRole("button", { name: /^Ver reclamo #/ })).toHaveCount(8)
  const response = page.waitForResponse(r => /\/reclamos\?/.test(r.url()) && new URL(r.url()).searchParams.get("offset") === "8")
  await page.getByRole("button", { name: "Siguiente", exact: true }).click()
  expect((await response).status()).toBe(200)
  await expect(page.getByRole("button", { name: /^Ver reclamo #/ })).toHaveCount(1)
  await expect(page.getByText("Fuga paginada 0", { exact: true })).toBeVisible()
})

test("Foto GET: refresh autenticado tras 401 y 404 recuperable sin URL directa", async ({ page }) => {
  await crear()
  await app.inject({ method: "PUT", url: "/juntas/1/reclamos/1/foto", headers: { authorization: `Bearer ${access}`, "content-type": "image/png" }, payload: png })
  await entrar(page)
  let veces = 0
  await page.route("**/juntas/1/reclamos/1/foto", async route => {
    if (route.request().method() !== "GET") return route.fallback()
    veces++
    if (veces === 1) return route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "UNAUTHORIZED", message: "Acceso vencido" } }) })
    if (veces === 2) return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "NOT_FOUND", message: "Sin foto" } }) })
    return route.fallback()
  })
  const refresh = page.waitForResponse(r => r.url().endsWith("/auth/refresh"))
  await page.getByRole("button", { name: "Ver reclamo #1", exact: true }).click()
  expect((await refresh).status()).toBe(200)
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("La foto ya no está disponible")
  await page.getByRole("button", { name: "Reintentar foto", exact: true }).click()
  await expect(page.getByRole("img", { name: "Foto del reclamo", exact: true })).toHaveAttribute("src", /^blob:/)
})
