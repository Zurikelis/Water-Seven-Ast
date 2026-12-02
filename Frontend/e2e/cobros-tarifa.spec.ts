import { test, expect, type Page, type APIRequestContext } from "@playwright/test"
import { demoPassword,syntheticAbonado, reiniciarDatos, vaciarTablas } from "./fixtures"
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

const hoy = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Tegucigalpa" }).format(new Date())

async function datosReales(request: APIRequestContext) {
  async function crear(path: string, data: object, status = 201) {
    if(path==='/abonados')data={...syntheticAbonado(),...data}
    const response = await request.post(`${apiBase}/juntas/1${path}`, { headers: { Authorization: `Bearer ${access}` }, data })
    expect(response.status(), await response.text()).toBe(status)
    return response.json()
  }
  const sector = await crear("/sectores", { nombre: "Sector de integración" })
  const general = await crear("/tipos-tarifa", { codigo: "GEN", nombre: "General real" })
  const excepcion = await crear("/tipos-tarifa", { codigo: "EXC", nombre: "Especial real", requiereTerceraEdad: true })
  for (const [tipoTarifaId, montoMensual] of [[general.tipoTarifaId, "150.00"], [excepcion.tipoTarifaId, "75.00"]]) {
    await crear("/tarifas", { tipoTarifaId, montoMensual, vigenteDesde: `${hoy().slice(0, 4)}-01-01` })
  }
  const abonado = await crear("/abonados", { primerNombre: "Real", primerApellido: "Abonado", tipoTarifaId: general.tipoTarifaId })
  const conexion = await crear("/conexiones", { abonadoId: abonado.abonadoId, sectorId: sector.sectorId, codigo: "C-REAL", direccion: "Dirección de integración", requisitosCompletos: true })
  await crear(`/conexiones/${conexion.conexionId}/activar`, {}, 200)
  await crear("/mensualidades/generar", { periodo: `${hoy().slice(0, 7)}-01` }, 200)
  return { conexionId: conexion.conexionId as number, excepcionId: excepcion.tipoTarifaId as number }
}

/** Elige la conexión en Caja: se abre el drawer de cobro y el monto viene con el saldo total. */
async function elegirEnCaja(page: Page) {
  await page.goto("/cobros/caja?junta=1")
  await page.getByRole("textbox", { name: "Buscar conexión o abonado", exact: true }).fill("C-REAL")
  await page.getByRole("list", { name: "Resultados de la búsqueda", exact: true }).getByRole("button", { name: /Real Abonado/ }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await expect(page.getByLabel("Monto", { exact: true })).not.toHaveValue("")
}

test("Fase 5: los datos inválidos del cobro se explican junto al campo y bloquean el registro", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await elegirEnCaja(page)
  const monto = page.getByLabel("Monto", { exact: true })
  const registrar = page.getByRole("button", { name: /Registrar pago y emitir recibo/ })
  const alerta = (texto: string) => page.getByRole("dialog").getByRole("alert").filter({ hasText: texto })
  await monto.fill("abc")
  await expect(monto).toHaveValue("")
  await monto.fill("0")
  await expect(alerta("mayor que cero")).toBeVisible()
  await expect(registrar).toBeDisabled()
  await monto.fill("150,5")
  await expect(alerta("la coma solo separa miles")).toBeVisible()
  await expect(registrar).toBeDisabled()
  await monto.fill("17.50")
  await expect(registrar).toBeEnabled()
  // Con otro método la referencia es obligatoria y no basta con espacios.
  await page.getByRole("radio", { name: "Transferencia" }).click()
  await expect(alerta("exige la referencia")).toBeVisible()
  await expect(registrar).toBeDisabled()
  await page.getByLabel("Referencia del comprobante").fill("   ")
  await expect(alerta("solo con espacios")).toBeVisible()
  await page.getByLabel("Referencia del comprobante").fill("REF-100")
  await expect(registrar).toBeEnabled()
  // Efectivo recibido menor que el monto: se avisa, sin bloquear el cobro.
  await page.getByRole("radio", { name: "Efectivo" }).click()
  await page.getByLabel("Efectivo recibido (opcional)").fill("10")
  await expect(page.getByRole("dialog").getByText("El efectivo recibido es menor que el monto a cobrar.")).toBeVisible()
  await expect(registrar).toBeEnabled()
})

test("Fase 5: las mensualidades anticipadas fuera de 1 a 24 se explican junto al campo", async ({ page }) => {
  await entrar(page)
  await page.goto("/cobros/emision?junta=1")
  await page.getByRole("button", { name: "Cargos anticipados", exact: true }).click()
  const dialog = page.getByRole("dialog")
  const meses = dialog.getByLabel("Mensualidades a crear")
  const alerta = (texto: string) => dialog.getByRole("alert").filter({ hasText: texto })
  await expect(alerta("1 a 24")).toHaveCount(0)
  await meses.fill("0")
  await expect(alerta("1 a 24")).toBeVisible()
  await meses.fill("25")
  await expect(alerta("1 a 24")).toBeVisible()
  await meses.fill("abc")
  await expect(meses).toHaveValue("")
  await expect(alerta("Este dato es obligatorio")).toBeVisible()
  await meses.fill("12")
  await expect(dialog.getByRole("alert").filter({ hasText: /1 a 24|obligatorio/ })).toHaveCount(0)
})

