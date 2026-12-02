import { test, expect, type Page } from "@playwright/test"
import { aviso, demoPassword, irAAdministracion, reiniciarDatos, vaciarTablas } from "./fixtures"
import { createRequire } from "node:module"
import { buildApp } from "../../Backend/src/app"
import { hashPassword } from "../../Backend/src/security/crypto"
import { SecurityRepository } from "../../Backend/src/security/repository"
import { SecurityService } from "../../Backend/src/security/service"
import { LocalSecurityPool } from "../../Backend/scripts/local-security-db"
import { initializeDevelopmentFixture, seedDevelopmentFixture } from "../../Backend/scripts/development-fixture"
import { seedConexion } from "../../Backend/test/cobros-fixture"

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
  // Fecha de apertura antigua: el cierre de un mes ya terminado solo lista cuentas que existían entonces (DEF-012).
  await db.query("INSERT INTO cuentas_bancarias(junta_id,tipo,alias,fecha_apertura,saldo_inicial) VALUES($1,$2,$3,'2000-01-01',1000)", [1, "caja", "Caja de prueba"])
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

const hoy = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Tegucigalpa" }).format(new Date())

test("V29 Finanzas y Suspensiones no sustituyen rutas ausentes por demostración", async ({ page }) => {
  await entrar(page)
  for (const [path, endpoint] of [["finanzas/cuentas", "cuentas-bancarias"], ["suspensiones", "suspensiones"]]) {
    const patron = `**/juntas/1/${endpoint}*`
    await page.route(patron, route => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "NOT_FOUND", message: `Ruta no encontrada: GET /juntas/1/${endpoint}` } }) }))
    await page.goto(`/${path}?junta=1`)
    await expect(page.getByRole("button", { name: "Volver a intentar", exact: true })).toBeVisible()
    await expect(page.getByText("Datos de demostración", { exact: true })).toHaveCount(0)
    await page.unroute(patron)
    await page.getByRole("button", { name: "Volver a intentar", exact: true }).click()
    await expect(page.getByRole("button", { name: "Volver a intentar", exact: true })).toHaveCount(0)
  }
})

async function crear(path: string, data: object, status = 201) {
  const response = await app.inject({ method: "POST", url: `/juntas/1${path}`, headers: { authorization: `Bearer ${access}` }, payload: data })
  expect(response.statusCode, response.body).toBe(status)
  return response.json()
}

async function elegir(page: Page, etiqueta: string, valor: string) {
  await page.getByRole("dialog").getByLabel(etiqueta, { exact: true }).click()
  // Las cuentas se listan con su tipo y los últimos 4 dígitos («Caja de prueba · Caja»): se acepta ese sufijo.
  await page.getByRole("option", { name: new RegExp(`^${valor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( · .*)?$`) }).click()
}

/** El libro de movimientos es el detalle de una cuenta: la prueba entra por la ruta de la cuenta sembrada. */
async function rutaDeCuenta(alias: string) {
  const cuentas = (await app.inject({ url: "/juntas/1/cuentas-bancarias", headers: { authorization: `Bearer ${access}` } })).json()
  return `/finanzas/cuentas/${cuentas.find((c: { alias: string }) => c.alias === alias).cuentaId}?junta=1`
}

async function errorConserva(page: Page, endpoint: string, guardar: string, campo: string, valor: string) {
  const patron = `**/juntas/1/${endpoint}`
  await page.route(patron, route => route.request().method() === "POST" ? route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "CONFLICT", message: "Conflicto de prueba; conserva tus datos" } }) }) : route.fallback())
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: guardar, exact: true }).click()
  await expect(dialog.getByRole("alert")).toContainText("Conflicto de prueba")
  await expect(dialog.getByLabel(campo, { exact: true })).toHaveValue(valor)
  await page.unroute(patron)
  const respuesta = page.waitForResponse(r => r.url().endsWith(`/juntas/1/${endpoint}`) && r.request().method() === "POST")
  await dialog.getByRole("button", { name: guardar, exact: true }).click()
  expect((await respuesta).status()).toBe(201)
  await expect(dialog).toBeHidden()
}

