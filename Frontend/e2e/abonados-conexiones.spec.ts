import { test, expect, type Page, type APIRequestContext } from "@playwright/test"
import { createRequire } from "node:module"
import { demoPassword,syntheticAbonado, reiniciarDatos, vaciarTablas } from "./fixtures"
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
let sectorId: number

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
  await vaciarTablas(db, "public.categorias_financieras,public.mapeo_cargo_categoria")
  await db.query("INSERT INTO cuentas_bancarias(junta_id,tipo,alias) VALUES($1,$2,$3)", [1, "caja", "Caja de prueba"])
  const categoria = (await db.query<{ id: number }>("INSERT INTO categorias_financieras(nombre,tipo) VALUES($1,$2) RETURNING categoria_id AS id", ["Ingresos de prueba", "ingreso"])).rows[0]!
  for (const tipo of ["mensualidad", "reconexion", "pegue", "multa"]) await db.query("INSERT INTO mapeo_cargo_categoria(tipo_cargo,categoria_id) VALUES($1,$2)", [tipo, categoria.id])
  await page.route("http://localhost:3101/**", route => route.continue({ url: route.request().url().replace("http://localhost:3101", apiBase) }))
  const response = await request.post(`${apiBase}/auth/login`, { data: { login: "demo.admin_a", password: await demoPassword() } })
  expect(response.status()).toBe(200)
  access = (await response.json()).accessToken
  sectorId = (await crear(request, "/sectores", { nombre: "Centro real" })).sectorId
  tipoId = (await crear(request, "/tipos-tarifa", { codigo: "GEN", nombre: "General real" })).tipoTarifaId
  await crear(request, "/tarifas", { tipoTarifaId: tipoId, montoMensual: "150.00", vigenteDesde: "2026-01-01" })
  const config = await request.put(`${apiBase}/juntas/1/configuracion`, { headers: { Authorization: `Bearer ${access}` }, data: {
    mesesSuspension: 2, diaVencimientoMes: 10, moneda: "HNL", costoReconexion: "200.00", costoPegue: "1000.00",
  } })
  expect(config.status(), await config.text()).toBe(200)
})

async function crear(request: APIRequestContext, path: string, data: object, status = 201) {
  if(path==='/abonados')data={...syntheticAbonado(),...data}
  const response = await request.post(`${apiBase}/juntas/1${path}`, { headers: { Authorization: `Bearer ${access}` }, data })
  expect(response.status(), await response.text()).toBe(status)
  return response.json()
}
async function tarifaTercera(request: APIRequestContext) {
  const tipo = await crear(request, "/tipos-tarifa", { codigo: "TER", nombre: "Tercera real", requiereTerceraEdad: true })
  await crear(request, "/tarifas", { tipoTarifaId: tipo.tipoTarifaId, montoMensual: "75.00", vigenteDesde: "2026-01-01" })
}
async function entrar(page: Page, user = "demo.admin_a") {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill(user)
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await page.goto("/abonados?junta=1")
}

test("Fase 3: los datos inválidos del abonado y de la conexión se explican en español junto al campo", async ({ page }) => {
  await entrar(page)
  await page.getByRole("button", { name: "Nuevo abonado", exact: true }).click()
  const dialog = page.getByRole("dialog")
  const guardar = dialog.getByRole("button", { name: "Guardar abonado", exact: true })
  await dialog.getByLabel("Primer nombre", { exact: false }).fill("   ")
  await expect(dialog.getByRole("alert").filter({ hasText: "no puede quedar solo con espacios" })).toBeVisible()
  await dialog.getByLabel("Correo", { exact: false }).fill("ana@correo")
  await expect(dialog.getByRole("alert").filter({ hasText: "correo válido" })).toBeVisible()
  // Las letras y los guiones no se pueden escribir en el DNI (tampoco al pegar): solo quedan los dígitos.
  await dialog.getByLabel("DNI", { exact: false }).fill("0801-1999 abc")
  await expect(dialog.getByLabel("DNI", { exact: false })).toHaveValue("08011999")
  await expect(dialog.getByRole("alert").filter({ hasText: "13 dígitos" })).toBeVisible()
  await dialog.getByLabel("Teléfono", { exact: true }).fill("1234-5678")
  await expect(dialog.getByRole("alert").filter({ hasText: "teléfono de Honduras" })).toBeVisible()
  await dialog.getByLabel("Teléfono", { exact: true }).fill("tel: 9999-2222 ext")
  await expect(dialog.getByLabel("Teléfono", { exact: true })).toHaveValue(" 9999-2222 ")
  await dialog.getByLabel("Teléfono", { exact: true }).fill("+504 9999 2222")
  await expect(dialog.getByRole("alert").filter({ hasText: "teléfono de Honduras" })).toHaveCount(0)
  // Ningún texto crudo de Zod en inglés llega a la pantalla.
  await expect(dialog).not.toContainText(/Too small|Invalid|expected string/)
  await expect(guardar).toBeDisabled()
  await page.keyboard.press("Escape")
  await page.getByRole("alertdialog").getByRole("button", { name: "Descartar cambios", exact: true }).click()

  await page.goto("/conexiones?junta=1")
  await page.getByRole("button", { name: "Nueva conexión", exact: true }).click()
  await dialog.getByLabel("Código *", { exact: true }).fill("   ")
  await expect(dialog.getByRole("alert").filter({ hasText: "código de la conexión" })).toBeVisible()
  await dialog.getByLabel("Dirección *", { exact: true }).fill("   ")
  await expect(dialog.getByRole("alert").filter({ hasText: "Escribe la dirección" })).toBeVisible()
  await expect(dialog.getByRole("button", { name: "Crear conexión", exact: true })).toBeDisabled()
})

