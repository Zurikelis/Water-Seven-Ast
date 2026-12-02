// Excepción de carril anotada (RULES §5): prueba escrita por Frontend junto con el reporte de Usuarios; QA la revisa y la hace suya.
import { test, expect, type APIRequestContext, type Page } from "@playwright/test"
import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"

import { demoPassword } from "./fixtures"

const apiBase = "http://localhost:3101"
const origin = "http://localhost:5184"
const temporal = "Temporal.Prueba.2026!"
const unico = () => `reporte.${randomUUID().replaceAll("-", "").slice(0, 14)}`
const dniUnico = () => String(8_000_000_000_000n + BigInt(`0x${randomUUID().replaceAll("-", "").slice(0, 12)}`) % 1_000_000_000_000n)

async function tokenAdmin(request: APIRequestContext) {
  const response = await request.post(`${apiBase}/auth/login`, {
    headers: { Origin: origin },
    data: { login: "demo.admin_a", password: await demoPassword() },
  })
  expect(response.status(), await response.text()).toBe(200)
  return (await response.json()).accessToken as string
}

async function crearUsuario(request: APIRequestContext, datos: { firstName: string; lastName: string; active?: boolean }) {
  const token = await tokenAdmin(request)
  const username = unico()
  const respuesta = await request.post(`${apiBase}/juntas/1/usuarios`, {
    headers: { Authorization: `Bearer ${token}`, Origin: origin },
    data: {
      dni: dniUnico(),
      username,
      email: `${username}@example.test`,
      firstName: datos.firstName,
      lastName: datos.lastName,
      password: temporal,
      roleIds: [3],
    },
  })
  expect(respuesta.status(), await respuesta.text()).toBe(201)
  const usuario = await respuesta.json() as { id: number }
  if (datos.active === false) {
    const estado = await request.patch(`${apiBase}/juntas/1/usuarios/${usuario.id}/estado`, {
      headers: { Authorization: `Bearer ${token}`, Origin: origin },
      data: { active: false },
    })
    expect(estado.status(), await estado.text()).toBe(200)
  }
  return { username, email: `${username}@example.test` }
}

async function entrar(page: Page) {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill("demo.admin_a")
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await expect(page).toHaveURL(/\/usuarios\?junta=1/)
}

async function abrirReporte(page: Page) {
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de miembros" })
  await expect(dialogo.getByRole("article", { name: "Reporte" })).toBeVisible()
  return dialogo
}

test("el reporte hereda filtros, permite elegir campos, enmascara el DNI y exporta CSV e impresión", async ({ page, request }) => {
  const activo = await crearUsuario(request, { firstName: "Reporte", lastName: "Activo" })
  await crearUsuario(request, { firstName: "Reporte", lastName: "Inactivo", active: false })
  await entrar(page)
  await page.getByLabel("Buscar usuarios en esta página").fill("Reporte")
  await expect(page.getByRole("row").filter({ hasText: activo.username })).toBeVisible()

  const dialogo = await abrirReporte(page)
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(dialogo.getByLabel("Buscar", { exact: true })).toHaveValue("Reporte")
  await expect(hoja).toContainText("Reporte Activo")
  await expect(hoja).toContainText("Reporte Inactivo")
  await expect(hoja).toContainText("DNI")
  await expect(hoja).not.toContainText("Correo")

  await dialogo.getByRole("combobox", { name: "Estado" }).click()
  await page.getByRole("option", { name: "Inactivos", exact: true }).click()
  await expect(hoja).toContainText("Reporte Inactivo")
  await expect(hoja).not.toContainText("Reporte Activo")
  await expect(hoja).toContainText("Estado: inactivos")

  const mostrarFiltros = dialogo.getByRole("switch", { name: "Mostrar filtros en la hoja" })
  await mostrarFiltros.click()
  await expect(hoja).not.toContainText("Filtros:")
  await expect(hoja).toContainText("Reporte Inactivo")
  await expect(hoja).not.toContainText("Reporte Activo")
  await mostrarFiltros.click()
  await expect(hoja).toContainText("Estado: inactivos")

  await dialogo.getByLabel("Correo", { exact: true }).click()
  await expect(hoja.getByRole("columnheader", { name: "Correo" })).toBeVisible()
  await expect(hoja).toContainText(/\d{4}-••••-•••••/)

  const descarga = page.waitForEvent("download")
  await dialogo.getByRole("button", { name: "Descargar CSV", exact: true }).click()
  const archivo = await descarga
  expect(archivo.suggestedFilename()).toMatch(/^usuarios-\d{4}-\d{2}-\d{2}\.csv$/)
  const csv = await readFile((await archivo.path())!, "utf8")
  expect(csv.startsWith("﻿")).toBe(true)
  expect(csv).toContain("Nombre,Nombre de usuario,DNI,Roles,Estado de cuenta,Correo")
  expect(csv).toMatch(/\d{4}-••••-•••••/)
  expect(csv).toContain("Reporte Inactivo")
  expect(csv).not.toContain("Reporte Activo")

  await page.evaluate(() => {
    ;(window as unknown as { __impresiones: number }).__impresiones = 0
    window.print = () => { (window as unknown as { __impresiones: number }).__impresiones++ }
  })
  await dialogo.getByRole("button", { name: "Imprimir", exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __impresiones: number }).__impresiones)).toBe(1)
  await page.emulateMedia({ media: "print" })
  await expect(page.locator("[data-reporte-impresion]").getByRole("article", { name: "Reporte", includeHidden: true })).toContainText("Reporte Inactivo")
  await page.emulateMedia({ media: "screen" })
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  await expect(page.locator("[data-reporte-impresion]")).toHaveCount(0)
})