test("Finanzas cuentas: alta real, conflicto conserva datos y edición persistida", async ({ page }) => {
  await entrar(page)
  await page.goto("/finanzas/cuentas?junta=1")
  await page.getByRole("button", { name: "Nueva cuenta", exact: true }).first().click()
  await elegir(page, "Tipo de cuenta", "Caja")
  await page.getByLabel("Nombre corto (opcional)").fill("Caja persistida")
  await page.getByLabel("Saldo inicial").fill("234.50")
  await errorConserva(page, "cuentas-bancarias", "Crear cuenta", "Nombre corto (opcional)", "Caja persistida")
  await expect(page.getByText("Caja persistida", { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText("Caja persistida", { exact: true })).toBeVisible()
  const cuentas = (await app.inject({ url: "/juntas/1/cuentas-bancarias", headers: { authorization: `Bearer ${access}` } })).json()
  expect(cuentas.find((c: { alias: string }) => c.alias === "Caja persistida")).toMatchObject({ saldoInicial: "234.50", saldoCalculado: "234.50" })
  await page.getByRole("button", { name: "Acciones de la cuenta Caja persistida", exact: true }).click()
  await page.getByRole("menuitem", { name: "Editar cuenta", exact: true }).click()
  await page.getByRole("dialog").getByLabel("Nombre corto (opcional)").fill("Caja editada")
  await page.getByRole("dialog").getByRole("button", { name: "Guardar cambios", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByText("Caja editada", { exact: true })).toBeVisible()
})

test("Finanzas detalle de cuenta: gasto con cuenta fija, error recuperable y filtros de servidor", async ({ page }) => {
  const categoria = await app.inject({ method: "POST", url: "/juntas/1/categorias-financieras", headers: { authorization: `Bearer ${(await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.root", password: await demoPassword() } })).json().accessToken}` }, payload: { nombre: "Reparaciones E2E", tipo: "egreso" } })
  expect(categoria.statusCode).toBe(201)
  // Una caja no puede quedar en negativo: se le da efectivo para que el gasto de la prueba alcance.
  await db.query("UPDATE cuentas_bancarias SET saldo_inicial=1000 WHERE alias='Caja de prueba'")
  await entrar(page)
  await page.goto(await rutaDeCuenta("Caja de prueba"))
  await expect(page.getByRole("heading", { level: 1, name: "Caja de prueba", exact: true })).toBeVisible()
  await expect(page.getByRole("combobox", { name: "Cuenta", exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "Registrar gasto", exact: true }).first().click()
  await elegir(page, "Categoría", "Reparaciones E2E")
  await expect(page.getByRole("dialog").getByRole("combobox", { name: "Cuenta de donde sale", exact: true })).toBeDisabled()
  await expect(page.getByRole("dialog").getByRole("combobox", { name: "Cuenta de donde sale", exact: true })).toContainText("Caja de prueba")
  await page.getByLabel("Monto", { exact: true }).fill("12.50")
  // Fase 6: una descripción de solo espacios se explica junto al campo y bloquea el registro.
  await page.getByLabel("Descripción", { exact: true }).fill("   ")
  await expect(page.getByRole("dialog").getByRole("alert").filter({ hasText: "solo con espacios" })).toBeVisible()
  await expect(page.getByRole("dialog").getByRole("button", { name: "Registrar gasto", exact: true })).toBeDisabled()
  await page.getByLabel("Descripción", { exact: true }).fill("Gasto persistido E2E")
  await errorConserva(page, "movimientos", "Registrar gasto", "Descripción", "Gasto persistido E2E")
  await expect(page.getByRole("row").filter({ hasText: "Gasto persistido E2E" })).toContainText("12.50")
  const filtrada = page.waitForResponse(r => r.url().includes("/movimientos?") && new URL(r.url()).searchParams.get("q") === "inexistente")
  await page.getByLabel("Buscar movimiento", { exact: true }).fill("inexistente")
  expect((await filtrada).status()).toBe(200)
  await expect(page.getByRole("row").filter({ hasText: "Gasto persistido E2E" })).toHaveCount(0)
  await page.getByLabel("Buscar movimiento", { exact: true }).fill("persistido")
  await expect(page.getByRole("row").filter({ hasText: "Gasto persistido E2E" })).toBeVisible()
})

test("Finanzas saldos: corte real, conflicto conserva importe y filtro de fecha", async ({ page }) => {
  await entrar(page)
  await page.goto("/finanzas/saldos?junta=1")
  await expect(page.getByRole("row").filter({ hasText: "Caja de prueba" })).toBeVisible()
  await page.getByRole("button", { name: "Registrar saldo", exact: true }).first().click()
  await elegir(page, "Cuenta", "Caja de prueba")
  await page.getByLabel("Saldo real", { exact: true }).fill("55.25")
  // El cierre es permanente: pasa por un modal de peligro que pide escribir la palabra indicada.
  const patron = "**/juntas/1/saldos-bancarios"
  await page.route(patron, route => route.request().method() === "POST" ? route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "CONFLICT", message: "Conflicto de prueba; conserva tus datos." } }) }) : route.continue())
  await page.getByRole("dialog").getByRole("button", { name: "Registrar saldo", exact: true }).click()
  const modal = page.getByRole("alertdialog")
  await expect(modal).toContainText("no se puede deshacer")
  await expect(modal).toContainText("Backend y al DBA")
  const cerrar = modal.getByRole("button", { name: "Cerrar cuenta", exact: true })
  await expect(cerrar).toBeDisabled()
  await modal.getByLabel(/Para confirmar, escribe/).fill("cerrar")
  await cerrar.click()
  // El error del servidor queda dentro del modal, junto a la palabra, y el formulario conserva el importe.
  await expect(modal.locator("#confirmar-palabra-error")).toContainText("Conflicto de prueba")
  await page.unroute(patron)
  const respuesta = page.waitForResponse(r => r.url().endsWith("/juntas/1/saldos-bancarios") && r.request().method() === "POST")
  await cerrar.click()
  expect((await respuesta).status()).toBe(201)
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByRole("row").filter({ hasText: "Caja de prueba" })).toContainText("55.25")
  await page.getByLabel("Fecha de corte", { exact: true }).click()
  await page.getByRole("option").nth(1).click()
  await expect(page.getByRole("row").filter({ hasText: "Caja de prueba" })).not.toContainText("55.25")
  await page.reload()
  await expect(page.getByRole("row").filter({ hasText: "Caja de prueba" })).toContainText("55.25")
})