test("V63 Caja: respuesta perdida tras persistir reutiliza clave y cuerpo, un pago y mismo recibo", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await elegirEnCaja(page)
  await page.getByLabel("Monto", { exact: true }).fill("17.50")
  await page.getByLabel("Nota interna (opcional)", { exact: true }).fill("Intento original")
  let original: { pagoId: number; numeroRecibo: string } | undefined
  const intentos: { clave: string | undefined; cuerpo: string | null }[] = []
  await page.route("**/juntas/1/pagos", async route => {
    if (route.request().method() !== "POST") return route.fallback()
    intentos.push({ clave: route.request().headers()["idempotency-key"], cuerpo: route.request().postData() })
    if (intentos.length === 1) {
      const respuesta = await route.fetch({ url: `${apiBase}/juntas/1/pagos` })
      expect(respuesta.status()).toBe(201)
      original = await respuesta.json()
      return route.abort("failed")
    }
    return route.fallback()
  })
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  await expect(page.getByRole("alert")).toContainText("No se pudo conectar")
  await expect(page.getByLabel("Monto", { exact: true })).toHaveValue("17.50")
  await expect(page.getByLabel("Monto", { exact: true })).toBeDisabled()
  const replay = page.waitForResponse(r => r.url().endsWith("/juntas/1/pagos") && r.request().method() === "POST")
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  const repetida = await replay
  expect(repetida.status()).toBe(200)
  expect(repetida.headers()["idempotent-replayed"]).toBe("true")
  expect(await repetida.json()).toMatchObject(original!)
  expect(intentos).toHaveLength(2)
  expect(intentos[0].clave).toMatch(/^[0-9a-f-]{36}$/)
  expect(intentos[1]).toEqual(intentos[0])
  await expect(page.getByRole("dialog")).toContainText(original!.numeroRecibo)
  expect((await db.query("SELECT count(*)::int AS total FROM pagos")).rows).toEqual([{ total: 1 }])
  await page.getByRole("dialog").getByRole("button", { name: "Cerrar", exact: true }).click()
  await page.getByRole("list", { name: "Resultados de la búsqueda", exact: true }).getByRole("button", { name: /Real Abonado/ }).click()
  await page.getByLabel("Monto", { exact: true }).fill("10.00")
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  expect(intentos[2].clave).not.toBe(intentos[0].clave)
  expect((await db.query("SELECT count(*)::int AS total FROM pagos")).rows).toEqual([{ total: 2 }])
})

test("V63 Caja: conflicto de clave conserva formulario y clave sin reemplazo automático", async ({ page, request }) => {
  await datosReales(request); await entrar(page); await elegirEnCaja(page)
  await page.getByLabel("Monto", { exact: true }).fill("17.50")
  const claves: (string | undefined)[] = []
  await page.route("**/juntas/1/pagos", route => {
    if (route.request().method() !== "POST") return route.fallback()
    claves.push(route.request().headers()["idempotency-key"])
    return route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "CONFLICT", message: "La clave de idempotencia ya se usó con otros datos" } }) })
  })
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
    await expect(page.getByRole("alert")).toContainText("ya se usó con otros datos")
    await expect(page.getByLabel("Monto", { exact: true })).toHaveValue("17.50")
  }
  expect(claves[0]).toMatch(/^[0-9a-f-]{36}$/)
  expect(claves[1]).toBe(claves[0])
})

test("V15 Caja: rechazo de negocio 409 permite corregir monto sin perder nota ni clave", async ({ page, request }) => {
  await datosReales(request); await entrar(page); await elegirEnCaja(page)
  await page.getByLabel("Monto", { exact: true }).fill("17.50")
  await page.getByLabel("Nota interna (opcional)", { exact: true }).fill("Ajustar después del rechazo")
  const intentos: { clave: string | undefined; cuerpo: { monto: string } }[] = []
  await page.route("**/juntas/1/pagos", route => {
    if (route.request().method() !== "POST") return route.fallback()
    intentos.push({ clave: route.request().headers()["idempotency-key"], cuerpo: route.request().postDataJSON() })
    if (intentos.length === 1) return route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "CONFLICT", message: "El pago sobra frente a la deuda actual" } }) })
    return route.fallback()
  })
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  await expect(page.getByRole("alert")).toContainText("deuda actual")
  await expect(page.getByLabel("Monto", { exact: true })).toBeEnabled()
  await expect(page.getByLabel("Nota interna (opcional)", { exact: true })).toHaveValue("Ajustar después del rechazo")
  await page.getByLabel("Monto", { exact: true }).fill("10.00")
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  await expect(page.getByRole("dialog")).toContainText("10.00")
  expect(intentos.map(i => i.cuerpo.monto)).toEqual(["17.50", "10.00"])
  expect(intentos[1].clave).toBe(intentos[0].clave)
  expect((await db.query("SELECT count(*)::int AS total FROM pagos")).rows).toEqual([{ total: 1 }])
})