test("Fase 8: el buscador del padrón no admite más de 80 caracteres", async ({ page }) => {
  await entrar(page)
  const buscador = page.getByRole("textbox", { name: "Buscar abonado", exact: true })
  await buscador.fill("x".repeat(120))
  await expect(buscador).toHaveValue("x".repeat(80))
  await expect(page.getByRole("alert")).toHaveCount(0)
})

test("V24/V29 alta con nombres separados y error que conserva el formulario", async ({ page }) => {
  await entrar(page)
  await page.getByRole("button", { name: "Nuevo abonado", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Primer nombre", { exact: false }).fill("Ana")
  await dialog.getByLabel("Segundo nombre", { exact: true }).fill("Maria")
  await dialog.getByLabel("Primer apellido", { exact: false }).fill("Lopez")
  await dialog.getByLabel("Segundo apellido", { exact: true }).fill("Perez")
  await dialog.getByLabel("Fecha de nacimiento", { exact: true }).fill("1950-01-01")
  await dialog.getByLabel("Correo *", { exact: true }).fill("ana.sintetica@example.test")
  await dialog.getByLabel("DNI *", { exact: true }).fill("123")
  await expect(dialog.getByRole("button", { name: "Guardar abonado", exact: true })).toBeDisabled()
  await expect(dialog.getByLabel("DNI *", { exact: true })).toHaveAttribute("aria-invalid", "true")
  await dialog.getByLabel("DNI *", { exact: true }).fill("0801195012345")
  await dialog.getByRole("combobox", { name: /Tipo de tarifa/ }).click()
  await page.getByRole("option", { name: "General real", exact: true }).click()
  await dialog.getByLabel('Correo *',{exact:true}).fill('')
  await expect(dialog.getByRole('button',{name:'Guardar abonado',exact:true})).toBeDisabled()
  await dialog.getByLabel('Correo *',{exact:true}).fill('ana.sintetica@example.test')
  await page.route("**/juntas/1/abonados", route => route.request().method() === "POST" ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "No se pudo guardar el abonado" } }) }) : route.fallback())
  await dialog.getByRole("button", { name: "Guardar abonado", exact: true }).click()
  await expect(dialog.getByRole("alert")).toContainText("No se pudo guardar")
  await expect(dialog.getByLabel("Primer nombre", { exact: false })).toHaveValue("Ana")
  await expect(dialog.getByLabel('DNI *',{exact:true})).toHaveValue('0801195012345')
  await expect(dialog.getByLabel('Correo *',{exact:true})).toHaveValue('ana.sintetica@example.test')
  await expect(dialog.getByLabel("Fecha de nacimiento", { exact: true })).toHaveValue("01/01/1950")
  await page.unroute("**/juntas/1/abonados")
  await dialog.getByRole("button", { name: "Guardar abonado", exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("row").filter({ hasText: "Ana Maria Lopez Perez" })).toContainText("Tercera edad")
  expect((await db.query("SELECT primer_nombre,segundo_nombre,primer_apellido,segundo_apellido FROM abonados")).rows).toEqual([{ primer_nombre: "Ana", segundo_nombre: "Maria", primer_apellido: "Lopez", segundo_apellido: "Perez" }])
  await page.reload()
  await expect(page.getByRole("row").filter({ hasText: "Ana Maria Lopez Perez" })).toBeVisible()
})

