import { test, expect, type Page, type APIRequestContext } from "@playwright/test"
import { readFile, readdir } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { demoPassword, demoDirectory, aviso, irAAdministracion, irARoles } from "./fixtures"

const apiBase = "http://localhost:3101"
const origin = "http://localhost:5184"
const temporary = "Temporal.Prueba.2026!"
const unique = () => `e2e.${randomUUID().replaceAll("-", "").slice(0, 14)}`
async function signIn(page: Page, username = "demo.admin_a", password?: string) {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill(username)
  await page.getByLabel("Contraseña", { exact: true }).fill(password ?? await demoPassword())
  await expect(page.getByRole("button", { name: "Iniciar sesión", exact: true })).toBeEnabled()
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await expect(page).toHaveURL(/\/(juntas|cambiar-contrasena)$/)
}
async function enterA(page: Page) {
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await expect(page).toHaveURL(/\/usuarios\?junta=1/)
  await expect(page.getByRole("table")).toBeVisible()
  await expect(page.getByText("Cargando usuarios…")).toHaveCount(0)
}
// Pagina hasta que la fila de la cuenta sea visible. Cada intento reevalúa el estado real (fila presente, «Siguiente» habilitado) y el
// clic tiene un tiempo corto: un bucle que decide una vez y luego espera el clic se quedaba esperando un botón que ya no volvía a
// habilitarse (CI, misma familia que B8). Si la cuenta no aparece, falla con un mensaje claro en vez de agotar el tiempo de la prueba.
async function mostrarFilaDeCuenta(page: Page, email: string) {
  const fila = page.getByRole("row").filter({ hasText: email })
  const siguiente = page.getByRole("button", { name: "Siguiente", exact: true, disabled: false })
  await expect(async () => {
    if (await fila.count()) return
    if (await siguiente.count()) await siguiente.click({ timeout: 2_000 })
    expect(await fila.count(), `La cuenta ${email} aún no aparece en la página actual`).toBeGreaterThan(0)
  }).toPass({ timeout: 40_000, intervals: [250, 500, 1_000] })
}
async function signOut(page: Page, email = "demo.admin_a@example.test") {
  await page.getByRole("button", { name: new RegExp(email.replaceAll(".", "\\.")) }).click()
  await page.getByRole("menuitem", { name: "Cerrar sesión", exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
}
async function apiLogin(request: APIRequestContext) {
  const response = await request.post(`${apiBase}/auth/login`, { headers: { Origin: origin }, data: { login: "demo.admin_a", password: await demoPassword() } })
  expect(response.ok()).toBeTruthy()
  return (await response.json()).accessToken as string
}
async function createAccount(request: APIRequestContext) {
  const token = await apiLogin(request)
  const username = unique()
  const response = await request.post(`${apiBase}/juntas/1/usuarios`, { headers: { Authorization: `Bearer ${token}`, Origin: origin },
    data: { dni: String(8100000000000n+BigInt(Date.now()%100000000000)), username, email: `${username}@example.test`, firstName: username, lastName: "Prueba", password: temporary, roleIds: [3] } })
  expect(response.status()).toBe(201)
  return { ...(await response.json()), username, email: `${username}@example.test` } as { id: number; username: string; email: string }
}

test("V13: protege rutas anónimas y muestra credenciales incorrectas sin navegar", async ({ page }) => {
  await page.goto("/usuarios")
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel("Usuario o correo").fill("demo.admin_a")
  await page.getByLabel("Contraseña", { exact: true }).fill("incorrecta")
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await expect(page.getByRole("alert").filter({ hasText: "Credenciales inválidas" })).toContainText("Credenciales inválidas")
  await expect(page).toHaveURL(/\/login$/)
  await page.goto("/registro")
  await expect(page).toHaveURL(/\/registro$/)
  await expect(page.getByRole("heading",{name:"Solicitar registro de junta",exact:true})).toBeVisible()
})

test("V13: login real, recarga con cookie y logout efectivo", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await signIn(page)
  await enterA(page)
  await expect(page.getByRole("row").filter({ hasText: "demo.admin_a@example.test" })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("row").filter({ hasText: "demo.admin_a@example.test" })).toBeVisible()
  const storage = await page.evaluate(() => JSON.stringify({ local: { ...localStorage }, session: { ...sessionStorage } }))
  expect(storage).not.toContain("accessToken")
  expect(storage).not.toContain("refreshToken")
  expect(storage).not.toContain(await demoPassword())
  await signOut(page)
  await page.goto("/usuarios")
  await expect(page).toHaveURL(/\/login$/)
  expect(errors).toEqual([])
})

test("V14/V20: superadmin cambia junta sin mostrar registros del contexto anterior", async ({ page }) => {
  await signIn(page, "demo.root")
  await enterA(page)
  await expect(page.getByRole("row").filter({ hasText: "demo.admin_a@example.test" })).toBeVisible()
  let releaseResponse!: () => void
  const responseGate = new Promise<void>((resolve) => { releaseResponse = resolve })
  await page.route("**/juntas/2/usuarios*", async (route) => { await responseGate; await route.continue() })
  const nextRequest = page.waitForRequest((request) => request.method() === "GET" && new URL(request.url()).pathname === "/juntas/2/usuarios")
  try {
    await page.getByRole("button", { name: "Cambiar de junta", exact: true }).click()
    await page.getByRole("option", { name: "Demo Junta B", exact: true }).click()
    await nextRequest
    await expect(page).toHaveURL(/junta=2/)
    // La URL puede cambiar antes del render. Verificamos la tabla mientras B sigue pendiente.
    await expect(page.getByText("Cargando usuarios…", { exact: true })).toBeVisible()
    await expect(page.getByRole("row").filter({ hasText: "demo.admin_a@example.test" })).toHaveCount(0)
    await expect(page.getByRole("row").filter({ hasText: "demo.admin_b@example.test" })).toHaveCount(0)
  } finally {
    releaseResponse()
  }
  await expect(page.getByRole("row").filter({ hasText: "demo.admin_b@example.test" })).toBeVisible()
  await expect(page.getByRole("row").filter({ hasText: "demo.admin_a@example.test" })).toHaveCount(0)
  await irARoles(page)
  await expect(page.getByRole("button", { name: "Nuevo rol", exact: true })).toBeVisible()
})

test("V15/V21: una cuenta con contraseña temporal debe cambiarla; Miembros ofrece Invitaciones y ya no «Nuevo usuario»", async ({ page, request }) => {
  // El alta de miembros ya no se hace desde la pantalla: va por invitación. La cuenta se crea por la API (la que usaría un administrador).
  const { username } = await createAccount(request)
  await signIn(page)
  await enterA(page)
  await expect(page.getByRole("button", { name: "Nuevo usuario", exact: true })).toHaveCount(0)
  await page.getByRole("link", { name: "Invitaciones", exact: true }).first().click()
  await expect(page).toHaveURL(/\/usuarios\/invitaciones/)
  await signOut(page)
  await signIn(page, username, temporary)
  await expect(page.getByText("Actualiza tu contraseña temporal para continuar.")).toBeVisible()
  const next = "Nueva.Prueba.2026!"
  await page.getByLabel("Contraseña actual", { exact: true }).fill(temporary)
  await page.getByLabel("Nueva contraseña", { exact: true }).fill(next)
  await page.getByLabel("Confirmar contraseña", { exact: true }).fill("distinta")
  await expect(page.getByRole("button", { name: "Cambiar contraseña", exact: true })).toBeDisabled()
  await page.getByLabel("Confirmar contraseña", { exact: true }).fill(next)
  await expect(page.getByText("Las contraseñas coinciden.", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Cambiar contraseña", exact: true }).click()
  await expect(page.getByRole("status").filter({ hasText: "Contraseña actualizada" })).toContainText("Contraseña actualizada")
  await signIn(page, username, next)
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await expect(page).toHaveURL(/mi-perfil/)
  await expect(page.getByRole("button", { name: "Nuevo usuario", exact: true })).toHaveCount(0)
})

// Retirado: «M-09 dato duplicado en Nuevo usuario». El alta directa de cuentas desde Miembros de la junta se quitó (ahora es por invitación);
// los duplicados al aceptar una invitación los cubre el Backend (invitaciones-integration) y los del alta por API, duplicados.test.

test("V15: recupera una cuenta desde el correo local y el formulario real", async ({ page, request }) => {
  const account = await createAccount(request)
  await page.goto("/olvide-contrasena")
  await page.getByLabel("Correo electrónico", { exact: true }).fill(account.email)
  await page.getByRole("button", { name: "Enviar enlace", exact: true }).click()
  await expect(page.getByRole("status").filter({ hasText: "Si la cuenta está disponible" })).toContainText("Si la cuenta está disponible")
  const directory = new URL("mail/", demoDirectory())
  let resetUrl: string | undefined
  await expect.poll(async () => {
    for (const file of await readdir(directory)) {
      const mail = JSON.parse(await readFile(new URL(file, directory), "utf8"))
      if (mail.email === account.email) resetUrl = mail.url
    }
    return Boolean(resetUrl)
  }).toBeTruthy()
  await page.goto(resetUrl!)
  await expect(page).not.toHaveURL(/token=/)
  await page.getByLabel("Nueva contraseña", { exact: true }).fill("Recuperada.Prueba.2026!")
  await page.getByLabel("Confirmar contraseña", { exact: true }).fill("Recuperada.Prueba.2026!")
  await page.getByRole("button", { name: "Cambiar contraseña", exact: true }).click()
  await expect(page.getByRole("status").filter({ hasText: "Contraseña actualizada" })).toContainText("Contraseña actualizada")
  await signIn(page, account.username, "Recuperada.Prueba.2026!")
  await expect(page).toHaveURL(/\/juntas$/)
})

test("V15: perfil guarda el nombre en la API y lo conserva al recargar", async ({ page, request }) => {
  const login = await request.post(`${apiBase}/auth/login`, { data: { login: "demo.admin_b", password: await demoPassword() }, headers: { Origin: origin } })
  expect(login.ok()).toBeTruthy()
  const body = await login.json()
  const changedName = `Nombre UI ${unique()}`
  try {
    await signIn(page, "demo.admin_b")
    await page.goto("/mi-perfil")
    await page.getByLabel("Primer nombre", { exact: true }).fill(changedName)
    await page.getByRole("button", { name: "Guardar datos", exact: true }).click()
    await expect(aviso(page,"Nombre actualizado")).toContainText("Nombre actualizado")
    await page.reload()
    await expect(page.getByLabel("Primer nombre", { exact: true })).toHaveValue(changedName)
  } finally {
    await request.patch(`${apiBase}/auth/me`, { headers: { Authorization: `Bearer ${body.accessToken}` }, data: { firstName: body.user.firstName, middleName: body.user.middleName, lastName: body.user.lastName, secondLastName: body.user.secondLastName } }).catch(() => {})
  }
})

test("V23/V24: superadmin crea un rol de su junta sin privilegios implícitos", async ({page})=>{
  await signIn(page,"demo.root");await enterA(page)
  await irARoles(page)
  await page.getByRole("button",{name:"Nuevo rol",exact:true}).click()
  const code=unique().replaceAll(".","_").toUpperCase(),name=`Rol ${code}`
  await expect(page.getByLabel("Código del rol",{exact:true})).toHaveCount(0)
  await page.getByLabel("Nombre del rol",{exact:true}).fill(name)
  await page.getByRole("button",{name:"Guardar rol",exact:true}).click()
  await expect(aviso(page,"Rol guardado")).toContainText("Rol guardado")
  await expect(page.getByRole("row").filter({hasText:name})).toContainText("Sin administración de usuarios")
  await page.reload()
  await expect(page.getByRole("row").filter({hasText:name})).toBeVisible()
  await page.getByRole("button",{name:`Acciones del rol ${name}`,exact:true}).click(); await page.getByRole("menuitem",{name:"Editar rol",exact:true}).click()
  await page.getByLabel("Descripción",{exact:true}).fill("Descripción actualizada")
  await page.getByRole("button",{name:"Guardar rol",exact:true}).click()
  await expect(page.getByRole("row").filter({hasText:name})).toContainText("Descripción actualizada")
})

test("V13: un 401 recuperable refresca la sesión y reintenta una consulta", async ({ page }) => {
  await signIn(page)
  await enterA(page)
  let intercepted = false
  await page.route("**/juntas/1/usuarios*", async (route) => {
    if (!intercepted) { intercepted = true; await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: { code: "UNAUTHORIZED", message: "Sesión vencida" } }) }) }
    else await route.continue()
  })
  await page.reload()
  await expect(page.getByRole("row").filter({ hasText: "demo.admin_a@example.test" })).toBeVisible()
  expect(intercepted).toBeTruthy()
})