test("V29 Cobros informa ruta ausente y permite reintentar sin demostración", async ({ page }) => {
  await entrar(page)
  await page.route("**/juntas/1/cargos?*", route => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "NOT_FOUND", message: "Ruta no encontrada: GET /juntas/1/cargos" } }) }))
  await page.goto("/cobros/cargos?junta=1")
  await expect(page.getByText("los cargos aún no está disponible en el servidor.", { exact: true })).toBeVisible()
  await expect(page.getByText("Datos de demostración", { exact: true })).toHaveCount(0)
  await page.unroute("**/juntas/1/cargos?*")
  await page.getByRole("button", { name: "Volver a intentar", exact: true }).click()
  await expect(page.getByRole("table")).toBeVisible()
})

test("V29 pagos por verificar acepta la consulta de la pantalla", async ({ page }) => {
  await entrar(page)
  await page.goto("/cobros/verificar?junta=1")
  await expect(page.getByText("No hay pagos pendientes de verificar.", { exact: true })).toBeVisible()
})

test('E5 filtros, resumen y paginación de pendientes se resuelven en servidor',async({page,request})=>{
  const datos=await datosReales(request)
  await db.exec("INSERT INTO cuentas_bancarias(junta_id,tipo,banco,numero_cuenta) VALUES(1,'corriente','Prueba','SINTETICA')")
  for(let i=0;i<12;i++){
    const result=await request.post(`${apiBase}/juntas/1/pagos`,{headers:{Authorization:`Bearer ${access}`},data:{conexionId:datos.conexionId,monto:'1.01',metodo:i<10?'deposito':'transferencia',referenciaComprobante:`SERIE-${i}`,fecha:hoy()}})
    expect(result.status(),await result.text()).toBe(201)
  }
  await entrar(page)
  const consultas:string[]=[]
  page.on('request',r=>{if(r.url().includes('/pagos/por-verificar?'))consultas.push(r.url())})
  const respuestas:string[]=[]
  page.on('response',r=>{if(r.ok()&&r.url().includes('/pagos/por-verificar?'))respuestas.push(r.url())})
  await page.goto('/cobros/verificar?junta=1')
  await expect(page.getByRole('row')).toHaveCount(9)
  await expect(page.getByText('12 operaciones en espera',{exact:true})).toBeVisible()
  // StrictMode inicia y aborta una consulta de desarrollo; solo una página llega a completarse.
  expect(respuestas).toHaveLength(1)
  expect(consultas.every(url=>new URL(url).searchParams.get('offset')==='0')).toBe(true)
  expect(new URL(consultas[0]!).searchParams.get('limit')).toBe('8')
  await page.getByRole('button',{name:'Siguiente',exact:true}).click()
  await expect(page.getByRole('row')).toHaveCount(5)
  await expect(page.getByText('12 operaciones en espera',{exact:true})).toBeVisible()
  expect(new URL(consultas.at(-1)!).searchParams.get('offset')).toBe('8')
  await page.getByRole('tab',{name:/^Depósitos/}).click()
  await expect(page.getByText('10 operaciones en espera',{exact:true})).toBeVisible()
  expect(new URL(consultas.at(-1)!).searchParams.get('metodo')).toBe('deposito')
  await page.getByRole('textbox',{name:'Buscar pago',exact:true}).fill('SERIE-9')
  await page.getByLabel('Desde',{exact:true}).fill(hoy());await page.getByLabel('Hasta',{exact:true}).fill(hoy())
  await expect(page.getByRole('row')).toHaveCount(2)
  await expect(page.getByRole('row').nth(1)).toContainText('SERIE-9')
  const query=new URL(consultas.at(-1)!).searchParams
  expect(query.get('q')).toBe('SERIE-9');expect(query.get('desde')).toBe(hoy());expect(query.get('hasta')).toBe(hoy());expect(query.get('offset')).toBe('0')
})

test("V29 Tarifa informa ruta ausente sin demostración", async ({ page }) => {
  await entrar(page)
  await page.route("**/juntas/1/conexiones-tarifa?*", route => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "NOT_FOUND", message: "Ruta no encontrada: GET /juntas/1/conexiones-tarifa" } }) }))
  await page.goto("/tarifas/conexiones?junta=1")
  await expect(page.getByText("la tarifa por conexión aún no está disponible en el servidor.", { exact: true })).toBeVisible()
  await expect(page.getByText("Datos de demostración", { exact: true })).toHaveCount(0)
})