// Categorías y destino contable son globales: el superadmin los edita desde la administración general (no entra a Finanzas de una junta).
test("Finanzas destino de los cargos: el superadmin lo cambia en el modal y queda guardado", async ({ page }) => {
  const root = (await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.root", password: await demoPassword() } })).json().accessToken
  const categoria = await app.inject({ method: "POST", url: "/juntas/1/categorias-financieras", headers: { authorization: `Bearer ${root}` }, payload: { nombre: "Ingreso destino E2E", tipo: "ingreso" } })
  expect(categoria.statusCode).toBe(201)
  await entrar(page, "demo.root")
  await irAAdministracion(page, "Categorías financieras")
  await expect(page).toHaveURL(/\/admin\/categorias-financieras/)
  await expect(page.getByRole("heading", { name: "Destino contable de los cargos" })).toHaveCount(0)
  await page.getByRole("button", { name: "Destino de los cargos", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("button", { name: "Guardar destino contable", exact: true })).toBeDisabled()
  await elegir(page, "Mensualidad", "Ingreso destino E2E")
  const guardado = page.waitForResponse(r => r.url().endsWith("/juntas/1/mapeo-cargo-categoria/mensualidad") && r.request().method() === "PUT")
  await dialog.getByRole("button", { name: "Guardar destino contable", exact: true }).click()
  expect((await guardado).status()).toBe(200)
  await expect(dialog.getByRole("button", { name: "Guardar destino contable", exact: true })).toBeDisabled()
  const mapeo = (await app.inject({ url: "/juntas/1/mapeo-cargo-categoria", headers: { authorization: `Bearer ${root}` } })).json()
  expect(mapeo.find((m: { tipoCargo: string }) => m.tipoCargo === "mensualidad")).toMatchObject({ categoria: "Ingreso destino E2E" })
})

test("Finanzas categorías: superadmin crea, conserva conflicto y filtra el catálogo real", async ({ page }) => {
  await entrar(page, "demo.root")
  await irAAdministracion(page, "Categorías financieras")
  await page.getByRole("button", { name: "Nueva categoría", exact: true }).first().click()
  await page.getByLabel("Nombre", { exact: true }).fill("Categoría persistida")
  await errorConserva(page, "categorias-financieras", "Crear categoría", "Nombre", "Categoría persistida")
  await page.getByLabel("Buscar categoría", { exact: true }).fill("persistida")
  await expect(page.getByRole("row").filter({ hasText: "Categoría persistida" })).toBeVisible()
  await page.getByLabel("Buscar categoría", { exact: true }).fill("inexistente")
  await expect(page.getByRole("row").filter({ hasText: "Categoría persistida" })).toHaveCount(0)
})

test("Mora en Abonados: consulta válida, filtros y suspensión real con formulario recuperable", async ({ page }) => {
  await seedConexion(db, { juntaId: 1, codigo: "MORA-1", mesesVencidos: 3 })
  await seedConexion(db, { juntaId: 1, codigo: "MORA-2", mesesVencidos: 1 })
  await entrar(page)
  await page.goto("/abonados?mora=mora&junta=1")
  await expect(page.getByRole("row").filter({ hasText: "MORA-1" })).toBeVisible()
  const filtrada = page.waitForResponse(r => r.url().includes("/morosos?") && new URL(r.url()).searchParams.get("candidataSuspension") === "true")
  await page.getByRole("tab", { name: "A suspender", exact: true }).click()
  expect((await filtrada).status()).toBe(200)
  await expect(page.getByRole("row").filter({ hasText: "MORA-2" })).toHaveCount(0)
  await page.getByRole("row").filter({ hasText: "MORA-1" }).getByRole("button", { name: "Acciones de la conexión MORA-1", exact: true }).click(); await page.getByRole("menuitem", { name: "Suspender conexión", exact: true }).click()
  await page.getByLabel("Motivo (opcional)").fill("Suspensión E2E")
  const patron = "**/juntas/1/conexiones/*/suspension"
  await page.route(patron, route => route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "CONFLICT", message: "Conflicto de suspensión" } }) }))
  await page.getByRole("dialog").getByRole("button", { name: "Suspender el servicio", exact: true }).click()
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Conflicto de suspensión")
  await expect(page.getByLabel("Motivo (opcional)")).toHaveValue("Suspensión E2E")
  await page.unroute(patron)
  await page.getByRole("dialog").getByRole("button", { name: "Suspender el servicio", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await page.goto("/suspensiones?junta=1")
  await expect(page.getByRole("row").filter({ hasText: "MORA-1" })).toContainText("Suspensión E2E")
  await page.getByRole("button", { name: "Acciones de la suspensión de MORA-1", exact: true }).click(); await expect(page.getByRole("menuitem", { name: "Reconectar conexión", exact: true })).toBeVisible(); await page.keyboard.press("Escape")
  // M-12: si todavía no se puede reconectar, el panel sigue abierto con el motivo; al reconectar se cierra y se confirma.
  await page.getByRole("button", { name: "Acciones de la suspensión de MORA-1", exact: true }).click(); await page.getByRole("menuitem", { name: "Reconectar conexión", exact: true }).click()
  const dialogo = page.getByRole("dialog")
  const reconexion = "**/juntas/1/conexiones/*/reconexion"
  await page.route(reconexion, route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reconectada: false, mensualidadesAdeudadas: 2, deudaMensualidades: "300.00", cargoReconexionId: null, saldoReconexion: "0.00" }) }))
  await dialogo.getByRole("button", { name: "Reconectar", exact: true }).click()
  await expect(dialogo.getByRole("alert")).toContainText("Todavía no se puede reconectar")
  await expect(aviso(page, "reconectada")).toHaveCount(0)
  await page.unroute(reconexion)
  await page.route(reconexion, route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ reconectada: true, mensualidadesAdeudadas: 0, deudaMensualidades: "0.00", cargoReconexionId: null, saldoReconexion: "0.00" }) }))
  await dialogo.getByRole("button", { name: "Reconectar", exact: true }).click()
  await expect(dialogo).toBeHidden()
  await expect(aviso(page, "Conexión MORA-1 reconectada")).toBeVisible()
})