test("V15: administra roles, estado y datos de cuentas de una junta", async ({ page, request }) => {
  const account = await createAccount(request)
  await signIn(page, "demo.root")
  await enterA(page)
  const search = page.getByRole("textbox", { name: "Buscar usuarios en esta página" })
  // La búsqueda está limitada a la página; la cuenta más reciente puede estar al final.
  await mostrarFilaDeCuenta(page, account.email)
  await search.fill(account.username)
  await page.getByRole("button", { name: `Acciones de ${account.username}`, exact: true }).click()
  await page.getByRole("menuitem", { name: "Editar roles", exact: true }).click()
  await expect(page.getByRole("checkbox", { name: "Tesorero demo", exact: true })).toBeChecked()
  await page.getByRole("checkbox", { name: "Administrador demo", exact: true }).check()
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).click()
  await expect(page.getByRole("row").filter({ hasText: account.email })).toContainText("Administrador demo")
  page.once("dialog", (dialog) => dialog.accept())
  await page.getByRole("button", { name: `Acciones de ${account.username}`, exact: true }).click()
  await page.getByRole("menuitem", { name: "Desactivar acceso", exact: true }).click()
  await expect(page.getByRole("row").filter({ hasText: account.email })).toContainText("Inactiva")
  await irAAdministracion(page, "Todos los usuarios de las juntas")
  await mostrarFilaDeCuenta(page, account.email)
  await search.fill(account.username)
  await page.getByRole("button", { name: `Acciones de ${account.username}`, exact: true }).click()
  await page.getByRole("menuitem", { name: "Editar cuenta", exact: true }).click()
  await expect(page.getByRole("switch", { name: "Superadministrador", exact: true })).toHaveCount(0)
  await page.getByLabel("Primer nombre", { exact: true }).fill("Cuenta editada desde UI")
  await page.getByRole("switch", { name: "Cuenta activa", exact: true }).uncheck()
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).click()
  await expect(page.getByRole("row").filter({ hasText: account.email })).toContainText("Cuenta editada desde UI")
  await expect(page.getByRole("row").filter({ hasText: account.email })).toContainText("Inactiva")
})