test("V29 cargos reales, pago desde Caja, recibo y excepción de tarifa persistida", async ({ page, request }) => {
  const datos = await datosReales(request)
  await entrar(page)
  await page.goto("/cobros/cargos?junta=1")
  await expect(page.getByRole("row").filter({ hasText: "C-REAL" })).toContainText("150.00")
  await expect(page.getByText("Datos de demostración", { exact: true })).toHaveCount(0)
  await elegirEnCaja(page)
  await page.getByLabel("Monto", { exact: true }).fill("25.00")
  const pagoResponse = page.waitForResponse(r => r.url().endsWith("/juntas/1/pagos") && r.request().method() === "POST")
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  const response = await pagoResponse
  expect(response.status()).toBe(201)
  const pago = await response.json()
  await expect(page.getByRole("dialog")).toContainText(`Recibo ${pago.numeroRecibo}`)
  await expect(page.getByRole("article", { name: "Recibo", exact: true })).toContainText("25.00")
  expect((await db.query("SELECT total::text AS total FROM pagos")).rows).toEqual([{ total: "25.00" }])
  await page.getByRole("button", { name: "Cerrar", exact: true }).click()
  await page.goto("/tarifas/conexiones?junta=1")
  await page.getByRole("row", { name: /C-REAL/ }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Excepción de tarifa", exact: true }).click()
  await page.getByRole("option", { name: "Especial real", exact: true }).click()
  const tarifaResponse = page.waitForResponse(r => r.url().endsWith(`/conexiones/${datos.conexionId}/excepcion-tarifa`) && r.request().method() === "PATCH")
  await dialog.getByRole("button", { name: "Guardar tarifa", exact: true }).click()
  const tarifa = await tarifaResponse
  expect(tarifa.status()).toBe(200)
  expect(tarifa.request().postDataJSON()).toEqual({ tipoTarifaId: datos.excepcionId })
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("row").filter({ hasText: "C-REAL" })).toContainText("75.00")
  // La tarifa se muestra con su nombre, no con su código interno (DEF-016).
  await expect(page.getByRole("row").filter({ hasText: "C-REAL" })).toContainText("Especial real")
  await expect(page.getByRole("row").filter({ hasText: "C-REAL" })).not.toContainText(/EXC/)
  expect((await db.query("SELECT tipo_tarifa_id AS id FROM conexiones WHERE conexion_id=$1", [datos.conexionId])).rows).toEqual([{ id: datos.excepcionId }])
})

test("Fase 5 QA (DEF-016): la tarifa se muestra con su nombre y no con su código en tabla, resumen, ficha, Caja, emisión y reporte", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await page.goto("/tarifas/conexiones?junta=1")
  const fila = page.getByRole("row").filter({ hasText: "C-REAL" })
  await expect(fila).toContainText("General real")
  await expect(fila).not.toContainText(/GEN/)
  const resumen = page.getByRole("complementary", { name: "Resumen tarifario" })
  await expect(resumen).toContainText("General real")
  await expect(resumen).not.toContainText(/GEN/)
  await fila.click()
  await expect(page.getByRole("dialog")).toContainText("General real")
  await expect(page.getByRole("dialog")).not.toContainText(/GEN/)
  await page.keyboard.press("Escape")
  await page.goto("/cobros/emision?junta=1")
  await expect(page.getByRole("row").filter({ hasText: "C-REAL" })).toContainText("General real")
  await expect(page.getByRole("row").filter({ hasText: "C-REAL" })).not.toContainText(/GEN/)
  await elegirEnCaja(page)
  await expect(page.getByRole("dialog")).toContainText("Tarifa General real")
  await expect(page.getByRole("dialog")).not.toContainText(/GEN/)
})

test("M-14 emisión: el selector de períodos incluye diciembre y muestra las mensualidades registradas", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await page.goto("/cobros/emision?junta=1")
  const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
  const anio = hoy().slice(0, 4)
  const mesActual = meses[Number(hoy().slice(5, 7)) - 1]
  await page.getByRole("combobox", { name: "Período a generar", exact: true }).click()
  // Diciembre del año en curso está disponible aunque falten meses para llegar.
  await expect(page.getByRole("option", { name: new RegExp(`^dic ${anio}`) })).toBeVisible()
  // El mes con la mensualidad generada lo dice; los meses sin emitir también.
  await expect(page.getByRole("option", { name: new RegExp(`^${mesActual} ${anio} · 1 emitida`) })).toBeVisible()
  await expect(page.getByRole("option", { name: /sin emitir/ }).first()).toBeVisible()
  await page.getByRole("option", { name: new RegExp(`^dic ${anio}`) }).click()
  await expect(page.getByRole("combobox", { name: "Período a generar", exact: true })).toContainText(`dic ${anio}`)
})

test("M-10 Caja: el DNI de la conexión se muestra enmascarado igual que en Abonados", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await elegirEnCaja(page)
  await expect(page.getByRole("dialog")).toContainText(/DNI \d{4}-••••-•••••/)
  expect(await page.locator("body").innerText()).not.toMatch(/\b\d{13}\b/)
})

test("V15 un 500 al cobrar conserva los datos y permite reintentar", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await elegirEnCaja(page)
  await page.getByLabel("Monto", { exact: true }).fill("17.50")
  await page.getByLabel("Nota interna (opcional)", { exact: true }).fill("Conservar esta nota")
  await page.route("**/juntas/1/pagos", route => route.request().method() === "POST" ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Fallo de prueba al guardar" } }) }) : route.fallback())
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  await expect(page.getByRole("alert")).toContainText("Fallo de prueba al guardar")
  await expect(page.getByLabel("Monto", { exact: true })).toHaveValue("17.50")
  await expect(page.getByLabel("Nota interna (opcional)", { exact: true })).toHaveValue("Conservar esta nota")
  expect((await db.query("SELECT count(*)::int AS total FROM pagos")).rows).toEqual([{ total: 0 }])
  await page.unroute("**/juntas/1/pagos")
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  await expect(page.getByRole("dialog")).toContainText("17.50")
})