test("M-11 error de red en los movimientos de una cuenta: mensaje comprensible sin «API» y «Reintentar»", async ({ page }) => {
  await entrar(page)
  const ruta = await rutaDeCuenta("Caja de prueba")
  await page.route("**/juntas/1/movimientos*", route => route.abort())
  await page.goto(ruta)
  const alerta = page.getByRole("alert").first()
  await expect(alerta).toHaveText("No se pudo conectar. Revisa tu conexión a internet e inténtalo de nuevo.")
  await expect(page.locator("main")).not.toContainText(/\bAPI\b/)
  await page.unroute("**/juntas/1/movimientos*")
  await page.getByRole("button", { name: "Reintentar", exact: true }).click()
  await expect(page.getByRole("alert")).toHaveCount(0)
  await expect(page.getByRole("heading", { level: 1, name: "Caja de prueba", exact: true })).toBeVisible()
})

test("V4 permisos negativos de Finanzas y Suspensiones no solicitan datos", async ({ page }) => {
  await entrar(page, "demo.tesorero")
  const peticiones: string[] = []
  page.on("request", r => { if (/\/juntas\/1\/(cuentas-bancarias|movimientos|saldos-bancarios|categorias-financieras|informes|morosos|suspensiones)/.test(r.url())) peticiones.push(r.url()) })
  for (const path of ["finanzas/cuentas", "finanzas/cuentas/1", "finanzas/saldos", "finanzas/categorias", "finanzas/informes", "suspensiones"]) {
    await page.goto(`/${path}?junta=1`)
    await expect(page.getByRole("alert").first()).toContainText("No tienes permisos")
    await expect(page.getByText("Datos de demostración", { exact: true })).toHaveCount(0)
  }
  expect(peticiones).toEqual([])
})