test("en móvil alterna opciones y vista previa sin desbordar el reporte", async ({ page, request }) => {
  await crearUsuario(request, { firstName: "Reporte", lastName: "Móvil" })
  await page.setViewportSize({ width: 390, height: 844 })
  await entrar(page)
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de miembros" })
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(hoja).toBeVisible()
  await expect(dialogo.getByRole("combobox", { name: "Estado" })).toBeHidden()
  expect(await dialogo.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialogo.getByRole("radio", { name: "Opciones", exact: true }).click()
  await expect(hoja).toBeHidden()
  await expect(dialogo.getByRole("combobox", { name: "Estado" })).toBeVisible()
  expect(await dialogo.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialogo.getByRole("radio", { name: "Vista previa", exact: true }).click()
  await expect(hoja).toBeVisible()
})

test("la orientación cambia el ancho de la hoja en la vista previa", async ({ page, request }) => {
  await crearUsuario(request, { firstName: "Reporte", lastName: "Orientación" })
  await entrar(page)
  const dialogo = await abrirReporte(page)
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  const vertical = (await hoja.boundingBox())!.width

  await dialogo.getByRole("radio", { name: "Horizontal", exact: true }).click()
  await expect.poll(async () => (await hoja.boundingBox())!.width).toBeGreaterThan(vertical + 40)

  await dialogo.getByRole("radio", { name: "Vertical", exact: true }).click()
  await expect.poll(async () => (await hoja.boundingBox())!.width).toBe(vertical)
})

test("un error de carga se muestra y permite reintentar", async ({ page, request }) => {
  await crearUsuario(request, { firstName: "Reporte", lastName: "Reintento" })
  await entrar(page)
  let falla = true
  await page.route("**/juntas/1/usuarios?**", (route) => {
    const url = new URL(route.request().url())
    if (falla && url.searchParams.get("limit") === "100") {
      return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { code: "INTERNAL", message: "No se pudo cargar" } }) })
    }
    return route.fallback()
  })
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de miembros" })
  await expect(dialogo.getByRole("alert").filter({ hasText: "No se pudo cargar" })).toBeVisible()
  await expect(dialogo.getByRole("button", { name: "Imprimir", exact: true })).toBeDisabled()
  falla = false
  await dialogo.getByRole("button", { name: "Reintentar", exact: true }).click()
  await expect(dialogo.getByRole("article", { name: "Reporte" })).toContainText("Reporte Reintento")
})