test("V15 Tarifa conserva la elección ante 404, 409 y 422 y admite quitarla", async ({ page, request }) => {
  const datos = await datosReales(request)
  await entrar(page)
  await page.goto("/tarifas/conexiones?junta=1")
  await page.getByRole("row", { name: /C-REAL/ }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Excepción de tarifa", exact: true }).click()
  await page.getByRole("option", { name: "Especial real", exact: true }).click()
  const url = `**/juntas/1/conexiones/${datos.conexionId}/excepcion-tarifa`
  for (const status of [404, 409, 422]) {
    await page.route(url, route => route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error: { code: "TEST_ERROR", message: `Causa segura ${status}` } }) }))
    await dialog.getByRole("button", { name: "Guardar tarifa", exact: true }).click()
    await expect(dialog.getByRole("alert")).toContainText(`Causa segura ${status}`)
    await expect(dialog.getByRole("combobox")).toContainText("Especial real")
    await page.unroute(url)
  }
  await dialog.getByRole("button", { name: "Guardar tarifa", exact: true }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole("row", { name: /C-REAL/ }).click()
  await dialog.getByRole("combobox").click()
  // M-15: la opción dice qué tarifa volverá a aplicarse (la del perfil del abonado), antes de confirmar.
  await page.getByRole("option", { name: /^Sin excepción: General real, .*150\.00$/ }).click()
  await expect(dialog.getByRole("status")).toContainText("volverá a la tarifa General real")
  const quitarResponse = page.waitForResponse(r => r.url().endsWith(`/conexiones/${datos.conexionId}/excepcion-tarifa`) && r.request().method() === "PATCH")
  await dialog.getByRole("button", { name: "Guardar tarifa", exact: true }).click()
  expect((await quitarResponse).request().postDataJSON()).toEqual({ tipoTarifaId: null })
  await expect(dialog).toBeHidden()
  await expect(page.getByRole("row").filter({ hasText: "C-REAL" })).toContainText("150.00")
})

test("V29 pagos por verificar filtra también después de los primeros cien", async ({ page, request }) => {
  const datos = await datosReales(request)
  await db.query("INSERT INTO cuentas_bancarias(junta_id,tipo,banco,numero_cuenta) VALUES($1,$2,$3,$4)", [1, "corriente", "Prueba", "SINTETICA"])
  for (let i = 0; i < 101; i++) {
    const response = await request.post(`${apiBase}/juntas/1/pagos`, { headers: { Authorization: `Bearer ${access}` }, data: {
      conexionId: datos.conexionId, monto: "1.00", metodo: "transferencia", fecha: hoy(), referenciaComprobante: `Comprobante ${i}`,
    } })
    expect(response.status(), await response.text()).toBe(201)
  }
  await entrar(page)
  await page.goto("/cobros/verificar?junta=1")
  await expect(page.getByText("101 operaciones en espera", { exact: true })).toBeVisible()
  await page.getByRole("textbox", { name: "Buscar pago", exact: true }).fill("Comprobante 100")
  await expect(page.getByRole("row").filter({ hasText: "Comprobante 100" })).toBeVisible()
})

// Retirado: «V14 cambio de junta» en este módulo. Una cuenta pertenece a una sola junta y el superadmin (el único que cambiaba de junta) ya no entra a los módulos;
// V14 sigue cubierto en las pantallas administrativas (security, bitácora, catálogos).

test("V4 una cuenta sin permisos no entra a Cobros ni Tarifa", async ({ page }) => {
  await entrar(page, "demo.tesorero")
  for (const path of ["/cobros/caja?junta=1", "/tarifas/conexiones?junta=1"]) {
    await page.goto(path)
    await expect(page.getByRole("alert")).toContainText("No tienes permisos")
    await expect(page.getByRole("button", { name: /Registrar pago y emitir recibo|Guardar tarifa/ })).toHaveCount(0)
    await expect(page.getByText("Datos de demostración", { exact: true })).toHaveCount(0)
  }
})

for (const width of [375, 768, 1024, 1440]) {
  for (const mode of ["light", "dark"] as const) {
    test(`revisión visual ${width}px ${mode}`, async ({ page, request }, testInfo) => {
      await datosReales(request)
      await page.setViewportSize({ width, height: 900 })
      await page.addInitScript(({ mode }) => {
        localStorage.setItem("preferencias-diseno", JSON.stringify({ mode, preset: "blue" }))
      }, { mode })
      await entrar(page)
      const dimensiones = []
      for (const path of ["cobros/cargos", "cobros/caja", "cobros/emision", "cobros/verificar", "tarifas/conexiones"]) {
        if (path === "cobros/caja") {
          await elegirEnCaja(page)
          await expect(page.getByRole("dialog")).toBeVisible()
        } else {
          await page.goto(`/${path}?junta=1`)
          await expect(page.getByRole("table")).toBeVisible()
        }
        await expect(page.getByText("Datos de demostración", { exact: true })).toHaveCount(0)
        if (mode === "dark") await expect(page.locator("html")).toHaveClass(/dark/)
        else await expect(page.locator("html")).not.toHaveClass(/dark/)
        const imagePath = testInfo.outputPath(`${path.replace("/", "-")}-${width}-${mode}.png`)
        await page.screenshot({ path: imagePath, fullPage: true, animations: "disabled" })
        await testInfo.attach(path, { path: imagePath, contentType: "image/png" })
        dimensiones.push({ path, ...await page.evaluate(() => ({ ancho: window.innerWidth, contenido: document.documentElement.scrollWidth })) })
      }
      await testInfo.attach("dimensiones", { body: JSON.stringify(dimensiones), contentType: "application/json" })
    })
  }
}