test("M-05 formularios en drawer: confirma antes de descartar cambios sin guardar", async ({ page }) => {
  await entrar(page)
  const dialog = page.getByRole("dialog")
  const confirmacion = page.getByRole("alertdialog")
  // Sin cambios, cerrar no pregunta (Cancelar y Esc).
  await page.getByRole("button", { name: "Nuevo abonado", exact: true }).click()
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole("button", { name: "Nuevo abonado", exact: true }).click()
  await dialog.getByLabel("Primer nombre *", { exact: true }).focus()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(confirmacion).toHaveCount(0)
  // Con cambios: Esc, clic fuera y Cancelar preguntan; «Seguir editando» conserva lo escrito.
  await page.getByRole("button", { name: "Nuevo abonado", exact: true }).click()
  const nombre = dialog.getByLabel("Primer nombre *", { exact: true })
  await nombre.fill("Cambio sin guardar")
  await page.keyboard.press("Escape")
  await expect(confirmacion).toContainText("¿Descartar los cambios?")
  await confirmacion.getByRole("button", { name: "Seguir editando", exact: true }).click()
  await expect(confirmacion).toHaveCount(0)
  await expect(nombre).toHaveValue("Cambio sin guardar")
  await page.mouse.click(30, 300)
  await expect(confirmacion).toContainText("¿Descartar los cambios?")
  await confirmacion.getByRole("button", { name: "Seguir editando", exact: true }).click()
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click()
  await expect(confirmacion).toContainText("Tienes cambios sin guardar")
  // «Descartar cambios» cierra y el formulario siguiente parte vacío.
  await confirmacion.getByRole("button", { name: "Descartar cambios", exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole("button", { name: "Nuevo abonado", exact: true }).click()
  await expect(dialog.getByLabel("Primer nombre *", { exact: true })).toHaveValue("")
  // Escribir y volver al valor original no cuenta como cambio.
  await dialog.getByLabel("Primer nombre *", { exact: true }).fill("x")
  await dialog.getByLabel("Primer nombre *", { exact: true }).fill("")
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(confirmacion).toHaveCount(0)
})

test("M-10 DNI: mismo formato enmascarado en el padrón, la ficha y la edición", async ({ page, request }) => {
  const abonado = await crear(request, "/abonados", { primerNombre: "Dni", primerApellido: "Oculto", dni: "0801199012345", tipoTarifaId: tipoId })
  await entrar(page)
  await page.goto(`/abonados?junta=1&ver=${abonado.abonadoId}`)
  const ficha = page.getByRole("dialog")
  await expect(ficha.getByText("0801-••••-•••••", { exact: true })).toBeVisible()
  await ficha.getByRole("button", { name: "Cerrar", exact: true }).click()
  await expect(page.getByRole("row").filter({ hasText: "Dni Oculto" })).toContainText("0801-••••-•••••")
  await page.getByRole("button", { name: "Acciones de Dni Oculto", exact: true }).click(); await page.getByRole("menuitem", { name: "Editar datos", exact: true }).click()
  await expect(page.getByRole("dialog")).toContainText("DNI actual: 0801-••••-•••••")
  // En ninguna pantalla aparece el DNI completo.
  expect(await page.locator("body").innerText()).not.toContain("0801199012345")
  expect(await page.locator("body").innerText()).not.toMatch(/\b\d{13}\b/)
})

test("M-03 fecha de nacimiento: selector visual, límites 1900 a hoy y aviso inmediato", async ({ page }) => {
  await entrar(page)
  await page.getByRole("button", { name: "Nuevo abonado", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Primer nombre *", { exact: true }).fill("Fecha")
  await dialog.getByLabel("Primer apellido *", { exact: true }).fill("Limites")
  await dialog.getByLabel("DNI *", { exact: true }).fill("0801199012345")
  await dialog.getByLabel("Correo *", { exact: true }).fill("fecha.limites@example.test")
  await dialog.getByRole("combobox", { name: /Tipo de tarifa/ }).click()
  await page.getByRole("option").first().click()
  const nacimiento = dialog.getByLabel("Fecha de nacimiento", { exact: true })
  const guardar = dialog.getByRole("button", { name: "Guardar abonado", exact: true })
  await expect(guardar).toBeEnabled()
  // Futura: el aviso aparece al escribir, sin guardar, y no se puede guardar.
  await nacimiento.fill("01/01/2099")
  await expect(dialog.getByRole("alert").filter({ hasText: "no puede ser futura" })).toBeVisible()
  await expect(nacimiento).toHaveAttribute("aria-invalid", "true")
  await expect(guardar).toBeDisabled()
  // Anterior a 1900.
  await nacimiento.fill("31/12/1899")
  await expect(dialog.getByRole("alert").filter({ hasText: "anterior al 1 de enero de 1900" })).toBeVisible()
  await expect(guardar).toBeDisabled()
  // Texto que no es una fecha: se avisa al salir del campo.
  await nacimiento.fill("32/13/1990")
  await nacimiento.blur()
  await expect(dialog.getByRole("alert").filter({ hasText: "día/mes/año" })).toBeVisible()
  await expect(guardar).toBeDisabled()
  // Válida escrita: sin aviso y se puede guardar.
  await nacimiento.fill("15/06/1950")
  await expect(dialog.getByRole("alert")).toHaveCount(0)
  await expect(guardar).toBeEnabled()
  // Selector visual: los días futuros no se pueden elegir y elegir uno válido llena el campo.
  await dialog.getByRole("button", { name: "Abrir calendario", exact: true }).click()
  const calendario = page.getByRole("grid")
  await expect(calendario).toBeVisible()
  const hoy = new Date()
  // Mes y año se eligen dentro del mismo recuadro (sin listas nativas, que se cerraban al abrirse dentro del drawer).
  const botonAnio = page.getByRole("button", { name: "Elegir año", exact: true })
  const botonMes = page.getByRole("button", { name: "Elegir mes", exact: true })
  await botonAnio.click()
  const anios = page.getByRole("group", { name: "Años", exact: true })
  await expect(anios).toBeVisible()
  await page.getByRole("button", { name: "Años anteriores", exact: true }).click()
  await expect(anios.getByRole("button", { name: "1938", exact: true })).toBeVisible()
  await anios.getByRole("button", { name: "1940", exact: true }).click()
  const meses = page.getByRole("group", { name: "Meses", exact: true })
  await expect(meses).toBeVisible()
  await meses.getByRole("button", { name: "mar", exact: true }).click()
  await expect(calendario).toBeVisible()
  await expect(botonAnio).toContainText("1940")
  await expect(botonMes).toContainText("marzo")
  await page.getByRole("button", { name: "Mes siguiente", exact: true }).click()
  await expect(botonMes).toContainText("abril")
  await page.getByRole("button", { name: "Mes anterior", exact: true }).click()
  await page.getByRole("button", { name: "Mes anterior", exact: true }).click()
  await expect(botonMes).toContainText("febrero")
  await expect(calendario.getByRole("button", { name: new RegExp(`${hoy.getFullYear() + 1}`) })).toHaveCount(0)
  await calendario.getByRole("gridcell").filter({ hasText: /^10$/ }).first().getByRole("button").click()
  await expect(nacimiento).toHaveValue("10/02/1940")
  await expect(guardar).toBeEnabled()
})

test("V29 padrón pagina y busca en servidor, edita y cambia estado", async ({ page, request }) => {
  let abonadoConConexion = 0
  for (let i = 0; i < 9; i++) {
    const abonado = await crear(request, "/abonados", { primerNombre: `Persona${i}`, primerApellido: "Real", tipoTarifaId: tipoId })
    if (i === 5) abonadoConConexion = abonado.abonadoId
  }
  await crear(request, "/conexiones", { abonadoId: abonadoConConexion, sectorId, codigo: "PADRON1", direccion: "Dirección real" })
  const cancelada = await crear(request, "/conexiones", { abonadoId: abonadoConConexion, sectorId, codigo: "PADRON2", direccion: "Dirección real" })
  await crear(request, `/conexiones/${cancelada.conexionId}/cancelar`, {}, 200)
  await entrar(page)
  await expect(page.getByRole("status").filter({ hasText: "Mostrando 1–8 de 9 abonados" })).toBeVisible()
  await expect(page.getByRole("row").filter({ hasText: "Persona5 Real" }).getByLabel("Conexiones no canceladas 1", { exact: true })).toHaveText("1")
  await page.getByRole("button", { name: "Siguiente", exact: true }).click()
  await expect(page.getByRole("status").filter({ hasText: "Mostrando 9–9 de 9 abonados" })).toBeVisible()
  const consulta = page.waitForResponse(r => r.url().includes("/abonados?") && r.url().includes("search=Persona4"))
  await page.getByRole("textbox", { name: "Buscar abonado", exact: true }).fill("Persona4")
  await consulta
  await expect(page.getByRole("row").filter({ hasText: "Persona4 Real" }).getByLabel("Conexiones no canceladas 0", { exact: true })).toHaveText("0")
  await page.getByRole("button", { name: "Acciones de Persona4 Real", exact: true }).click(); await page.getByRole("menuitem", { name: "Editar datos", exact: true }).click()
  const dialog = page.getByRole("dialog")
  const original=(await db.query<{dni:string}>("SELECT dni FROM abonados WHERE primer_nombre='Persona4'")).rows[0]!.dni
  await expect(dialog.getByLabel('DNI (corregir)',{exact:true})).toHaveValue('')
  await dialog.getByLabel("Teléfono", { exact: true }).fill("99992222")
  await dialog.getByLabel('Correo *',{exact:true}).fill('editado@example.test')
  const guardado=page.waitForResponse(response=>response.request().method()==='PATCH'&&/\/abonados\/\d+$/.test(new URL(response.url()).pathname))
  await dialog.getByRole("button", { name: "Guardar cambios", exact: true }).click()
  const response=await guardado
  expect(response.status()).toBe(200)
  expect(response.request().postDataJSON()).not.toHaveProperty('dni')
  await expect(dialog).toBeHidden()
  expect((await db.query("SELECT telefono FROM abonados WHERE primer_nombre=$1", ["Persona4"])).rows).toEqual([{ telefono: "9999-2222" }])
  expect((await db.query("SELECT dni,correo FROM abonados WHERE primer_nombre='Persona4'")).rows[0]).toEqual({dni:original,correo:'editado@example.test'})
  await page.getByRole("button", { name: "Acciones de Persona4 Real", exact: true }).click(); await page.getByRole("menuitem", { name: "Desactivar abonado", exact: true }).click()
  await dialog.getByRole("button", { name: "Confirmar estado", exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("row").filter({ hasText: "Persona4 Real" })).toContainText("Inactivo")
  await page.getByRole("row", { name: /Persona4 Real/ }).click()
  await expect(dialog).toContainText("Sin conexiones registradas.")
})

test("V36/V38 conexión real, activación, suspensión forzada, reconexión pendiente y cancelación", async ({ page, request }) => {
  const abonado = await crear(request, "/abonados", { primerNombre: "Diego", primerApellido: "Real", tipoTarifaId: tipoId })
  await entrar(page)
  await page.goto("/conexiones?junta=1")
  await page.getByRole("button", { name: "Nueva conexión", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Abonado *", exact: true }).click()
  await page.getByRole("option", { name: "Diego Real", exact: true }).click()
  await dialog.getByLabel("Código *", { exact: true }).fill("REAL01")
  await dialog.getByLabel("Dirección *", { exact: true }).fill("Dirección real")
  await dialog.getByRole("combobox", { name: "Sector *", exact: true }).click()
  await page.getByRole("option", { name: "Centro real", exact: true }).click()
  await dialog.getByRole("switch", { name: "Requisitos completos", exact: true }).click()
  await page.route("**/juntas/1/conexiones", route => route.request().method() === "POST" ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "No se pudo guardar la conexión" } }) }) : route.fallback())
  await dialog.getByRole("button", { name: "Crear conexión", exact: true }).click()
  await expect(dialog.getByRole("alert")).toContainText("No se pudo guardar")
  await expect(dialog.getByLabel("Código *", { exact: true })).toHaveValue("REAL01")
  await expect(dialog.getByLabel("Dirección *", { exact: true })).toHaveValue("Dirección real")
  await page.unroute("**/juntas/1/conexiones")
  const creada = page.waitForResponse(r => r.url().endsWith("/juntas/1/conexiones") && r.request().method() === "POST")
  await dialog.getByRole("button", { name: "Crear conexión", exact: true }).click()
  const response = await creada
  expect(response.status()).toBe(201)
  expect(response.request().postDataJSON()).toMatchObject({ abonadoId: abonado.abonadoId, sectorId, codigo: "REAL01" })
  await expect(dialog).toBeHidden()
  await page.getByRole("link", { name: "REAL01", exact: true }).click()
  await page.getByRole("button", { name: "Activar", exact: true }).click()
  await dialog.getByRole("button", { name: "Confirmar activación", exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole("button", { name: "Suspender", exact: true }).click()
  await dialog.getByRole("button", { name: "Confirmar suspensión", exact: true }).click()
  await expect(dialog.getByRole("alert")).toContainText("la junta suspende desde")
  await dialog.getByRole("switch", { name: "Confirmo suspender sin alcanzar el umbral de mora", exact: true }).click()
  // Una suspensión forzada exige motivo: sin él, el botón no deja enviar.
  const confirmarForzada = dialog.getByRole("button", { name: "Confirmar suspensión forzada", exact: true })
  await expect(confirmarForzada).toBeDisabled()
  await dialog.getByLabel("Motivo (obligatorio al forzar)").fill("Solicitud de la junta")
  await expect(confirmarForzada).toBeEnabled()
  await confirmarForzada.click()
  await expect(dialog).toBeHidden()
  await page.getByRole("button", { name: "Reconectar", exact: true }).click()
  await dialog.getByRole("button", { name: "Confirmar reconexión", exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("alert").filter({ hasText: "Reconexión pendiente" })).toContainText("200.00")
  await page.getByRole("button", { name: "Cancelar conexión", exact: true }).click()
  await dialog.getByLabel("Motivo", { exact: true }).fill("Cierre definitivo")
  await dialog.getByRole("button", { name: "Confirmar cancelación", exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("button", { name: "Activar", exact: true })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Editar", exact: true })).toHaveCount(0)
  expect((await db.query("SELECT estado FROM conexiones WHERE codigo=$1", ["REAL01"])).rows).toEqual([{ estado: "cancelada" }])
})

test("V29 cuenta real: el cobro va a Caja con la conexión buscada y la cuenta refleja el pago", async ({ page, request }) => {
  const abonado = await crear(request, "/abonados", { primerNombre: "Cuenta", primerApellido: "Real", tipoTarifaId: tipoId })
  const conexion = await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, codigo: "CUENTA01", direccion: "Dirección real", requisitosCompletos: true })
  await crear(request, `/conexiones/${conexion.conexionId}/activar`, {}, 200)
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Tegucigalpa" }).format(new Date())
  await crear(request, "/mensualidades/generar", { periodo: `${hoy.slice(0, 7)}-01` }, 200)
  await entrar(page)
  await page.goto("/abonados/conexiones/CUENTA01?junta=1&tab=cuenta")
  await expect(page.getByRole("table")).toContainText("150.00")
  // El cobro se hace en Caja: el botón lleva allá con el código de la conexión ya buscado.
  await expect(page.getByRole("button", { name: "Registrar pago", exact: true })).toHaveCount(0)
  await page.getByRole("link", { name: "Cobrar en Caja", exact: true }).click()
  await expect(page).toHaveURL(new RegExp("/cobros/caja\\?q=CUENTA01"))
  await expect(page.getByLabel("Buscar conexión o abonado")).toHaveValue("CUENTA01")
  // M-22: la búsqueda coincide con una sola conexión, así que el cobro se abre solo (un clic menos).
  await expect(page.getByRole("dialog")).toContainText("Cobro a Cuenta Real")
  await page.keyboard.press("Escape")
  await expect(page.getByRole("list", { name: "Resultados de la búsqueda" })).toContainText("CUENTA01")
  await crear(request, "/pagos", { conexionId: conexion.conexionId, monto: "25.50", metodo: "efectivo" })
  await page.goto("/abonados/conexiones/CUENTA01?junta=1&tab=cuenta")
  await expect(page.getByRole("table")).toContainText("124.50")
  await expect(page.getByLabel("Resumen de la cuenta").locator("div").filter({ hasText: /^Total cargado/ })).toContainText("150.00")
  await expect(page.getByLabel("Resumen de la cuenta").locator("div").filter({ hasText: /^Total pagado/ })).toContainText("25.50")
  await expect(page.getByLabel("Resumen de la cuenta").locator("div").filter({ hasText: /^Saldo pendiente/ })).toContainText("124.50")
  expect((await db.query("SELECT total::text AS total FROM pagos")).rows).toEqual([{ total: "25.50" }])
  await page.getByRole("tab", { name: "Historial de estados", exact: true }).click()
  await expect(page.getByRole("tabpanel", { name: "Historial de estados", exact: true })).toContainText("ACTIVAR_CONEXION")
  await expect(page.getByRole("tab", { name: "Asistencias", exact: true })).toHaveCount(0)
  await page.getByRole("tab", { name: "Reclamos", exact: true }).click()
  await expect(page.getByText("Sin reclamos", { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Nuevo reclamo", exact: true })).toBeVisible()
  await expect(page.getByRole("tab", { name: "Talonarios", exact: true })).toHaveCount(0)
})

test("Ficha del abonado: estado de cuenta de sus conexiones dentro del drawer", async ({ page, request }) => {
  const abonado = await crear(request, "/abonados", { primerNombre: "Estado", primerApellido: "Cuenta", tipoTarifaId: tipoId })
  for (const codigo of ["EC-01", "EC-02"]) {
    const conexion = await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, codigo, direccion: "Dirección real", requisitosCompletos: true })
    await crear(request, `/conexiones/${conexion.conexionId}/activar`, {}, 200)
  }
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Tegucigalpa" }).format(new Date())
  await crear(request, "/mensualidades/generar", { periodo: `${hoy.slice(0, 7)}-01` }, 200)
  await entrar(page)
  await page.goto(`/abonados?junta=1&ver=${abonado.abonadoId}`)
  const drawer = page.getByRole("dialog")
  const cuenta = drawer.getByRole("region", { name: "Estado de cuenta", exact: true })
  // Resumen y cargos de la primera conexión.
  await expect(cuenta.getByRole("region", { name: "Resumen de la cuenta de EC-01" })).toContainText("150.00")
  await expect(cuenta.getByRole("region", { name: "Resumen de la cuenta de EC-01" })).toContainText("1 mensualidad adeudada")
  await expect(cuenta.getByRole("row").filter({ hasText: "Pendiente" })).toContainText("150.00")
  await expect(cuenta.getByRole("link", { name: /Ver la ficha completa de EC-01/ })).toHaveAttribute("href", /\/abonados\/conexiones\/EC-01\?junta=1/)
  // Con varias conexiones, el selector cambia la cuenta que se consulta (otra petición de cargos).
  const otra = page.waitForResponse(r => /\/cargos\?/.test(r.url()) && new URL(r.url()).searchParams.get("conexionId") !== null && r.url().includes("conexionId") && r.status() === 200)
  await cuenta.getByRole("combobox", { name: "Conexión", exact: true }).click()
  await page.getByRole("option", { name: /EC-02/ }).click()
  await otra
  await expect(cuenta.getByRole("region", { name: "Resumen de la cuenta de EC-02" })).toContainText("150.00")
  await expect(page.locator('[data-slot="card"]')).toHaveCount(0)
})

test("S2 historial real ordenado, paginado y con carga, error, reintento y vacío", async ({ page, request }) => {
  const abonado = await crear(request, "/abonados", { primerNombre: "Historial", primerApellido: "Real", tipoTarifaId: tipoId })
  const conexion = await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, codigo: "HIST01", direccion: "Dirección real", requisitosCompletos: true })
  await crear(request, `/conexiones/${conexion.conexionId}/activar`, {}, 200)
  for (let i = 0; i < 9; i++) {
    const response = await request.patch(`${apiBase}/juntas/1/conexiones/${conexion.conexionId}`, {
      headers: { Authorization: `Bearer ${access}` }, data: { observaciones: `Cambio ${i}` },
    })
    expect(response.status()).toBe(200)
  }
  await crear(request, `/conexiones/${conexion.conexionId}/suspension`, { forzar: true, motivo: "Preparación de la prueba" }, 200)
  await entrar(page)
  let liberar!: () => void
  const gate = new Promise<void>(resolve => { liberar = resolve })
  await page.route("**/bitacora?*", async route => {
    await gate
    await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "No se pudo cargar el historial" } }) })
  })
  try {
    await page.goto("/abonados/conexiones/HIST01?junta=1&tab=historial")
    await expect(page.getByRole("status").filter({ hasText: "Cargando el historial" })).toBeVisible()
    liberar()
    await expect(page.getByRole("alert").filter({ hasText: "No se pudo cargar el historial" })).toBeVisible()
  } finally { liberar() }
  await page.unroute("**/bitacora?*")
  await page.getByRole("button", { name: "Reintentar", exact: true }).click()
  const historial = page.getByRole("tabpanel", { name: "Historial de estados", exact: true })
  await expect(historial.getByRole("row").nth(1)).toContainText("CONEXION_SUSPENDIDA")
  await expect(historial.getByRole("row").nth(1)).toContainText("Usuario #2")
  await expect(historial.getByRole("row").nth(1).getByRole("cell").first()).toHaveText(/^\d{2}\/\d{2}\/\d{4}\s+\d{1,2}:\d{2}\s*[ap]\.\s*m\.$/)
  await expect(historial.getByRole("columnheader")).toHaveText(["Fecha", "Acción", "Usuario"])
  const siguiente = page.waitForResponse(response => response.url().includes("/bitacora?") && response.url().includes("offset=8"))
  await historial.getByRole("button", { name: "Siguiente", exact: true }).click()
  const segunda = await siguiente
  const url = new URL(segunda.url())
  expect(url.searchParams.get("tabla")).toBe("conexiones")
  expect(url.searchParams.get("registroId")).toBe(String(conexion.conexionId))
  await expect(historial).toContainText("ACTIVAR_CONEXION")
  await expect(historial.getByRole("button", { name: "Siguiente", exact: true })).toBeDisabled()
  await historial.getByRole("button", { name: "Anterior", exact: true }).click()
  await expect(historial.getByRole("row").nth(1)).toContainText("CONEXION_SUSPENDIDA")
  await page.route("**/bitacora?*", route => route.fulfill({ json: [] }))
  await page.reload()
  await expect(historial).toContainText("Sin cambios registrados.")
})