test("V23/V24: tesorero usa su perfil y no accede a administración",async({page})=>{
  await signIn(page,"demo.tesorero")
  await expect(page.getByRole("button",{name:"Entrar a Demo Junta B",exact:true})).toHaveCount(0)
  await page.getByRole("button",{name:"Entrar a Demo Junta A",exact:true}).click()
  await expect(page).toHaveURL(/mi-perfil/)
  await expect(page.getByRole("link",{name:"Usuarios",exact:true})).toHaveCount(0)
  await expect(page.getByRole("link",{name:"Roles y permisos",exact:true})).toHaveCount(0)
  await expect(page.getByLabel("Nombre de usuario",{exact:true})).toHaveValue("demo.tesorero")
  await page.goto("/usuarios?junta=1")
  await expect(page.getByRole("alert")).toContainText("No tienes permisos")
})

test("V13: dos pestañas restauran sesión y logout limpia ambas", async ({ page, context }) => {
  await signIn(page)
  await enterA(page)
  const second = await context.newPage()
  await second.goto("/usuarios?junta=1")
  await expect(second.getByRole("row").filter({ hasText: "demo.admin_a@example.test" })).toBeVisible()
  await Promise.all([page.reload(), second.reload()])
  await expect(page.getByRole("table")).toBeVisible()
  await expect(second.getByRole("table")).toBeVisible()
  await signOut(page)
  await expect(second).toHaveURL(/\/login$/)
})