test("T10 el recibo trae la cuenta del cobro y la versión del sistema, sin el nombre de quien lo registró", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await page.goto("/cobros/cargos?junta=1")
  await elegirEnCaja(page)
  await page.getByLabel("Monto", { exact: true }).fill("25.00")
  const pagoResponse = page.waitForResponse(r => r.url().endsWith("/juntas/1/pagos") && r.request().method() === "POST")
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  const pago = await (await pagoResponse).json()
  expect(pago.cuenta).toEqual({ tipo: "caja", alias: "Caja de prueba", banco: null, numeroEnmascarado: null })
  expect(pago.registradoPor).toMatchObject({ primerNombre: expect.any(String), primerApellido: expect.any(String) })
  const recibo = page.getByRole("article", { name: "Recibo", exact: true })
  await expect(recibo).toContainText("Caja de prueba")
  await expect(recibo).not.toContainText(`${pago.registradoPor.primerNombre} ${pago.registradoPor.primerApellido}`)
  await expect(recibo).toContainText(/versión \d+\.\d+\.\d+/)
})

test("T10 el recibo sale sin versión si /health falla, aunque el pago no traiga registradoPor", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await page.route("**/health", route => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }))
  await page.goto("/cobros/cargos?junta=1")
  await elegirEnCaja(page)
  await page.getByLabel("Monto", { exact: true }).fill("25.00")
  await page.route("**/juntas/1/pagos", async route => {
    if (route.request().method() !== "POST") return route.fallback()
    const respuesta = await route.fetch({ url: route.request().url().replace("http://localhost:3101", apiBase) })
    const cuerpo = await respuesta.json()
    await route.fulfill({ response: respuesta, json: { ...cuerpo, registradoPor: null } })
  })
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  const recibo = page.getByRole("article", { name: "Recibo", exact: true })
  await expect(recibo).toContainText("Emitido por Water Seven")
  await expect(recibo).not.toContainText("versión")
})

test("T10 sello en el servidor: se carga, un rechazo del servidor se muestra tal cual y se quita", async ({ page }) => {
  await entrar(page)
  let existe = false
  let rechazar = true
  let subido: { tipo: string | undefined; bytes: number } | null = null
  const datos = () => ({ existe: true, actualizadaEn: "2026-11-22T12:00:00-06:00", ancho: 100, alto: 60, tamanoBytes: 500 })
  const png = await page.evaluate(() => {
    const lienzo = document.createElement("canvas"); lienzo.width = 100; lienzo.height = 60
    const ctx = lienzo.getContext("2d")!; ctx.fillStyle = "#1d4ed8"; ctx.beginPath(); ctx.ellipse(50, 30, 30, 15, 0, 0, Math.PI * 2); ctx.fill()
    return lienzo.toDataURL("image/png").split(",")[1]!
  })
  const bytesPng = Buffer.from(png, "base64")
  await page.route("**/juntas/1/sello-recibo", async route => {
    const metodo = route.request().method()
    if (metodo === "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(existe ? datos() : { existe: false }) })
    if (metodo === "PUT") {
      if (rechazar) return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: { code: "BAD_REQUEST", message: "La imagen tiene fondo (respuesta del servidor)" } }) })
      subido = { tipo: route.request().headers()["content-type"], bytes: route.request().postDataBuffer()?.length ?? 0 }
      existe = true
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(datos()) })
    }
    if (metodo === "DELETE") { existe = false; return route.fulfill({ status: 204 }) }
    return route.fallback()
  })
  await page.route("**/juntas/1/sello-recibo/imagen", route => route.fulfill({ status: 200, contentType: "image/png", body: bytesPng }))
  await page.goto("/cobros/caja?junta=1")
  await page.getByRole("tab", { name: "Recibos emitidos" }).click()
  await page.getByRole("button", { name: "Cargar firma o sello", exact: true }).click()
  const dialogo = page.getByRole("dialog")
  await dialogo.getByLabel("Archivo PNG de la firma o sello").setInputFiles({ name: "sello.png", mimeType: "image/png", buffer: bytesPng })
  await expect(dialogo).toContainText("Imagen válida")
  const zona = dialogo.getByLabel("Archivo PNG de la firma o sello").locator("xpath=following-sibling::div[1]")
  const medidas = await dialogo.boundingBox()
  await dialogo.getByRole("button", { name: "Eliminar imagen" }).click()
  expect((await dialogo.boundingBox())!.height).toBeCloseTo(medidas!.height, 0)
  expect((await zona.boundingBox())!.height).toBeCloseTo(176, 0)
  await expect(dialogo.getByText("Elige un archivo PNG o arrástralo aquí")).toBeVisible()
  await dialogo.getByLabel("Archivo PNG de la firma o sello").setInputFiles({ name: "sello.png", mimeType: "image/png", buffer: bytesPng })
  await expect(dialogo).toContainText("Imagen válida")
  await dialogo.getByRole("button", { name: "Cambiar imagen" }).hover()
  await dialogo.getByRole("button", { name: "Guardar", exact: true }).click()
  await expect(dialogo.getByRole("alert")).toHaveText("La imagen tiene fondo (respuesta del servidor)")
  rechazar = false
  await dialogo.getByRole("button", { name: "Guardar", exact: true }).click()
  await expect(dialogo).toBeHidden()
  expect(subido).toMatchObject({ tipo: "image/png" })
  expect(subido!.bytes).toBeGreaterThan(0)
  await expect(page.getByRole("status").filter({ hasText: "Sello cargado" })).toBeVisible()
  await page.getByRole("button", { name: "Quitar la firma o sello", exact: true }).click()
  await page.getByRole("button", { name: "Quitar", exact: true }).click()
  await expect(page.getByRole("button", { name: "Cargar firma o sello", exact: true })).toBeVisible()
  expect(existe).toBe(false)
})

