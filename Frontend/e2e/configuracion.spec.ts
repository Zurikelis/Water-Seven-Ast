import { test, expect, type Page } from "@playwright/test"
import { demoPassword, reiniciarDatos, vaciarTablas } from "./fixtures"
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
let db: InstanceType<typeof PGlite>
let app: Awaited<ReturnType<typeof buildApp>>
let apiBase: string
let access: string
let hash: string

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
test.beforeEach(async ({ page }) => {
  await reiniciarDatos(db)
  await seedDevelopmentFixture(db, hash)
  // Catálogos financieros auxiliares. Sus endpoints pertenecen a otro módulo.
  await vaciarTablas(db, "public.categorias_financieras,public.mapeo_cargo_categoria")
  await db.query("INSERT INTO cuentas_bancarias(junta_id,tipo,alias) VALUES($1,$2,$3)", [1, "caja", "Caja de prueba"])
  const categoria = (await db.query<{ id: number }>("INSERT INTO categorias_financieras(nombre,tipo) VALUES($1,$2) RETURNING categoria_id AS id", ["Mensualidades", "ingreso"])).rows[0]!
  await db.query("INSERT INTO mapeo_cargo_categoria(tipo_cargo,categoria_id) VALUES($1,$2)", ["mensualidad", categoria.id])
  await page.route("http://localhost:3101/**", route => route.continue({ url: route.request().url().replace("http://localhost:3101", apiBase) }))
  const response = await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.admin_a", password: await demoPassword() } })
  expect(response.statusCode).toBe(200)
  access = response.json().accessToken
})

async function entrar(page: Page, user = "demo.admin_a") {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill(user)
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
}


const regla = (page: Page, etiqueta: string) => page.getByLabel(etiqueta, { exact: true })

test("Fase 4: las reglas de cobro inválidas se explican junto al campo y bloquean el guardado", async ({ page }) => {
  await entrar(page)
  await page.getByRole("link", { name: "Configuración de la junta", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Configuración de la junta", exact: true, level: 1 })).toBeVisible()
  const guardar = page.getByRole("button", { name: "Guardar reglas", exact: true })
  await regla(page, "Meses de mora para suspender *").fill("0")
  await expect(page.getByRole("alert").filter({ hasText: "entre 1 y 32767" })).toBeVisible()
  await expect(guardar).toBeDisabled()
  await regla(page, "Meses de mora para suspender *").fill("3")
  await regla(page, "Día de vencimiento mensual (1-28) *").fill("29")
  await expect(page.getByRole("alert").filter({ hasText: "del 1 al 28" })).toBeVisible()
  await regla(page, "Día de vencimiento mensual (1-28) *").fill("")
  await expect(page.getByRole("alert").filter({ hasText: "Este dato es obligatorio" })).toBeVisible()
  await regla(page, "Día de vencimiento mensual (1-28) *").fill("15")
  await regla(page, "Costo de pegue (L) *").fill("150,5")
  await expect(page.getByRole("alert").filter({ hasText: "la coma solo separa miles" })).toBeVisible()
  await expect(guardar).toBeDisabled()
  // Las letras no se pueden escribir en campos numéricos.
  await regla(page, "Costo de pegue (L) *").fill("12abc")
  await expect(regla(page, "Costo de pegue (L) *")).toHaveValue("12")
  await expect(guardar).toBeEnabled()
})

test("M-04 administración: la entrada del menú abre la configuración de la junta de la sesión, se edita, persiste y el Dashboard lo refleja", async ({ page }) => {
  await entrar(page)
  await page.getByRole("link", { name: "Configuración de la junta", exact: true }).click()
  await expect(page).toHaveURL(/\/configuracion/)
  await expect(page.getByRole("heading", { name: "Configuración de la junta", exact: true, level: 1 })).toBeVisible()
  await expect(regla(page, "Nombre de la junta *")).toHaveValue("Demo Junta A")
  await expect(regla(page, "Meses de mora para suspender *")).toHaveValue("3")
  await expect(regla(page, "Moneda")).toHaveValue("HNL")

  await regla(page, "Meses de mora para suspender *").fill("4")
  await regla(page, "Día de vencimiento mensual (1-28) *").fill("10")
  // La coma ya no se toma como decimal (es la regla única de dinero): «50,00» se marca inválido y el guardado se bloquea.
  await regla(page, "Costo de reconexión (L) *").fill("50,00")
  await expect(regla(page, "Costo de reconexión (L) *")).toHaveAttribute("aria-invalid", "true")
  await expect(page.getByRole("button", { name: "Guardar reglas", exact: true })).toBeDisabled()
  await regla(page, "Costo de reconexión (L) *").fill("50.00")
  await expect(page.getByRole("button", { name: "Guardar reglas", exact: true })).toBeEnabled()
  await regla(page, "Costo de pegue (L) *").fill("120.50")
  const respuesta = page.waitForResponse(r => r.url().endsWith("/juntas/1/configuracion") && r.request().method() === "PUT")
  await page.getByRole("button", { name: "Guardar reglas", exact: true }).click()
  expect((await respuesta).status()).toBe(200)
  await expect(regla(page, "Costo de reconexión (L) *")).toHaveValue("50.00")
  expect((await db.query("SELECT meses_suspension AS m, dia_vencimiento_mes AS d, costo_reconexion::text AS r, costo_pegue::text AS p FROM juntas WHERE junta_id=1")).rows).toEqual([{ m: 4, d: 10, r: "50.00", p: "120.50" }])

  await regla(page, "Nombre de la junta *").fill("Junta Demo A Editada")
  await regla(page, "Teléfono").fill("2222-3333")
  await page.getByRole("button", { name: "Guardar datos", exact: true }).click()
  await expect.poll(async () => (await db.query<{ nombre: string; telefono: string }>("SELECT nombre, telefono FROM juntas WHERE junta_id=1")).rows[0]).toEqual({ nombre: "Junta Demo A Editada", telefono: "2222-3333" })

  await page.goto("/dashboard?junta=1")
  const franja = page.getByRole("region", { name: "Reglas de la junta" })
  await expect(franja).toContainText("Suspensión a los 4 meses")
  await expect(franja).toContainText("Vencimiento día 10")
  await expect(franja).toContainText("Reconexión L 50.00")
  await franja.getByRole("link", { name: "Configuración de la junta" }).click()
  await expect(page).toHaveURL(/\/configuracion/)
})

test("M-04 validación igual que el servidor y un error de guardado conserva lo escrito", async ({ page }) => {
  await entrar(page)
  await page.goto("/configuracion?junta=1")
  await regla(page, "Día de vencimiento mensual (1-28) *").fill("29")
  await expect(page.getByRole("button", { name: "Guardar reglas", exact: true })).toBeDisabled()
  await regla(page, "Día de vencimiento mensual (1-28) *").fill("12")
  await regla(page, "Costo de pegue (L) *").fill("12.345")
  await expect(page.getByRole("button", { name: "Guardar reglas", exact: true })).toBeDisabled()
  await regla(page, "Costo de pegue (L) *").fill("75")
  await regla(page, "Meses de mora para suspender *").fill("6")
  const patron = "**/juntas/1/configuracion"
  await page.route(patron, route => route.request().method() === "PUT" ? route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "CONFLICT", message: "Conflicto de configuración" } }) }) : route.fallback())
  await page.getByRole("button", { name: "Guardar reglas", exact: true }).click()
  await expect(page.getByRole("alert")).toContainText("Conflicto de configuración")
  await expect(regla(page, "Meses de mora para suspender *")).toHaveValue("6")
  await expect(regla(page, "Costo de pegue (L) *")).toHaveValue("75")
  expect((await db.query("SELECT meses_suspension AS m FROM juntas WHERE junta_id=1")).rows).toEqual([{ m: 3 }])
  await page.unroute(patron)
  await page.getByRole("button", { name: "Guardar reglas", exact: true }).click()
  await expect.poll(async () => (await db.query("SELECT meses_suspension AS m, dia_vencimiento_mes AS d FROM juntas WHERE junta_id=1")).rows[0]).toEqual({ m: 6, d: 12 })
})

