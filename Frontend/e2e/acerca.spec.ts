import { expect, test, type Page } from "@playwright/test"
import { demoPassword } from "./fixtures"

const TITULO = "Water Seven: administración clara para las juntas de agua"
const SECCIONES = [
  "Resumen ejecutivo", "El problema", "La solución", "Para quién es", "Qué ofrece hoy",
  "Cómo funciona un ciclo de cobro", "Confianza y seguridad", "Sobre el proyecto", "Llamado a la acción",
]

async function abrirMenu(page: Page) {
  const menu = page.getByRole("button", { name: "Abrir menú", exact: true })
  if (await menu.isVisible()) await menu.click()
}

async function comprobarContraste(page: Page, selector: string) {
  const resultados = await page.locator(selector).evaluateAll((elementos) => {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 1
    const contexto = canvas.getContext("2d", { willReadFrequently: true })!
    function luminancia(rgb: Uint8ClampedArray) {
      const canales = Array.from(rgb.slice(0, 3), (canal) => {
        const valor = canal / 255
        return valor <= 0.04045 ? valor / 12.92 : ((valor + 0.055) / 1.055) ** 2.4
      })
      return canales[0] * 0.2126 + canales[1] * 0.7152 + canales[2] * 0.0722
    }
    return elementos.map((elemento) => {
      const ancestros: Element[] = []
      for (let actual: Element | null = elemento; actual; actual = actual.parentElement) ancestros.unshift(actual)
      contexto.fillStyle = "white"
      contexto.fillRect(0, 0, 1, 1)
      for (const ancestro of ancestros) {
        contexto.fillStyle = getComputedStyle(ancestro).backgroundColor
        contexto.fillRect(0, 0, 1, 1)
      }
      const fondo = luminancia(contexto.getImageData(0, 0, 1, 1).data)
      contexto.fillStyle = getComputedStyle(elemento).color
      contexto.fillRect(0, 0, 1, 1)
      const texto = luminancia(contexto.getImageData(0, 0, 1, 1).data)
      return { texto: elemento.textContent?.trim(), contraste: (Math.max(fondo, texto) + 0.05) / (Math.min(fondo, texto) + 0.05) }
    })
  })
  expect(resultados.length).toBeGreaterThan(0)
  for (const resultado of resultados) expect(resultado.contraste, resultado.texto).toBeGreaterThanOrEqual(4.5)
}