test("S2 historial sin bitacora.ver muestra aviso y evita peticiones", async ({ page, request }) => {
  const abonado = await crear(request, "/abonados", { primerNombre: "Permisos", primerApellido: "Real", tipoTarifaId: tipoId })
  await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, codigo: "PERM01", direccion: "Dirección real" })
  // La política actual solo ofrece todos los permisos o ninguno. Se proyecta la sesión para probar esta guarda de UI.
  await page.route("http://localhost:3101/auth/**", async route => {
    const response = await route.fetch({ url: route.request().url().replace("http://localhost:3101", apiBase) })
    const body = await response.json()
    if (body.juntas) {
      for (const junta of body.juntas) junta.permissions = junta.permissions.filter((permission: string) => permission !== "bitacora.ver")
    }
    await route.fulfill({ response, json: body })
  })
  let consultas = 0
  page.on("request", request => { if (request.url().includes("/bitacora?")) consultas++ })
  await entrar(page)
  await page.goto("/abonados/conexiones/PERM01?junta=1&tab=historial")
  await expect(page.getByRole("alert").filter({ hasText: "El historial no está disponible para su rol." })).toBeVisible()
  expect(consultas).toBe(0)
})

test("V36 pago de reconexión y reconexión efectiva desde el formulario", async ({ page, request }) => {
  const abonado = await crear(request, "/abonados", { primerNombre: "Reconectar", primerApellido: "Real", tipoTarifaId: tipoId })
  const conexion = await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, codigo: "RECON01", direccion: "Dirección real", requisitosCompletos: true })
  await crear(request, `/conexiones/${conexion.conexionId}/activar`, {}, 200)
  await crear(request, `/conexiones/${conexion.conexionId}/suspension`, { forzar: true, motivo: "Preparación de la prueba" }, 200)
  await entrar(page)
  await page.goto("/abonados/conexiones/RECON01?junta=1")
  const dialog = page.getByRole("dialog")
  await page.getByRole("button", { name: "Reconectar", exact: true }).click()
  await dialog.getByRole("button", { name: "Confirmar reconexión", exact: true }).click()
  await expect(page.getByRole("alert").filter({ hasText: "Reconexión pendiente" })).toBeVisible()
  // El pago de la reconexión se registra en Caja (aquí se registra por API; el flujo de Caja lo cubre cobros-tarifa).
  const pagoReconexion = await request.post(`${apiBase}/juntas/1/pagos`, { headers: { Authorization: `Bearer ${access}`, "Idempotency-Key": crypto.randomUUID() }, data: { conexionId: conexion.conexionId, monto: "200.00", metodo: "efectivo" } })
  expect(pagoReconexion.status()).toBe(201)
  await page.reload()
  await page.getByRole("button", { name: "Reconectar", exact: true }).click()
  await dialog.getByRole("button", { name: "Confirmar reconexión", exact: true }).click()
  await expect(page.getByRole("alert").filter({ hasText: "Conexión reconectada" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Suspender", exact: true })).toBeVisible()
  expect((await db.query("SELECT estado FROM conexiones WHERE codigo=$1", ["RECON01"])).rows).toEqual([{ estado: "activa" }])
})

test("V38 edición de sector descarta la calle anterior y conserva los identificadores", async ({ page, request }) => {
  const otro = await crear(request, "/sectores", { nombre: "Otro sector" })
  const calleA = await crear(request, "/calles", { sectorId, nombre: "Calle A" })
  const calleB = await crear(request, "/calles", { sectorId: otro.sectorId, nombre: "Calle B" })
  const abonado = await crear(request, "/abonados", { primerNombre: "Editar", primerApellido: "Real", tipoTarifaId: tipoId })
  const conexion = await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, calleId: calleA.calleId, codigo: "EDIT01", direccion: "Dirección real" })
  await entrar(page)
  await page.goto("/abonados/conexiones/EDIT01?junta=1")
  await page.getByRole("button", { name: "Editar", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByLabel("Código *", { exact: true })).toHaveAttribute("readonly", "")
  await dialog.getByRole("combobox", { name: "Sector *", exact: true }).click()
  await page.getByRole("option", { name: "Otro sector", exact: true }).click()
  await expect(dialog.getByRole("combobox", { name: "Calle", exact: true })).toContainText("Sin calle")
  await dialog.getByRole("combobox", { name: "Calle", exact: true }).click()
  await expect(page.getByRole("option", { name: "Calle A", exact: true })).toHaveCount(0)
  await page.getByRole("option", { name: "Calle B", exact: true }).click()
  const guardado = page.waitForResponse(r => r.url().endsWith(`/conexiones/${conexion.conexionId}`) && r.request().method() === "PATCH")
  await dialog.getByRole("button", { name: "Guardar cambios", exact: true }).click()
  const body = (await guardado).request().postDataJSON()
  expect(body).toMatchObject({ sectorId: otro.sectorId, calleId: calleB.calleId })
  expect(body).not.toHaveProperty("codigo")
  expect(body).not.toHaveProperty("abonadoId")
  await expect(dialog).toBeHidden()
  await expect(page.getByText("Calle B", { exact: true })).toBeVisible()
})