test("M-04 permisos: con juntas.ver es solo lectura y el Dashboard muestra las reglas aunque falte cobros.ver", async ({ page }) => {
  await db.query("INSERT INTO roles_permisos(rol_id,permiso_id) SELECT 3,permiso_id FROM permisos WHERE codigo=ANY($1::text[])", [["juntas.ver", "abonados.ver"]])
  await entrar(page, "demo.tesorero")
  await page.goto("/configuracion?junta=1")
  await expect(page.getByRole("heading", { name: "Configuración de la junta", exact: true, level: 1 })).toBeVisible()
  await expect(page.getByText("Tu cuenta puede consultarlos, pero no cambiarlos.", { exact: false })).toBeVisible()
  await expect(regla(page, "Meses de mora para suspender *")).toBeDisabled()
  await expect(page.getByRole("button", { name: "Guardar reglas", exact: true })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Guardar datos", exact: true })).toHaveCount(0)
  await page.goto("/dashboard?junta=1")
  // Sin cobros.ver el dashboard ya no muestra una alerta: omite el bloque de cobros y conserva las reglas de la junta.
  await expect(page.getByRole("region", { name: "Reglas de la junta" })).toContainText("Suspensión a los 3 meses")
})

test("M-04 permisos: sin juntas.ver no hay entrada de menú, ni franja, y la ruta no hace peticiones", async ({ page }) => {
  const peticiones: string[] = []
  page.on("request", r => { if (r.resourceType() !== "document" && /\/juntas\/\d+(\/configuracion)?(\?|$)/.test(r.url())) peticiones.push(r.url()) })
  await entrar(page, "demo.tesorero")
  await expect(page.getByRole("link", { name: "Configuración de la junta", exact: true })).toHaveCount(0)
  await page.goto("/configuracion?junta=1")
  await expect(page.getByRole("alert").first()).toContainText("No tienes permisos")
  await page.goto("/dashboard?junta=1")
  await expect(page.getByRole("region", { name: "Reglas de la junta" })).toHaveCount(0)
  expect(peticiones).toEqual([])
})

test("M-04 V14: cambiar de junta descarta la configuración anterior antes de que llegue la siguiente respuesta", async ({ page }) => {
  await entrar(page, "demo.root")
  await page.goto("/configuracion?junta=1")
  await expect(regla(page, "Nombre de la junta *")).toHaveValue("Demo Junta A")
  let liberar!: () => void
  const pendiente = new Promise<void>(resolve => { liberar = resolve })
  let retenida!: () => void
  const interceptada = new Promise<void>(resolve => { retenida = resolve })
  await page.route("**/juntas/2/configuracion", async route => { retenida(); await pendiente; await route.fallback() })
  try {
    await page.getByRole("button", { name: "Cambiar de junta", exact: true }).click()
    await page.getByRole("option", { name: "Demo Junta B", exact: true }).click()
    await interceptada
    await expect(page.getByRole("status").filter({ hasText: "Cargando la configuración" })).toBeVisible()
    await expect(page.getByLabel("Nombre de la junta *", { exact: true })).toHaveCount(0)
  } finally { liberar() }
  await expect(regla(page, "Nombre de la junta *")).toHaveValue("Demo Junta B")
})