test("T10 el sello se monta a la izquierda, sobre el valor en letras y el estado, sin cubrir el total, y Compartir ofrece alternativa sin compartir nativo", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  const bytesPng = Buffer.from(await page.evaluate(() => {
    const lienzo = document.createElement("canvas"); lienzo.width = 100; lienzo.height = 60
    const ctx = lienzo.getContext("2d")!; ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(50, 30, 40, 22, 0, 0, Math.PI * 2); ctx.stroke()
    return lienzo.toDataURL("image/png").split(",")[1]!
  }), "base64")
  await page.route("**/juntas/1/sello-recibo", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ existe: true, actualizadaEn: "2026-11-22T12:00:00-06:00", ancho: 100, alto: 60, tamanoBytes: 500 }) }))
  await page.route("**/juntas/1/sello-recibo/imagen", route => route.fulfill({ status: 200, contentType: "image/png", body: bytesPng }))
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
  await page.addInitScript(() => { Object.defineProperty(navigator, "canShare", { value: undefined, configurable: true }) })
  await page.goto("/cobros/cargos?junta=1")
  await elegirEnCaja(page)
  await page.getByLabel("Monto", { exact: true }).fill("25.00")
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  const recibo = page.getByRole("article", { name: "Recibo", exact: true })
  const sello = recibo.getByRole("img", { name: "Firma o sello de la junta" })
  await expect(sello).toBeVisible()
  const caja = (await sello.boundingBox())!
  const total = (await recibo.getByText("Total cobrado", { exact: true }).locator("xpath=..").boundingBox())!
  const letras = (await recibo.getByText(/lempiras con/).boundingBox())!
  const tabla = (await recibo.getByRole("table").boundingBox())!
  const pie = (await recibo.locator("footer").boundingBox())!
  const hoja = (await recibo.boundingBox())!
  // Montado a la izquierda, sobre el valor en letras y el estado; nunca sobre el recuadro del total, que queda a su derecha.
  expect(caja.x + caja.width).toBeLessThanOrEqual(total.x)
  expect(caja.x + caja.width / 2).toBeLessThan(hoja.x + hoja.width / 2)
  expect(caja.y).toBeLessThan(letras.y + letras.height)
  expect(caja.y + caja.height).toBeGreaterThan(letras.y)
  // Sin llegar al texto de la tabla ni al del pie.
  expect(caja.y).toBeGreaterThanOrEqual(tabla.y + tabla.height - 24)
  expect(caja.y + caja.height).toBeLessThanOrEqual(pie.y + 16)
  // Tamaño doble del original (112 px de alto), fuera del flujo, girado 25° y bastante tenue.
  expect(await sello.evaluate((e) => (e as HTMLImageElement).offsetHeight)).toBeGreaterThanOrEqual(110)
  await expect(sello.locator("xpath=..")).toHaveCSS("position", "absolute")
  await expect(sello).toHaveCSS("rotate", "25deg")
  await expect(sello).toHaveCSS("opacity", "0.3")
  // El recibo es blanco con tinta oscura aunque el tema sea oscuro.
  await page.evaluate(() => document.documentElement.classList.add("dark"))
  await expect(recibo).toHaveCSS("background-color", /^(rgb\(255, 255, 255\)|oklch\(1 0 0\))$/)
  await expect(recibo.getByRole("heading", { level: 3 })).toHaveCSS("color", /^(rgb\(10, 10, 10\)|oklch\(0\.145 0 0\))$/)
  await page.getByRole("button", { name: "Compartir", exact: true }).click()
  const compartir = page.getByRole("dialog", { name: "Compartir recibo" })
  await expect(compartir.getByRole("button", { name: "WhatsApp" })).toBeVisible()
  await expect(compartir.getByRole("button", { name: "Correo" })).toBeVisible()
  await expect(compartir.getByRole("button", { name: "Telegram" })).toBeVisible()
  await expect(compartir.getByRole("button", { name: "Gmail" })).toBeVisible()
  await expect(compartir.getByRole("button", { name: "Mensajes" })).toHaveCount(0)
  await expect(compartir.getByRole("button", { name: "Copiar solo la imagen" })).toBeVisible()
  const popup = page.waitForEvent("popup")
  await compartir.getByRole("button", { name: "WhatsApp" }).click()
  // La ventana se abre en el clic y navega cuando termina la copia de la imagen.
  await (await popup).waitForURL(/whatsapp\.com|wa\.me/, { waitUntil: "commit" })
  // Antes de abrir la app se copió la imagen del recibo, y el aviso se ve por encima del diálogo.
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Imagen copiada" })).toBeVisible()
  await expect(page.locator("[data-sonner-toaster]").first()).toHaveCSS("z-index", "999999999")
  expect(await page.evaluate(async () => (await navigator.clipboard.read())[0]!.types)).toContain("image/png")
})