// Retirado: «V14 cambio de junta» en este módulo. Una cuenta pertenece a una sola junta y el superadmin (el único que cambiaba de junta) ya no entra a los módulos;
// V14 sigue cubierto en las pantallas administrativas (security, bitácora, catálogos).

test("V4 rol sin permiso recibe 403 y no puede abrir el padrón", async ({ page, request }) => {
  const login = await request.post(`${apiBase}/auth/login`, { data: { login: "demo.tesorero", password: await demoPassword() } })
  const token = (await login.json()).accessToken as string
  const denegado = await request.get(`${apiBase}/juntas/1/abonados`, { headers: { Authorization: `Bearer ${token}` } })
  expect(denegado.status()).toBe(403)
  await entrar(page, "demo.tesorero")
  await expect(page.getByRole("alert")).toContainText("No tienes permisos")
  await expect(page.getByRole("button", { name: "Nuevo abonado", exact: true })).toHaveCount(0)
  await page.goto("/abonados/conexiones/NO-EXISTE?junta=1")
  await expect(page.getByRole("alert")).toContainText("No tienes permisos")
})

test("V40 desactivar abonado con conexión muestra el conflicto del servidor", async ({ page, request }) => {
  const abonado = await crear(request, "/abonados", { primerNombre: "Conectado", primerApellido: "Real", tipoTarifaId: tipoId })
  await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, codigo: "VIVO01", direccion: "Dirección real" })
  await entrar(page)
  await page.getByRole("button", { name: "Acciones de Conectado Real", exact: true }).click(); await page.getByRole("menuitem", { name: "Desactivar abonado", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: "Confirmar estado", exact: true }).click()
  await expect(dialog.getByRole("alert")).toContainText("conexiones")
  await expect(dialog).toBeVisible()
  expect((await db.query("SELECT estado FROM abonados WHERE abonado_id=$1", [abonado.abonadoId])).rows).toEqual([{ estado: "activo" }])
})