test("Finanzas informes: cifras reales por ejercicio y recuperación de error", async ({ page }) => {
  const root = (await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.root", password: await demoPassword() } })).json().accessToken
  const categoria = (await app.inject({ method: "POST", url: "/juntas/1/categorias-financieras", headers: { authorization: `Bearer ${root}` }, payload: { nombre: "Gasto de informe", tipo: "egreso" } })).json()
  const cuenta = (await app.inject({ url: "/juntas/1/cuentas-bancarias", headers: { authorization: `Bearer ${access}` } })).json()[0]
  await crear("/movimientos", { cuentaId: cuenta.cuentaId, categoriaId: categoria.categoriaId, fecha: hoy(), monto: "45.67", descripcion: "Gasto del ejercicio actual" })
  await entrar(page)
  const patron = "**/juntas/1/informes/resumen-mensual?*"
  await page.route(patron, route => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Informe temporalmente no disponible" } }) }))
  await page.goto("/finanzas/informes?junta=1")
  await expect(page.getByRole("alert")).toContainText("Informe temporalmente no disponible")
  await expect(page.locator('[data-slot="card"]').filter({ has: page.getByText(`Egresos ${hoy().slice(0, 4)}`, { exact: true }) }).locator('[data-slot="card-title"]')).toHaveText("—")
  await page.unroute(patron)
  await page.getByRole("button", { name: "Reintentar", exact: true }).click()
  await expect(page.getByRole("table").getByRole("row").filter({ hasText: "45.67" }).first()).toBeVisible()
  await page.getByLabel("Ejercicio", { exact: true }).click()
  await page.getByRole("option", { name: String(Number(hoy().slice(0, 4)) - 1), exact: true }).click()
  await expect(page.getByText("Sin movimientos en el ejercicio.", { exact: true })).toBeVisible()
  await page.getByRole("tab", { name: "Resumen trimestral", exact: true }).click()
  await expect(page.getByText("Sin movimientos en el ejercicio.", { exact: true })).toBeVisible()
  await page.getByLabel("Ejercicio", { exact: true }).click()
  await page.getByRole("option", { name: hoy().slice(0, 4), exact: true }).click()
  const trimestreActual = Math.ceil(Number(hoy().slice(5, 7)) / 3)
  await expect(page.getByRole("row").filter({ hasText: `T${trimestreActual} ${hoy().slice(0, 4)}` })).toContainText("45.67")
})

// Los recorridos «V14 cambio de junta» de Cuentas, Saldos, Abonados con mora y detalle de cuenta se retiraron: una cuenta pertenece a una sola junta y
// el superadmin (único que cambiaba de junta) ya no entra a los módulos. V14 sigue cubierto en las pantallas administrativas (security, bitácora, catálogos).

test("Mora en Abonados: la búsqueda alcanza registros posteriores a cien sin barrer páginas", async ({ page }) => {
  for (let i = 0; i < 101; i++) await seedConexion(db, { juntaId: 1, codigo: `M-${String(i).padStart(3, "0")}`, mesesVencidos: 1 })
  await entrar(page)
  const consultas: URL[] = []
  page.on("request", r => { if (r.url().includes("/juntas/1/morosos?")) consultas.push(new URL(r.url())) })
  await page.goto("/abonados?mora=mora&junta=1")
  await expect(page.getByRole("status").filter({ hasText: "Mostrando 1–8 de 101 conexiones en mora" })).toBeVisible()
  const peticion = page.waitForResponse(r => r.url().includes("/morosos?") && new URL(r.url()).searchParams.get("q") === "M-100")
  await page.getByLabel("Buscar abonado", { exact: true }).fill("M-100")
  expect((await peticion).status()).toBe(200)
  await expect(page.getByRole("row").filter({ hasText: "M-100" })).toBeVisible()
  // La franja de resumen usa su propia consulta (limit=1); las de la lista siempre piden la primera página de 8.
  expect(consultas.filter(q => q.searchParams.get("limit") !== "1").every(q => q.searchParams.get("offset") === "0" && q.searchParams.get("limit") === "8")).toBe(true)
})

test("Finanzas responsivo: sin scroll horizontal a 360 y 768 px, y el texto largo se lee completo en un popover", async ({ page }) => {
  const cuenta = await crear("/cuentas-bancarias", { tipo: "ahorro", banco: "Banco Atlántida de Honduras Sociedad Anónima", alias: "Cuenta de ahorro para el mantenimiento de la red principal", numeroCuenta: "123456789012", saldoInicial: "100.00" })
  const root = (await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.root", password: await demoPassword() } })).json().accessToken
  const categoria = (await app.inject({ method: "POST", url: "/juntas/1/categorias-financieras", headers: { authorization: `Bearer ${root}` }, payload: { nombre: "Categoría con un nombre bastante largo de reparaciones", tipo: "egreso" } })).json()
  const descripcion = "Compra de tubería, accesorios y pegamento para la reparación de la línea principal del sector norte"
  await crear("/movimientos", { cuentaId: cuenta.cuentaId, categoriaId: categoria.categoriaId, monto: "10.00", descripcion })
  await entrar(page)
  const desborde = () => page.evaluate(() => {
    const doc = document.documentElement
    const anchos = [...document.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && ["auto", "scroll"].includes(getComputedStyle(e).overflowX)).length
    return { pagina: doc.scrollWidth > doc.clientWidth + 1, contenedores: anchos }
  })
  for (const ancho of [360, 768]) {
    await page.setViewportSize({ width: ancho, height: 800 })
    for (const ruta of ["/finanzas/cuentas", `/finanzas/cuentas/${cuenta.cuentaId}`, "/finanzas/categorias", "/finanzas/saldos", "/finanzas/informes"]) {
      await page.goto(`${ruta}?junta=1`)
      await page.waitForLoadState("networkidle")
      expect(await desborde(), `${ruta} a ${ancho} px`).toEqual({ pagina: false, contenedores: 0 })
    }
  }
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`/finanzas/cuentas/${cuenta.cuentaId}?junta=1`)
  await page.getByRole("button", { name: `Ver completo: ${descripcion}`, exact: true }).click()
  await expect(page.getByRole("dialog")).toContainText(descripcion)
  await expect(page.getByRole("dialog", { name: "Movimiento" })).toHaveCount(0)
})

for (const [modulo, endpoint, campo, valor] of [
  ["movimientos", "categorias-financieras", "Descripción", "Gasto conservado al recuperar categorías"],
  ["movimientos", "cuentas-bancarias", "Descripción", "Gasto conservado al recuperar cuentas"],
  ["saldos", "cuentas-bancarias", "Saldo real", "55.25"],
]) {
  test(`V15 ${modulo}: error de opciones ${endpoint} informa y reintenta conservando edición`, async ({ page }) => {
    const root = (await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.root", password: await demoPassword() } })).json().accessToken
    const categoria = await app.inject({ method: "POST", url: "/juntas/1/categorias-financieras", headers: { authorization: `Bearer ${root}` }, payload: { nombre: "Categoría de reintento", tipo: "egreso" } })
    expect(categoria.statusCode).toBe(201)
    await entrar(page)
    await page.goto(modulo === "movimientos" ? await rutaDeCuenta("Caja de prueba") : `/finanzas/${modulo}?junta=1`)
    await expect(page.getByRole("table")).toBeVisible()
    const patron = `**/juntas/1/${endpoint}?*`
    await page.route(patron, route => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Opciones no disponibles temporalmente" } }) }))
    await page.getByRole("button", { name: modulo === "movimientos" ? "Registrar gasto" : "Registrar saldo", exact: true }).first().click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel(campo, { exact: true }).fill(valor)
    await expect(dialog.getByRole("alert")).toContainText("Opciones no disponibles temporalmente")
    await page.unroute(patron)
    await dialog.getByRole("button", { name: "Reintentar", exact: true }).click()
    await expect(dialog.getByRole("alert")).toHaveCount(0)
    await expect(dialog.getByLabel(campo, { exact: true })).toHaveValue(valor)
    if (modulo === "movimientos") await elegir(page, "Categoría", "Categoría de reintento")
    if (modulo === "movimientos") await expect(dialog.getByRole("combobox", { name: "Cuenta de donde sale", exact: true })).toContainText("Caja de prueba")
    else await elegir(page, "Cuenta", "Caja de prueba")
    await expect(dialog.getByLabel(campo, { exact: true })).toHaveValue(valor)
  })
}

test("Cierre de cuentas: la fecha de corte es un combo con buscador en formato «Mes Año»", async ({ page }) => {
  await entrar(page)
  await page.goto("/finanzas/saldos?junta=1")
  const combo = page.getByRole("combobox", { name: "Fecha de corte", exact: true })
  await expect(combo).toHaveText(/^(Enero|Febrero|Marzo|Abril|Mayo|Junio|Julio|Agosto|Septiembre|Octubre|Noviembre|Diciembre) \d{4}$/)
  await combo.click()
  const opciones = page.getByRole("option")
  await expect(opciones).toHaveCount(60)
  // El buscador ignora mayúsculas y acentos y acepta el mes o el año.
  const buscador = page.getByRole("combobox", { name: "Buscar en fecha de corte", exact: true })
  await buscador.fill("SEPT")
  await expect.poll(async () => {
    const textos = await opciones.allTextContents()
    return textos.length > 0 && textos.every((t) => /^Septiembre \d{4}$/.test(t))
  }).toBe(true)
  await buscador.fill("zzz")
  await expect(page.getByText("Ningún mes coincide.", { exact: true })).toBeVisible()
  // Al elegir un mes, la pantalla se actualiza al último día de ese mes.
  await buscador.fill("septiembre")
  await opciones.first().click()
  await expect(combo).toHaveText(/^Septiembre \d{4}$/)
  await expect(page.getByText(/Cuentas al 30\/09\/\d{4}/)).toBeVisible()
})

test("Cierre de cuentas: Cancelar en el modal no envía nada y los errores salen junto a su campo", async ({ page }) => {
  await entrar(page)
  await page.goto("/finanzas/saldos?junta=1")
  await expect(page.getByRole("row").filter({ hasText: "Caja de prueba" })).toBeVisible()
  let envios = 0
  page.on("request", r => { if (r.url().endsWith("/juntas/1/saldos-bancarios") && r.method() === "POST") envios++ })
  await page.getByRole("button", { name: "Registrar saldo", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await elegir(page, "Cuenta", "Caja de prueba")
  // Saldo inválido: el error aparece pegado al campo, no al final del formulario.
  const saldo = dialog.getByLabel("Saldo real", { exact: true })
  await saldo.fill("12,3x")
  const error = dialog.locator("#monto-saldo-error")
  await expect(error).toContainText("monto válido")
  const campo = (await saldo.boundingBox())!, msg = (await error.boundingBox())!
  expect(msg.y).toBeGreaterThanOrEqual(campo.y + campo.height - 1)
  expect(msg.y - (campo.y + campo.height)).toBeLessThan(40)
  await expect(dialog.getByRole("button", { name: "Registrar saldo", exact: true })).toBeDisabled()
  await saldo.fill("10.00")
  await expect(error).toHaveCount(0)
  await dialog.getByRole("button", { name: "Registrar saldo", exact: true }).click()
  const modal = page.getByRole("alertdialog")
  await expect(modal).toContainText("Vas a cerrar esta cuenta")
  await modal.getByLabel(/Para confirmar, escribe/).fill("hola")
  await expect(modal.getByRole("button", { name: "Cerrar cuenta", exact: true })).toBeDisabled()
  await modal.getByRole("button", { name: "Cancelar", exact: true }).click()
  await expect(modal).toHaveCount(0)
  // El formulario sigue abierto con sus datos y no se envió nada.
  await expect(dialog.getByLabel("Saldo real", { exact: true })).toHaveValue("10.00")
  expect(envios).toBe(0)
  for (const ancho of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width: ancho, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test("Fase 1 QA: el número de cuenta solo acepta dígitos y el nombre repetido se marca junto a su campo", async ({ page }) => {
  await entrar(page)
  await page.goto("/finanzas/cuentas?junta=1")
  await page.getByRole("button", { name: "Nueva cuenta", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  const crearCuenta = dialog.getByRole("button", { name: "Crear cuenta", exact: true })
  await dialog.getByLabel("Banco", { exact: true }).fill("Banco QA")
  // CUE-04: las letras y los guiones ni siquiera se pueden escribir en el número de cuenta (también al pegar).
  const numero = dialog.getByLabel("Número de cuenta", { exact: true })
  await numero.fill("ABC-123 x9")
  await expect(numero).toHaveValue("1239")
  const errorNumero = dialog.locator("#numero-cuenta-error")
  await numero.fill("123456789012")
  await expect(errorNumero).toHaveCount(0)
  await expect(crearCuenta).toBeEnabled()
  // CUE-05: el nombre de una cuenta que ya existe (sin distinguir mayúsculas ni acentos).
  await dialog.getByLabel("Nombre corto (opcional)").fill("  CAJA de prueba ")
  await expect(dialog.locator("#alias-cuenta-error")).toContainText("Ya existe una cuenta con ese nombre")
  await expect(crearCuenta).toBeDisabled()
  await dialog.getByLabel("Nombre corto (opcional)").fill("Cuenta distinta")
  await expect(dialog.locator("#alias-cuenta-error")).toHaveCount(0)
  await expect(crearCuenta).toBeEnabled()
  // M-25: banco obligatorio con su mensaje y saldo inicial inválido con el suyo.
  await dialog.getByLabel("Banco", { exact: true }).fill("")
  await dialog.getByLabel("Banco", { exact: true }).blur()
  await expect(dialog.locator("#banco-cuenta-error")).toContainText("Escribe el nombre del banco")
  await dialog.getByLabel("Saldo inicial").fill("abc")
  await expect(dialog.getByLabel("Saldo inicial")).toHaveValue("")
  await dialog.getByLabel("Saldo inicial").fill("150,50")
  await expect(dialog.locator("#saldo-inicial-error")).toContainText("saldo válido")
})

test("Fase 1 QA: un gasto mayor al saldo bloquea la caja y solo avisa en una cuenta bancaria", async ({ page }) => {
  const caja = await crear("/cuentas-bancarias", { tipo: "caja", alias: "Caja de efectivo QA", saldoInicial: "100.00" })
  const banco = await crear("/cuentas-bancarias", { tipo: "corriente", alias: "Banco de gastos QA", banco: "Banco QA", numeroCuenta: "555500001234", saldoInicial: "100.00" })
  await entrar(page)
  await page.goto(`/finanzas/cuentas/${caja.cuentaId}?junta=1`)
  await page.getByRole("button", { name: "Registrar gasto", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  const monto = dialog.getByLabel("Monto", { exact: true })
  // MOV-02: la caja tiene L 100.00 y el gasto es de L 150.
  await monto.fill("150")
  const error = dialog.locator("#monto-gasto-error")
  await expect(error).toContainText("El efectivo no alcanza")
  await expect(error).toContainText("100.00")
  const campo = (await monto.boundingBox())!, msg = (await error.boundingBox())!
  expect(msg.y - (campo.y + campo.height)).toBeLessThan(40)
  await expect(dialog.getByRole("button", { name: "Registrar gasto", exact: true })).toBeDisabled()
  await monto.fill("50")
  await expect(error).toHaveCount(0)
  await monto.fill("0")
  await expect(error).toContainText("mayor que 0")
  // Las letras no se pueden escribir; una coma mal puesta sí se señala.
  await monto.fill("12x")
  await expect(monto).toHaveValue("12")
  await monto.fill("12,5")
  await expect(error).toContainText("monto válido")
  // En una cuenta bancaria el exceso solo se advierte (puede haber sobregiro).
  await page.keyboard.press("Escape")
  await page.goto(`/finanzas/cuentas/${banco.cuentaId}?junta=1`)
  await page.getByRole("button", { name: "Registrar gasto", exact: true }).first().click()
  await page.getByRole("dialog").getByLabel("Monto", { exact: true }).fill("150")
  await expect(page.getByRole("dialog").locator("#monto-gasto-error")).toHaveCount(0)
  await expect(page.getByRole("dialog").getByRole("status")).toContainText("sobregiro")
})

test("Fase 1 QA: dos cuentas con el mismo nombre se distinguen por tipo y últimos 4 en Cierre de cuentas", async ({ page }) => {
  // Dos cuentas con el mismo nombre (ya no se pueden crear por la API: son datos anteriores a la regla), sin fecha de apertura.
  await db.query("INSERT INTO cuentas_bancarias(junta_id,tipo,alias,saldo_inicial) VALUES(1,'caja','Gemela QA',10)")
  await db.query("INSERT INTO cuentas_bancarias(junta_id,tipo,alias,banco,numero_cuenta,saldo_inicial) VALUES(1,'corriente','Gemela QA','Banco Gemelo','777700009012',20)")
  await db.query("UPDATE cuentas_bancarias SET fecha_apertura = NULL WHERE alias = 'Gemela QA'")
  await entrar(page)
  await page.goto("/finanzas/saldos?junta=1")
  const filas = page.getByRole("row").filter({ hasText: "Gemela QA" })
  await expect(filas).toHaveCount(2)
  await expect(filas.filter({ hasText: "Corriente · •••• 9012" })).toHaveCount(1)
  await expect(filas.filter({ hasText: "Caja" })).toHaveCount(1)
  await expect(page.getByText("777700009012")).toHaveCount(0)
  await page.getByRole("button", { name: "Registrar saldo", exact: true }).first().click()
  await page.getByRole("dialog").getByLabel("Cuenta", { exact: true }).click()
  await expect(page.getByRole("option", { name: /Gemela QA · Corriente · •••• 9012/ })).toBeVisible()
  await expect(page.getByRole("option", { name: /Gemela QA · Caja/ })).toBeVisible()
})

test("Fase 6 QA (M-21, M-28): el ⋮ de Cierre de cuentas y de Cuentas no repite el clic, y un saldo registrado abre su detalle de solo lectura", async ({ page }) => {
  const caja = (await db.query<{ cuenta_id: number }>("SELECT cuenta_id FROM cuentas_bancarias WHERE alias='Caja de prueba'")).rows[0]!.cuenta_id
  // Corte del último día del mes anterior (el que la pantalla ofrece por defecto).
  const hoy = new Date()
  const corte = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), 0)).toISOString().slice(0, 10)
  await crear("/saldos-bancarios", { cuentaId: caja, fechaCorte: corte, saldo: "55.25" })
  await entrar(page)
  await page.goto("/finanzas/saldos?junta=1")
  const fila = page.getByRole("row").filter({ hasText: "Caja de prueba" })
  await expect(fila).toContainText("55.25")
  // El ⋮ ya no repite el clic: no ofrece «Registrar saldo», solo ver los movimientos.
  await fila.getByRole("button", { name: /^Acciones de la cuenta/ }).click()
  await expect(page.getByRole("menuitem", { name: "Registrar saldo", exact: true })).toHaveCount(0)
  await expect(page.getByRole("menuitem", { name: "Ver movimientos", exact: true })).toBeVisible()
  await page.keyboard.press("Escape")
  // La fila con saldo registrado responde al clic y al teclado con un detalle de solo lectura, sin edición.
  await fila.click()
  const detalle = page.getByRole("dialog")
  await expect(detalle).toContainText("Saldo registrado")
  await expect(detalle).toContainText("55.25")
  await expect(detalle).toContainText("no se edita desde la aplicación")
  await expect(detalle.getByRole("button", { name: /Editar|Corregir|Anular/ })).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(detalle).toBeHidden()
  await fila.focus()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("dialog")).toContainText("Saldo de corte")
  await page.keyboard.press("Escape")
  // Cuentas: la tarjeta abre el detalle; el ⋮ solo tiene lo secundario.
  await page.goto("/finanzas/cuentas?junta=1")
  await page.getByRole("button", { name: "Acciones de la cuenta Caja de prueba", exact: true }).click()
  await expect(page.getByRole("menuitem", { name: "Editar cuenta", exact: true })).toBeVisible()
  await expect(page.getByRole("menuitem", { name: "Ver movimientos", exact: true })).toHaveCount(0)
})
