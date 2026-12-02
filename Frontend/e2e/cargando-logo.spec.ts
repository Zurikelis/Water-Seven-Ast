import { test, expect } from "@playwright/test"

// Carga con el logo de Water Seven: sin texto visible, solo un aviso para lectores de pantalla.

test("la página de inicio abre con el logo animado, se quita sola y no vuelve en la misma sesión", async ({ page }) => {
  await page.goto("/", { waitUntil: "commit" })
  const carga = page.getByRole("status")
  await expect(carga).toHaveCount(1)
  await expect(carga).toHaveText("Cargando el sitio…")
  // El único texto es el aviso oculto para lectores de pantalla; lo demás es el logo.
  await expect(carga.locator(":scope > *")).toHaveCount(2)
  await expect(carga.locator(":scope > span")).toHaveClass(/sr-only/)
  await expect(carga.locator("svg")).toBeVisible()
  await expect(carga).toHaveCount(0, { timeout: 12_000 })
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("status")).toHaveCount(0)
})

test("con «reducir movimiento» la página de inicio no muestra la entrada", async ({ browser }) => {
  const contexto = await browser.newContext({ reducedMotion: "reduce" })
  const page = await contexto.newPage()
  await page.goto("/")
  await expect(page.getByRole("status")).toHaveCount(0)
  await contexto.close()
})