test("V20 teclado recorre el formulario y las pestañas", async ({ page, request }) => {
  const abonado = await crear(request, "/abonados", { primerNombre: "Teclado", primerApellido: "Real", tipoTarifaId: tipoId })
  await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, codigo: "TECLA01", direccion: "Dirección real" })
  await entrar(page)
  const nuevo = page.getByRole("button", { name: "Nuevo abonado", exact: true })
  await nuevo.focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByLabel("Primer nombre", { exact: false })).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(dialog.getByLabel("Segundo nombre", { exact: true })).toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(dialog.getByLabel("Primer nombre", { exact: false })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await page.goto("/abonados/conexiones/TECLA01?junta=1")
  await page.getByRole("tab", { name: "Datos", exact: true }).focus()
  await page.keyboard.press("ArrowRight")
  await expect(page.getByRole("tab", { name: "Estado de cuenta", exact: true })).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("End")
  await expect(page.getByRole("tab", { name: "Reclamos", exact: true })).toHaveAttribute("aria-selected", "true")
})

test("V29 el padrón muestra la tarifa aplicada por el servidor según el perfil", async ({ page, request }) => {
  const tipo = await crear(request, "/tipos-tarifa", { codigo: "CIS", nombre: "Cisterna real", requiereCisterna: true })
  await crear(request, "/tarifas", { tipoTarifaId: tipo.tipoTarifaId, montoMensual: "225.00", vigenteDesde: "2026-01-01" })
  const abonado = await crear(request, "/abonados", { primerNombre: "Perfil", primerApellido: "Real", tipoTarifaId: tipoId })
  await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, codigo: "PERFIL01", direccion: "Dirección real", tieneCisterna: true })
  await entrar(page)
  await page.goto("/conexiones?junta=1")
  await expect(page.getByRole("row").filter({ hasText: "PERFIL01" })).toContainText("Cisterna real")
})