test("landing y página pública recorren enlaces, índice y regreso", async ({ page }) => {
  // Recorrido largo con desplazamientos y la landing completa: en runners lentos del CI superó los 45 s.
  test.slow()
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/")
  await abrirMenu(page)
  await page.getByRole("navigation", { name: "Principal", exact: true }).getByRole("link", { name: "Acerca de", exact: true }).click()
  await expect(page).toHaveURL(/\/#acerca$/)
  const resumen = page.getByRole("region", { name: "El agua de tu comunidad, bien administrada", exact: true })
  await expect(resumen).toBeInViewport()
  await expect(resumen.getByRole("heading", { level: 3 })).toHaveText(["Qué es", "Qué resuelve", "Qué ofrece"])
  await resumen.getByRole("link", { name: "Leer el informe completo", exact: true }).click()
  await expect(page).toHaveURL(/\/acerca$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITULO)
  await expect(page.locator("main section")).toHaveCount(9)
  await expect(page.locator("main section h2")).toHaveText(SECCIONES)
  const indice = page.getByRole("navigation", { name: "Índice del informe", exact: true })
  await expect(indice.getByRole("link")).toHaveCount(9)
  await indice.getByRole("link", { name: "Confianza y seguridad", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Confianza y seguridad", exact: true })).toBeInViewport()
  await abrirMenu(page)
  const nav = page.getByRole("navigation", { name: "Principal", exact: true })
  await expect(nav.getByRole("link", { name: "Acerca de", exact: true })).toHaveAttribute("aria-current", "page")
  await expect(nav.getByRole("link", { name: "Funciones", exact: true })).toHaveAttribute("href", "/#funciones")
  await nav.getByRole("link", { name: "Funciones", exact: true }).click()
  await expect(page).toHaveURL(/\/#funciones$/)
  await expect(page.getByRole("heading", { name: "Funciones", exact: true })).toBeInViewport()
  await page.goto("/acerca")
  await page.getByRole("link", { name: "Volver al inicio", exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport()
})

test("el informe conserva nueve secciones de alcance completo y acceso por teclado", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/acerca")
  const main = page.getByRole("main")
  await expect(main).not.toContainText(/qué viene|próximamente|en desarrollo|\bsprints?\b|\bendpoints?\b|\bramas?\b|herramientas de ia|asambl|asisten|multas/i)
  await expect(main.getByRole("list")).toHaveCount(6)
  await expect(page.locator("#ciclo-cobro ol > li")).toHaveCount(7)
  await expect(page.locator("#ofrece ul > li")).toHaveCount(7)
  const accion = page.getByRole("region", { name: "Llamado a la acción", exact: true })
  await expect(accion.getByRole("link")).toHaveText(["Iniciar sesión", "Solicitar registro de junta"])
  await expect(accion.getByRole("link", { name: "Solicitar registro de junta", exact: true })).toHaveAttribute("href", "/registro")
  // Informe sin tarjetas: secciones separadas por líneas divisorias.
  await expect(page.locator('main [data-slot="card"]')).toHaveCount(0)
  const menu = page.getByRole("button", { name: "Abrir menú", exact: true })
  await menu.focus()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("button", { name: "Cerrar menú", exact: true })).toHaveAttribute("aria-expanded", "true")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await expect(page.getByRole("navigation", { name: "Principal", exact: true }).getByRole("link", { name: "Acerca de", exact: true })).toBeFocused()
  await page.getByRole("button", { name: "Cerrar menú", exact: true }).focus()
  await page.keyboard.press("Enter")
  await expect(menu).toHaveAttribute("aria-expanded", "false")
  await page.getByRole("link", { name: "Volver al inicio", exact: true }).focus()
  await page.keyboard.press("Tab")
  await expect(page.getByRole("navigation", { name: "Índice del informe", exact: true }).getByRole("link").first()).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/acerca#resumen$/)
  await expect(page.getByRole("heading", { name: "Resumen ejecutivo", exact: true })).toBeInViewport()
  await accion.getByRole("link", { name: "Iniciar sesión", exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByLabel("Usuario o correo")).toBeVisible()
  await page.goto("/registro")
  await expect(page).toHaveURL(/\/registro$/)
  await expect(page.getByRole("heading",{name:"Solicitar registro de junta",exact:true})).toBeVisible()
  await expect(page.getByRole("button",{name:"Enviar solicitud",exact:true})).toBeVisible()
})

test("una sesión activa también puede consultar el informe público", async ({ page }) => {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill("demo.admin_a")
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await expect(page).toHaveURL(/\/juntas$/)
  await page.goto("/acerca")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITULO)
  await page.reload()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITULO)
})

test("el contenido público sigue disponible cuando la API no responde", async ({ page }) => {
  await page.route("http://localhost:3101/**", (route) => route.abort())
  await page.goto("/acerca")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITULO)
  await expect(page.getByRole("region", { name: "Qué ofrece hoy", exact: true })).toBeVisible()
})

test("la barra se amplía al inicio y se compacta al desplazar la página", async ({ page }, testInfo) => {
  // La barra respeta esta preferencia antes de medir su geometría y tomar capturas.
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.setViewportSize({ width: 1600, height: 900 })
  await page.goto("/")
  const navegacion = page.getByRole("navigation", { name: "Principal", exact: true })
  const barra = navegacion.locator(":scope > div")
  await expect.poll(async () => (await barra.boundingBox())!.width).toBeGreaterThan(1400)
  const anchoInicial = (await barra.boundingBox())!.width
  await navegacion.screenshot({ path: testInfo.outputPath("navbar-inicio.png"), animations: "disabled" })
  await page.evaluate(() => window.scrollTo({ top: 180, behavior: "instant" }))
  await expect.poll(async () => (await barra.boundingBox())!.width).toBeLessThan(anchoInicial - 100)
  await expect(barra).toHaveCSS("max-width", "1152px")
  const radio = await barra.evaluate((elemento) => parseFloat(getComputedStyle(elemento).borderTopLeftRadius))
  expect(radio).toBeGreaterThanOrEqual((await barra.boundingBox())!.height / 2)
  const marca = (await navegacion.getByRole("link", { name: "Inicio", exact: true }).first().boundingBox())!
  const inicio = (await navegacion.getByRole("link", { name: "Inicio", exact: true }).last().boundingBox())!
  const preguntas = (await navegacion.getByRole("link", { name: "Preguntas", exact: true }).boundingBox())!
  const sesion = (await navegacion.getByRole("link", { name: "Iniciar sesión", exact: true }).boundingBox())!
  expect(marca.x + marca.width).toBeLessThan(inicio.x)
  expect(preguntas.x + preguntas.width).toBeLessThan(sesion.x)
  await navegacion.screenshot({ path: testInfo.outputPath("navbar-compacto.png"), animations: "disabled" })
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
  await expect.poll(async () => (await barra.boundingBox())!.width).toBeGreaterThan(1400)
  await comprobarContraste(page, 'nav[aria-label="Principal"] > div > div > ul a')
  await navegacion.getByRole("button", { name: "Cambiar tema", exact: true }).click()
  await expect(page.locator("html")).toHaveClass(/dark/)
  await comprobarContraste(page, 'nav[aria-label="Principal"] > div > div > ul a')
  await navegacion.screenshot({ path: testInfo.outputPath("navbar-inicio-dark.png"), animations: "disabled" })
})

for (const width of [375, 768, 1024, 1440]) {
  for (const mode of ["light", "dark"] as const) {
    test(`revisión visual acerca ${width}px ${mode}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 900 })
      await page.emulateMedia({ reducedMotion: "reduce" })
      await page.addInitScript(({ mode }) => {
        localStorage.setItem("preferencias-diseno", JSON.stringify({ mode, preset: "blue" }))
      }, { mode })
      await page.goto("/#acerca")
      const resumen = page.getByRole("region", { name: "El agua de tu comunidad, bien administrada", exact: true })
      await expect(resumen).toBeInViewport()
      if (mode === "dark") await expect(page.locator("html")).toHaveClass(/dark/)
      else await expect(page.locator("html")).not.toHaveClass(/dark/)
      await expect(page.locator("#acerca")).toHaveCSS("opacity", "1")
      await comprobarContraste(page, "#acerca p, #acerca [data-slot=card-description], #acerca a")
      const resumenPath = testInfo.outputPath(`resumen-${width}-${mode}.png`)
      await resumen.screenshot({ path: resumenPath, animations: "disabled" })
      await testInfo.attach("resumen", { path: resumenPath, contentType: "image/png" })
      await page.goto("/acerca")
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(TITULO)
      await expect(page.locator("img:visible")).toHaveJSProperty("complete", true)
      await expect(page.locator("img:visible")).toHaveJSProperty("naturalWidth", 2160)
      await comprobarContraste(page, "main article p, main article li, main article a, main article figcaption, main nav a")
      const imagePath = testInfo.outputPath(`informe-${width}-${mode}.png`)
      await page.screenshot({ path: imagePath, fullPage: true, animations: "disabled" })
      await testInfo.attach("informe", { path: imagePath, contentType: "image/png" })
      const ancho = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(ancho).toBeLessThanOrEqual(width)
      await abrirMenu(page)
      await expect(page.getByRole("navigation", { name: "Principal", exact: true }).getByRole("link", { name: "Acerca de", exact: true })).toBeVisible()
    })
  }
}