test("T10 con compartir nativo el botón abre la hoja del sistema con la imagen adjunta, sin diálogo", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await page.addInitScript(() => {
    const w = window as unknown as { __compartido?: { archivos: number; nombre?: string; tipo?: string; titulo?: string } }
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true })
    Object.defineProperty(navigator, "share", { value: async (d: ShareData) => { w.__compartido = { archivos: d.files?.length ?? 0, nombre: d.files?.[0]?.name, tipo: d.files?.[0]?.type, titulo: d.title } }, configurable: true })
  })
  await page.goto("/cobros/cargos?junta=1")
  await elegirEnCaja(page)
  await page.getByLabel("Monto", { exact: true }).fill("25.00")
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  await expect(page.getByRole("article", { name: "Recibo", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Compartir", exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __compartido?: unknown }).__compartido)).toMatchObject({ archivos: 1, tipo: "image/png", nombre: expect.stringMatching(/^recibo-SIS-\d+\.png$/) })
  await expect(page.getByRole("dialog", { name: "Compartir recibo" })).toHaveCount(0)
})

test("Fase 6 QA (M-22, M-23, M-32): Caja abre el cobro de una sola coincidencia, vuelve a la ficha y los ⋮ se leen bien", async ({ page, request }) => {
  const datos = await datosReales(request)
  await entrar(page)
  // M-22: con ?q= que coincide con una sola conexión, el cobro se abre solo.
  await page.goto("/cobros/caja?junta=1&q=C-REAL")
  await expect(page.getByRole("dialog")).toContainText("Cobro a Real Abonado")
  await expect(page.getByLabel("Monto", { exact: true })).not.toHaveValue("")
  // Sin coincidencia única no se abre nada por su cuenta.
  await page.goto("/cobros/caja?junta=1&q=sin-coincidencia-alguna")
  await expect(page.getByText("Ninguna conexión coincide con la búsqueda.")).toBeVisible()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  // M-23: tras cobrar, el recibo ofrece volver a la ficha de la conexión.
  await page.goto("/cobros/caja?junta=1&q=C-REAL")
  await expect(page.getByLabel("Monto", { exact: true })).not.toHaveValue("")
  await page.getByLabel("Monto", { exact: true }).fill("10.00")
  const pagado = page.waitForResponse(r => r.url().endsWith("/juntas/1/pagos") && r.request().method() === "POST")
  await page.getByRole("button", { name: /Registrar pago y emitir recibo/ }).click()
  expect((await pagado).status()).toBe(201)
  const volver = page.getByRole("link", { name: "Volver a la ficha de la conexión C-REAL" })
  await expect(volver).toBeVisible()
  await volver.click()
  await expect(page).toHaveURL(new RegExp("/abonados/conexiones/C-REAL"))
  // M-32: el ⋮ de un recibo se anuncia «Acciones del recibo…», no «Acciones de el recibo…».
  await page.goto("/cobros/caja?junta=1")
  await page.getByRole("tab", { name: /Recibos/ }).click()
  await expect(page.getByRole("button", { name: /^Acciones del recibo / }).first()).toBeVisible()
  await expect(page.getByRole("button", { name: /^Acciones de el / })).toHaveCount(0)
  expect(datos.conexionId).toBeGreaterThan(0)
})

test("Fase 6 QA (M-31): la fila enfocada con el teclado lleva un contorno visible de 2 px", async ({ page, request }) => {
  await datosReales(request)
  await entrar(page)
  await page.goto("/cobros/cargos?junta=1")
  const fila = page.getByRole("row").filter({ hasText: "C-REAL" })
  await expect(fila).toBeVisible()
  // El teclado activa :focus-visible: se enfoca la fila con Tab desde el campo de búsqueda anterior.
  await page.getByRole("textbox").first().focus()
  for (let i = 0; i < 40 && !(await fila.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab")
  await expect(fila).toBeFocused()
  await expect(fila).toHaveCSS("outline-style", "solid")
  await expect(fila).toHaveCSS("outline-width", "2px")
})