for (const width of [375, 768, 1024, 1440]) {
  for (const mode of ["light", "dark"] as const) {
    test(`revisión visual ${width}px ${mode}`, async ({ page, request }, testInfo) => {
      await tarifaTercera(request)
      const abonado = await crear(request, "/abonados", { primerNombre: "Visual", primerApellido: "Real", tipoTarifaId: tipoId, fechaNacimiento: "1950-01-01" })
      const conexion = await crear(request, "/conexiones", { abonadoId: abonado.abonadoId, sectorId, codigo: "VISUAL01", direccion: "Dirección de integración", requisitosCompletos: true })
      await crear(request, `/conexiones/${conexion.conexionId}/activar`, {}, 200)
      const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Tegucigalpa" }).format(new Date())
      await crear(request, "/mensualidades/generar", { periodo: `${hoy.slice(0, 7)}-01` }, 200)
      await page.setViewportSize({ width, height: 900 })
      await page.addInitScript(({ mode }) => localStorage.setItem("preferencias-diseno", JSON.stringify({ mode, preset: "blue" })), { mode })
      await entrar(page)
      async function captura(name: string) {
        const imagePath = testInfo.outputPath(`${name}-${width}-${mode}.png`)
        await page.screenshot({ path: imagePath, fullPage: true, animations: "disabled" })
        await testInfo.attach(name, { path: imagePath, contentType: "image/png" })
      }
      await expect(page.getByRole("row").filter({ hasText: "Visual Real" })).toBeVisible()
      if (mode === "dark") await expect(page.locator("html")).toHaveClass(/dark/)
      else await expect(page.locator("html")).not.toHaveClass(/dark/)
      await captura("abonados")
      await page.getByRole("button", { name: "Nuevo abonado", exact: true }).click()
      await expect(page.getByRole("dialog")).toBeVisible()
      await captura("formulario-abonado")
      await page.getByRole("dialog").getByRole("combobox", { name: /Tipo de tarifa/ }).scrollIntoViewIfNeeded()
      await captura("formulario-abonado-final")
      await page.getByRole("dialog").getByRole("button", { name: "Cancelar", exact: true }).click()
      await page.goto("/conexiones?junta=1")
      await expect(page.getByRole("row").filter({ hasText: "VISUAL01" })).toContainText("75.00")
      await expect(page.getByRole("row").filter({ hasText: "VISUAL01" })).toContainText("Tercera real")
      await captura("conexiones")
      await page.getByRole("button", { name: "Nueva conexión", exact: true }).click()
      await expect(page.getByRole("dialog").getByLabel("Código *", { exact: true })).toBeVisible()
      await captura("formulario-conexion")
      await page.getByRole("dialog").getByLabel("Observaciones", { exact: true }).scrollIntoViewIfNeeded()
      await captura("formulario-conexion-final")
      await page.getByRole("dialog").getByRole("button", { name: "Cancelar", exact: true }).click()
      await page.goto("/abonados/conexiones/VISUAL01?junta=1")
      await expect(page.getByRole("heading", { name: "Conexión VISUAL01", exact: true })).toBeVisible()
      await expect(page.getByText("Tercera real", { exact: true })).toBeVisible()
      await captura("detalle-conexion")
      await page.getByRole("tab", { name: "Estado de cuenta", exact: true }).click()
      await expect(page.getByRole("table")).toContainText("75.00")
      await captura("cuenta-conexion")
    })
  }
}
