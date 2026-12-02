import { test, expect, type Page } from "@playwright/test"
import { createRequire } from "node:module"
import { demoPassword, irA, reiniciarDatos } from "./fixtures"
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
  await page.route("http://localhost:3101/**", route => route.continue({ url: route.request().url().replace("http://localhost:3101", apiBase) }))
})

async function entrar(page: Page, user = "demo.admin_a") {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill(user)
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await page.goto("/dashboard?junta=1")
}

async function sembrar() {
  const a = await seedConexion(db, { juntaId: 1, codigo: "DASH-1", mesesVencidos: 3, nombre: "Ana Dashboard" })
  const b = await seedConexion(db, { juntaId: 1, codigo: "DASH-2", mesesVencidos: 4, nombre: "Beto Dashboard" })
  await db.query("UPDATE conexiones SET estado='suspendida' WHERE conexion_id=$1", [b.conexionId])
  const calle = (await db.query<{ id: number }>("INSERT INTO calles(sector_id,nombre) VALUES($1,'Calle Dashboard') RETURNING calle_id AS id", [a.sectorId])).rows[0]!
  await db.query("UPDATE conexiones SET calle_id=$2 WHERE conexion_id=$1", [a.conexionId, calle.id])
  const c = await seedConexion(db, { juntaId: 1, codigo: "DASH-3", mesesVencidos: 0 })
  // Pagos reales y cuadrados; pendiente sí cuenta, rechazado y anulado no cuentan.
  for (const [dia, monto, estado] of [[1, "110.10", "no_requerida"], [2, "30.25", "pendiente"], [2, "888.00", "rechazado"], [2, "999.00", "anulado"]]) {
    await db.exec("BEGIN")
    const cargo = (await db.query<{ id: number }>(`INSERT INTO cargos(junta_id,conexion_id,tipo,monto,fecha_emision,fecha_vencimiento,usuario_id)
      VALUES(1,$1,'multa',$2::numeric,fn_hoy(),fn_hoy()+30,2) RETURNING cargo_id AS id`, [c.conexionId, monto])).rows[0]!
    const pago = (await db.query<{ id: number }>(`INSERT INTO pagos(conexion_id,numero_recibo,fecha_pago,total,metodo,referencia_comprobante,usuario_id,estado_verificacion)
      VALUES($1,$2,date_trunc('month',fn_hoy())::date+$3::int-1,$4::numeric,'transferencia','REF',2,$5) RETURNING pago_id AS id`,
      [c.conexionId, `D-${monto}`, dia, monto, estado === "anulado" || estado === "rechazado" ? "pendiente" : estado])).rows[0]!
    await db.query("INSERT INTO pago_detalle(pago_id,conexion_id,cargo_id,monto_aplicado) VALUES($1,$2,$3,$4::numeric)", [pago.id, c.conexionId, cargo.id, monto])
    await db.exec("COMMIT")
    if (estado === "rechazado") await db.query("UPDATE pagos SET estado_verificacion='rechazado',verificado_por=2,verificado_en=now() WHERE pago_id=$1", [pago.id])
    if (estado === "anulado") await db.query("UPDATE pagos SET estado='anulado',anulado_por=2,anulado_en=now(),motivo_anulacion='Prueba' WHERE pago_id=$1", [pago.id])
  }
}

test("Dashboard: cifras y gráfico reales, traducciones y acceso a suspensión en Abonados", async ({ page }) => {
  await sembrar()
  await entrar(page)
  const cifra = (nombre: string) => page.getByRole("group", { name: nombre, exact: true }).locator("p").nth(1)
  await expect(page.locator('[data-slot="card"]')).toHaveCount(0)
  // El Dashboard se abre desde el menú lateral y queda marcado como la pantalla actual.
  await expect(page.getByRole("link", { name: "Dashboard", exact: true })).toHaveAttribute("aria-current", "page")
  await expect(cifra("Abonados")).toHaveText("3")
  await expect(cifra("Conexiones morosas")).toHaveText("2")
  await expect(cifra("Deben suspenderse")).toHaveText("1")
  await expect(cifra("Deuda en mensualidades")).toContainText("700.00")
  await expect(page.getByRole("row").filter({ hasText: "DASH-2" })).toContainText("Suspendida")
  await expect(page.getByRole("row").filter({ hasText: "DASH-2" })).toContainText("Ya suspendida")
  await expect(page.getByRole("row").filter({ hasText: "DASH-2" }).getByRole("cell").nth(2)).toHaveText("—")
  const fila = page.getByRole("row").filter({ hasText: "DASH-1" })
  await expect(fila).toContainText("Calle Dashboard")
  await expect(fila).toContainText("Activa")
  await expect(fila).toContainText("Debe suspenderse")
  await expect(page.getByText(/Pagos registrados \(incluye pendientes de verificar\)/)).toBeVisible()
  const grafico = page.locator('[data-slot="chart"]')
  await expect(grafico.locator(".recharts-area-curve")).toBeVisible()
  // El eje puede omitir etiquetas por espacio; recorrer los puntos por teclado
  // comprueba los datos trazados y su tooltip sin depender de esa presentación.
  const lienzo = grafico.getByRole("application")
  await lienzo.focus()
  for (const [indice, total] of [[0, "110.10"], [1, "30.25"]] as const) {
    if (indice > 0) await lienzo.press("ArrowRight")
    await expect(grafico.locator(".recharts-tooltip-wrapper")).toContainText(total)
    await expect(grafico.locator(".recharts-tooltip-wrapper")).not.toContainText("888.00")
    await expect(grafico.locator(".recharts-tooltip-wrapper")).not.toContainText("999.00")
  }
  await fila.getByRole("button", { name: "Suspender", exact: true }).click()
  await expect(page).toHaveURL(/\/abonados\?mora=suspender&junta=1/)
  await page.getByRole("button", { name: "Acciones de la conexión DASH-1", exact: true }).click(); await page.getByRole("menuitem", { name: "Suspender conexión", exact: true }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
})


test("Dashboard: pendientes de hoy con su enlace y las cifras llevan a Abonados", async ({ page }) => {
  await sembrar()
  await entrar(page)
  const pendientes = page.getByRole("region", { name: "Pendientes de hoy" })
  await expect(pendientes).toContainText("1 pago por verificar")
  await expect(pendientes.getByRole("link", { name: /Verificar pagos/ })).toHaveAttribute("href", /\/cobros\/verificar/)
  await expect(pendientes).toContainText("1 conexión a suspender por mora")
  await expect(pendientes.getByRole("link", { name: /Ver en Abonados/ })).toHaveAttribute("href", /\/abonados\?mora=suspender/)
  await expect(pendientes.getByRole("link", { name: /Generar mensualidades|Asignar tarifa/ }).first()).toBeVisible()
  await expect(pendientes).toContainText("No hay reclamos abiertos")
  await page.getByRole("group", { name: "Conexiones morosas", exact: true }).getByRole("link").click()
  await expect(page).toHaveURL(/\/abonados\?mora=mora/)
  await expect(page.getByRole("row").filter({ hasText: "DASH-1" })).toBeVisible()
})

test("M-01 menú y títulos: nombres comprensibles (Generar mensualidades, Cierre de cuentas, Destino contable)", async ({ page }) => {
  await sembrar()
  await entrar(page, "demo.admin_a")
  await irA(page, "Cobros", "Generar mensualidades")
  await expect(page.getByRole("heading", { level: 1, name: "Generar mensualidades", exact: true })).toBeVisible()
  await expect(page.getByText("Cobros · Generar mensualidades", { exact: true })).toBeVisible()
  await irA(page, "Finanzas", "Cierre de cuentas")
  await expect(page.getByRole("heading", { level: 1, name: "Cierre de cuentas", exact: true })).toBeVisible()
  await irA(page, "Finanzas", "Categorías y destino contable")
  await expect(page.getByRole("heading", { level: 1, name: "Categorías y destino contable", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Destino de los cargos", exact: true }).click()
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Destino contable de los cargos", exact: true })).toBeVisible()
  // Los nombres técnicos anteriores ya no aparecen en el menú.
  for (const viejo of ["Emisión masiva", "Saldos de corte", "Categorías y mapeo"]) await expect(page.getByRole("link", { name: viejo, exact: true })).toHaveCount(0)
})

test("Dashboard: el selector de mes cambia solo los pagos y pide ?mes= al servidor", async ({ page }) => {
  await sembrar()
  await entrar(page)
  await expect(page.getByRole("group", { name: "Abonados", exact: true })).toContainText("3")
  const consulta = page.waitForResponse(r => /\/dashboard\?/.test(r.url()) && /^\d{4}-\d{2}$/.test(new URL(r.url()).searchParams.get("mes") ?? ""))
  await page.getByRole("combobox", { name: "Mes de los pagos" }).click()
  await page.getByRole("option").nth(1).click()
  expect((await consulta).status()).toBe(200)
  await expect(page.getByText("Sin pagos registrados", { exact: true })).toBeVisible()
  await expect(page.getByRole("group", { name: "Abonados", exact: true })).toContainText("3")
})

test("V4 Dashboard: sin cobros.ver muestra aviso y hace cero peticiones", async ({ page }) => {
  const peticiones: string[] = []
  page.on("request", r => { if (r.resourceType() !== "document" && /\/juntas\/\d+\/dashboard/.test(r.url())) peticiones.push(r.url()) })
  await entrar(page, "demo.tesorero")
  await expect(page.getByText("Tu rol aún no tiene módulos con resumen")).toBeVisible()
  expect(peticiones).toEqual([])
  await expect(page.locator('[data-slot="chart"]')).toHaveCount(0)
})

test("Dashboard: fallo recuperable y vacío real sin cifras ficticias", async ({ page }) => {
  const patron = "**/juntas/1/dashboard**"
  await page.route(patron, route => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Dashboard temporalmente no disponible" } }) }))
  await entrar(page)
  await expect(page.getByRole("alert")).toContainText("Dashboard temporalmente no disponible")
  await expect(page.getByRole("group", { name: "Abonados", exact: true })).toHaveCount(0)
  await page.unroute(patron)
  const respuesta = page.waitForResponse(r => /\/juntas\/1\/dashboard/.test(r.url()))
  await page.getByRole("button", { name: "Reintentar", exact: true }).click()
  expect((await respuesta).status()).toBe(200)
  await expect(page.getByText("Sin pagos registrados", { exact: true })).toBeVisible()
  await expect(page.getByText("Sin conexiones morosas", { exact: true })).toBeVisible()
  await expect(page.getByRole("group", { name: "Abonados", exact: true }).locator("p").nth(1)).toHaveText("0")
  await expect(page.getByRole("button", { name: "Suspender", exact: true })).toHaveCount(0)
})

test("Dashboard: cobros.ver sin cobros.suspender no ofrece suspender", async ({ page }) => {
  await sembrar()
  // Se cambia el rol antes del login, sin invalidar una sesión de navegador.
  await db.exec("DELETE FROM roles_permisos WHERE rol_id=2 AND permiso_id=(SELECT permiso_id FROM permisos WHERE codigo='cobros.suspender')")
  await entrar(page)
  await expect(page.getByText("DASH-1", { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Suspender", exact: true })).toHaveCount(0)
})

/** Módulos con video publicado entre los que recorre la prueba (los 23 del manual de usuario; sectores y calles comparten el suyo). Solo «Resumen de la junta» no tiene. */
const CON_VIDEO = new Set(["Abonados", "Conexiones", "Caja", "Cuentas y fondos", "Cierre de cuentas", "Conciliación", "Sectores", "Tarifas", "Bitácora", "Miembros de la junta", "Roles y permisos"])

test("Tutorial: cada módulo principal tiene un botón «?» junto a su título que abre el modal y devuelve el foco", async ({ page }) => {
  // El reproductor de YouTube no se carga en la prueba: solo se comprueba qué se incrusta.
  await page.route(/youtube-nocookie\.com|ytimg\.com/, (route) => route.abort())
  await entrar(page)
  const modulos: [string, string, string][] = [
    ["/dashboard", "Resumen de la junta", "Resumen de la junta"],
    ["/abonados", "Abonados", "Abonados"],
    ["/conexiones", "Conexiones", "Conexiones"],
    ["/cobros/caja", "Caja", "Caja"],
    ["/finanzas/cuentas", "Cuentas y fondos", "Cuentas y fondos"],
    ["/finanzas/saldos", "Cierre de cuentas", "Cierre de cuentas"],
    ["/finanzas/conciliacion", "Conciliación", "Conciliación"],
    ["/catalogos", "Sectores", "Sectores"],
    ["/catalogos/tarifas", "Tarifas", "Tarifas"],
    ["/bitacora", "Bitácora", "Bitácora"],
    ["/usuarios", "Miembros de la junta", "Miembros de la junta"],
    ["/roles-y-permisos", "Roles y permisos", "Roles y permisos"],
  ]
  for (const [ruta, titulo, nombre] of modulos) {
    await page.goto(`${ruta}?junta=1`)
    // Algunas pantallas repiten el título en la barra superior: el que importa es el del contenido (el último).
    const encabezado = page.getByRole("heading", { level: 1, name: titulo, exact: true }).last()
    await expect(encabezado).toBeVisible()
    const boton = page.getByRole("button", { name: `Ver el tutorial de ${nombre}`, exact: true })
    await expect(boton).toBeVisible()
    // Al lado del título: en la misma línea y pegado a él.
    const t = (await encabezado.boundingBox())!, c = (await boton.boundingBox())!
    expect(Math.abs((t.y + t.height / 2) - (c.y + c.height / 2))).toBeLessThan(20)
    expect(c.x - (t.x + t.width)).toBeLessThan(24)
    await boton.click()
    const modal = page.getByRole("dialog", { name: `Tutorial: ${nombre}` })
    await expect(modal).toBeVisible()
    if (CON_VIDEO.has(nombre)) {
      // Módulos del manual de usuario: el modal incrusta el video de YouTube (dominio sin cookies).
      await expect(modal.locator("iframe")).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\/[\w-]{11}/)
      await expect(modal.getByRole("status")).toHaveCount(0)
    } else {
      await expect(modal.getByRole("status")).toContainText("aún no está disponible")
    }
    await page.keyboard.press("Escape")
    await expect(modal).toBeHidden()
    await expect(boton).toBeFocused()
  }
})

test("Tutorial: los 23 videos del manual están publicados con un identificador válido y solo tres módulos siguen sin video", async ({ page }) => {
  await entrar(page)
  const { conVideo, sinVideo, invalidos } = await page.evaluate(async () => {
    const { TUTORIALES, idDeYoutube } = await import("/src/lib/tutoriales.ts")
    const entradas = Object.entries(TUTORIALES) as [string, { video: string | null }][]
    return {
      conVideo: entradas.filter(([, t]) => t.video !== null).map(([k]) => k).sort(),
      sinVideo: entradas.filter(([, t]) => t.video === null).map(([k]) => k).sort(),
      invalidos: entradas.filter(([, t]) => t.video !== null && idDeYoutube(t.video) === null).map(([k]) => k),
    }
  })
  expect(invalidos).toEqual([])
  expect(sinVideo).toEqual(["cuentas-plataforma", "dashboard", "solicitudes-registro"])
  // 23 filas del manual; sectores y calles comparten un mismo video, así que son 24 módulos con video.
  expect(conVideo).toHaveLength(24)
})

test("Tutorial: el enlace de YouTube se reconoce en todos sus formatos y solo se aceptan identificadores válidos", async ({ page }) => {
  await entrar(page)
  const ids = await page.evaluate(async () => {
    const { idDeYoutube } = await import("/src/lib/tutoriales.ts")
    return [
      "9CJLtzzUphU", "https://www.youtube.com/watch?v=9CJLtzzUphU&t=3s", "https://youtu.be/9CJLtzzUphU?si=x",
      "https://www.youtube.com/embed/9CJLtzzUphU", "https://www.youtube-nocookie.com/embed/9CJLtzzUphU", "https://www.youtube.com/shorts/9CJLtzzUphU",
      "https://otro-sitio.com/watch?v=9CJLtzzUphU", "javascript:alert(1)", "corto", "", null,
    ].map((v) => idDeYoutube(v as string | null))
  })
  expect(ids).toEqual(["9CJLtzzUphU", "9CJLtzzUphU", "9CJLtzzUphU", "9CJLtzzUphU", "9CJLtzzUphU", "9CJLtzzUphU", null, null, null, null, null])
})

test("Landing: el navbar recuerda la sesión y ofrece entrar al panel; sin sesión ofrece iniciar sesión", async ({ page }) => {
  const navbar = page.getByRole("navigation", { name: "Principal" })
  // Sin sesión.
  await page.goto("/")
  await expect(navbar.getByRole("link", { name: "Iniciar sesión", exact: true })).toBeVisible()
  await expect(navbar.getByRole("link", { name: "Crear cuenta", exact: true })).toBeVisible()
  await expect(navbar.getByRole("link", { name: "Ingresar al panel", exact: true })).toHaveCount(0)
  // Con sesión: se abre una sesión y se vuelve a la página de inicio recargándola (la cookie restaura la sesión).
  await entrar(page)
  await page.goto("/")
  await expect(navbar.getByRole("link", { name: "Ingresar al panel", exact: true })).toBeVisible()
  await expect(navbar.getByText("Sesión de demo.admin_a")).toBeVisible()
  await expect(navbar.getByRole("link", { name: "Iniciar sesión", exact: true })).toHaveCount(0)
  await expect(navbar.getByRole("link", { name: "Crear cuenta", exact: true })).toHaveCount(0)
  await navbar.getByRole("link", { name: "Ingresar al panel", exact: true }).click()
  await expect(page).toHaveURL(/\/juntas$/)
})

/** Permisos del rol «Tesorero demo» de la junta A (el sembrado no le da ninguno): se fijan por la API con el superadministrador. */
async function permisosDelTesorero(permisos: string[]) {
  const root = (await app.inject({ method: "POST", url: "/auth/login", payload: { login: "demo.root", password: await demoPassword() } })).json().accessToken as string
  const rolId = (await db.query<{ rol_id: number }>("SELECT rol_id FROM roles WHERE codigo = 'tesorero_j1'")).rows[0]!.rol_id
  const r = await app.inject({ method: "PUT", url: `/roles/${rolId}/permisos`, headers: { authorization: `Bearer ${root}` }, payload: { permisos } })
  expect(r.statusCode, r.body).toBe(200)
}

test("Dashboard dinámico: sin permisos de módulos dice por qué está vacío y no consulta nada", async ({ page }) => {
  const consultas: string[] = []
  page.on("request", (r) => { if (/\/juntas\/\d+\//.test(r.url()) && !r.url().includes("/configuracion")) consultas.push(new URL(r.url()).pathname) })
  await entrar(page, "demo.tesorero")
  await page.goto("/dashboard?junta=1")
  await expect(page.getByRole("heading", { name: "Tu rol aún no tiene módulos con resumen" })).toBeVisible()
  await expect(page.getByRole("region", { name: "Reclamos" })).toHaveCount(0)
  await expect(page.getByRole("region", { name: "Finanzas" })).toHaveCount(0)
  await expect(page.getByRole("region", { name: "Accesos rápidos" })).toHaveCount(0)
  expect(consultas.filter((c) => !/\/juntas\/\d+\/?$/.test(c))).toEqual([])
})

test("Dashboard dinámico: cada bloque aparece solo con el permiso de su módulo y los accesos siguen a los permisos", async ({ page }) => {
  await permisosDelTesorero(["reclamos.ver", "finanzas.ver"])
  const consultas: string[] = []
  page.on("request", (r) => { if (/\/juntas\/\d+\//.test(r.url())) consultas.push(new URL(r.url()).pathname) })
  await entrar(page, "demo.tesorero")
  await page.goto("/dashboard?junta=1")
  await expect(page.getByRole("region", { name: "Reclamos" })).toBeVisible()
  await expect(page.getByRole("region", { name: "Finanzas" })).toBeVisible()
  await expect(page.getByRole("region", { name: "Abonados y conexiones" })).toHaveCount(0)
  await expect(page.getByRole("region", { name: "Actividad reciente" })).toHaveCount(0)
  await expect(page.getByRole("group", { name: "Conexiones morosas" })).toHaveCount(0)
  const accesos = page.getByRole("region", { name: "Accesos rápidos" })
  await expect(accesos.getByRole("link", { name: "Reclamos", exact: true })).toBeVisible()
  await expect(accesos.getByRole("link", { name: "Conciliación", exact: true })).toBeVisible()
  await expect(accesos.getByRole("link", { name: "Caja", exact: true })).toHaveCount(0)
  await expect(accesos.getByRole("link", { name: "Bitácora", exact: true })).toHaveCount(0)
  // Sin el permiso de un módulo, ni siquiera se pide su información.
  expect(consultas.some((c) => /\/(dashboard|abonados|conexiones|bitacora|cargos|pagos)(\/|$)/.test(c))).toBe(false)
  expect(consultas.some((c) => c.endsWith("/reclamos"))).toBe(true)
  expect(consultas.some((c) => c.endsWith("/cuentas-bancarias"))).toBe(true)
})

test("Dashboard dinámico: el administrador ve los bloques de todos sus módulos", async ({ page }) => {
  await entrar(page)
  await page.goto("/dashboard?junta=1")
  for (const bloque of ["Abonados y conexiones", "Reclamos", "Finanzas", "Actividad reciente", "Accesos rápidos"]) await expect(page.getByRole("region", { name: bloque })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Tu rol aún no tiene módulos con resumen" })).toHaveCount(0)
})

test("Superadmin: entra a las juntas y ve su parte administrativa, pero el dashboard y los módulos quedan cerrados por todas las rutas", async ({ page }) => {
  // Recorre dos veces unas 18 direcciones con carga completa de la página: necesita más margen que el de una prueba corriente.
  test.setTimeout(240_000)
  const consultas: string[] = []
  page.on("request", (r) => { if (/\/juntas\/\d+\//.test(r.url())) consultas.push(new URL(r.url()).pathname) })
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill("demo.root")
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await expect(page).toHaveURL(/\/juntas$/)
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  // Entra por la parte administrativa (nunca por el dashboard).
  await expect(page).toHaveURL(/\/usuarios/)
  const menu = page.locator('[data-sidebar="sidebar"]').first()
  for (const [grupo, enlace] of [["Usuarios", "Miembros de la junta"], ["Usuarios", "Invitaciones"], ["Usuarios", "Roles y permisos"], [null, "Configuración de la junta"], [null, "Bitácora"]] as const) {
    await irA(page, grupo, enlace)
    await expect(page.getByRole("heading", { level: 1 }).last()).toBeVisible()
  }
  // El menú no ofrece el dashboard ni los módulos operativos.
  for (const nombre of ["Dashboard", "Abonados y conexiones", "Catálogos", "Tarifa por conexión", "Cobros", "Finanzas"]) {
    await expect(menu.getByRole("link", { name: nombre, exact: true })).toHaveCount(0)
    await expect(menu.getByRole("button", { name: nombre, exact: true })).toHaveCount(0)
  }
  await expect(menu.getByText("Módulos", { exact: true })).toHaveCount(0)
  // Escribir la dirección de cualquier pantalla de esas secciones lo devuelve a «Mis juntas», con o sin ?junta=.
  const cerradas = ["/dashboard", "/catalogos", "/catalogos/calles", "/catalogos/tipos", "/catalogos/tarifas", "/abonados", "/conexiones", "/reclamos", "/suspensiones", "/cobros/caja", "/cobros/cargos", "/cobros/emision", "/cobros/verificar",
    "/tarifas/conexiones", "/finanzas/cuentas", "/finanzas/cuentas/1", "/finanzas/saldos", "/finanzas/categorias", "/finanzas/conciliacion", "/finanzas/conciliacion/nueva", "/finanzas/informes",
    "/abonados/conexiones/C-001"]
  consultas.length = 0
  for (const ruta of cerradas) {
    for (const sufijo of ["", "?junta=1"]) {
      await page.goto(`${ruta}${sufijo}`)
      await expect(page, ruta).toHaveURL(/\/juntas(\?|$)/)
      await expect(page.getByRole("heading", { name: "Mis juntas" })).toBeVisible()
    }
  }
  // Ni una petición a los datos de esos módulos.
  expect(consultas.filter((c) => /\/juntas\/\d+\/(dashboard|abonados|conexiones|conexiones-tarifa|reclamos|cargos|pagos|mensualidades|morosos|suspensiones|movimientos|cuentas-bancarias|saldos-bancarios|conciliaciones|informes|categorias-financieras|cobros)/.test(c))).toEqual([])
  // La parte administrativa de la junta sigue abierta por dirección directa.
  for (const [ruta, titulo] of [["/usuarios/invitaciones", ""], ["/bitacora", "Bitácora"], ["/configuracion", "Configuración de la junta"]] as const) {
    await page.goto(`${ruta}?junta=1`)
    await expect(page, ruta).not.toHaveURL(/\/juntas(\?|$)/)
    // Invitaciones reemplaza el título por su propio encabezado: basta con que la pantalla se vea y no devuelva a «Mis juntas».
    await expect(titulo ? page.getByRole("heading", { level: 1, name: titulo }).last() : page.getByRole("heading", { name: /nvitaci/ }).first()).toBeVisible()
  }
})

test("Menú lateral: el buscador encuentra opciones y subopciones sin distinguir mayúsculas ni acentos, y respeta los permisos", async ({ page }) => {
  await entrar(page)
  await page.goto("/dashboard?junta=1")
  const menu = page.locator('[data-sidebar="sidebar"]').first()
  const buscador = page.getByRole("searchbox", { name: "Buscar en el menú" })
  // Subopción dentro de un módulo cerrado: aparece desplegada y el resto del menú se oculta.
  await buscador.fill("TIPOS")
  await expect(menu.getByRole("link", { name: "Tipos de tarifa", exact: true })).toBeVisible()
  await expect(menu.getByRole("button", { name: "Catálogos", exact: true })).toHaveAttribute("aria-expanded", "true")
  await expect(menu.getByRole("link", { name: "Dashboard", exact: true })).toHaveCount(0)
  await expect(menu.getByRole("link", { name: "Sectores", exact: true })).toHaveCount(0)
  // Sin acentos y por el nombre de un módulo: muestra todas sus pantallas.
  await buscador.fill("bitacora")
  await expect(menu.getByRole("link", { name: "Bitácora", exact: true })).toBeVisible()
  await buscador.fill("finanzas")
  for (const enlace of ["Cuentas", "Cierre de cuentas", "Conciliación", "Informes"]) await expect(menu.getByRole("link", { name: enlace, exact: true })).toBeVisible()
  // Varias coincidencias de grupos distintos.
  await buscador.fill("tarifa")
  for (const enlace of ["Tarifa por conexión", "Tipos de tarifa", "Tarifas"]) await expect(menu.getByRole("link", { name: enlace, exact: true })).toBeVisible()
  // Sin coincidencias.
  await buscador.fill("zzzz")
  await expect(menu.getByRole("status")).toContainText("Ninguna opción coincide con «zzzz»")
  // Escape limpia y devuelve el menú completo.
  await buscador.press("Escape")
  await expect(buscador).toHaveValue("")
  await expect(menu.getByRole("link", { name: "Dashboard", exact: true })).toBeVisible()
  // Enter abre la primera coincidencia y la búsqueda se limpia al llegar.
  await buscador.fill("reclamos")
  await buscador.press("Enter")
  await expect(page).toHaveURL(/\/reclamos/)
  await expect(buscador).toHaveValue("")
})

test("Menú lateral: el buscador no revela pantallas para las que la cuenta no tiene permiso", async ({ page }) => {
  await permisosDelTesorero(["reclamos.ver"])
  await entrar(page, "demo.tesorero")
  await page.goto("/dashboard?junta=1")
  const menu = page.locator('[data-sidebar="sidebar"]').first()
  const buscador = page.getByRole("searchbox", { name: "Buscar en el menú" })
  await buscador.fill("reclamos")
  await expect(menu.getByRole("link", { name: "Reclamos", exact: true })).toBeVisible()
  for (const texto of ["caja", "bitacora", "finanzas", "usuarios"]) {
    await buscador.fill(texto)
    await expect(menu.getByRole("status")).toContainText("Ninguna opción coincide")
  }
})

test("Menú: Catálogos vive dentro de Módulos, no de Administración", async ({ page }) => {
  await entrar(page)
  await page.goto("/dashboard?junta=1")
  const grupo = (nombre: string) => page.locator('[data-sidebar="group"]').filter({ has: page.getByText(nombre, { exact: true }) })
  await expect(grupo("Módulos").getByRole("button", { name: "Catálogos", exact: true })).toBeVisible()
  await expect(grupo("Administración").getByRole("button", { name: "Catálogos", exact: true })).toHaveCount(0)
})

test("Calendario retirado: ya no está en el menú, ni en la búsqueda, ni en el dashboard, y su dirección vieja lleva al inicio", async ({ page }) => {
  await entrar(page)
  await page.goto("/dashboard?junta=1")
  const menu = page.locator('[data-sidebar="sidebar"]').first()
  await expect(menu.getByRole("link", { name: "Calendario", exact: true })).toHaveCount(0)
  await expect(page.getByRole("region", { name: "Accesos rápidos" }).getByRole("link", { name: "Calendario" })).toHaveCount(0)
  await page.getByRole("searchbox", { name: "Buscar en el menú" }).fill("calendario")
  await expect(menu.getByRole("status")).toContainText("Ninguna opción coincide")
  await page.goto("/calendario?junta=1")
  await expect(page).toHaveURL(/\/dashboard/)
  // La configuración de la junta ya no manda al Calendario.
  await page.goto("/configuracion?junta=1")
  await expect(page.getByRole("heading", { level: 1, name: "Configuración de la junta" }).last()).toBeVisible()
  await expect(page.getByText("Distribución del agua")).toHaveCount(0)
})
