import { test, expect, type Page } from "@playwright/test"
import { readFile } from "node:fs/promises"

import { demoPassword } from "./fixtures"

const eventos = [
  {
    id: "205", juntaId: 1, usuarioId: 2, accion: "LOGIN", tabla: "auth_sesiones", registroId: "15",
    fecha: "2026-11-23 08:30:00-06:00", ipOrigen: "192.0.2.10", modulo: "security", categoria: "sesion",
    detalle: {}, usuario: { nombre: "Ana Pérez", correo: "ana.perez@example.test", roles: ["Superadministrador"] },
    junta: { nombre: "Demo Junta A" },
  },
  {
    id: "204", juntaId: 1, usuarioId: 2, accion: "EDITAR_ROL", tabla: "roles", registroId: "4",
    fecha: "2026-11-22 15:10:00-06:00", ipOrigen: "192.0.2.11", modulo: "security", categoria: "edicion",
    detalle: {}, usuario: { nombre: "Ana Pérez", correo: "ana.perez@example.test", roles: ["Superadministrador"] },
    junta: { nombre: "Demo Junta A" },
  },
  {
    id: "203", juntaId: 1, usuarioId: 3, accion: "PAGO_ANULADO", tabla: "pagos", registroId: "71",
    fecha: "2026-11-21 10:20:00-06:00", ipOrigen: "192.0.2.12", modulo: "cobros", categoria: "anulacion",
    detalle: {}, usuario: { nombre: "Luis Gómez", correo: "luis.gomez@example.test", roles: ["Administrador"] },
    junta: { nombre: "Demo Junta A" },
  },
  {
    id: "202", juntaId: 1, usuarioId: null, accion: "GENERAR_MENSUALIDADES", tabla: "cargos", registroId: null,
    fecha: "2026-11-20 09:00:00-06:00", ipOrigen: null, modulo: "cobros", categoria: "creacion",
    detalle: {}, usuario: null, junta: { nombre: "Demo Junta A" },
  },
]

async function simularBitacora(page: Page) {
  let fallarResumen = false
  const filtrar = (url: URL) => {
    const persona = url.searchParams.get("persona")?.toLocaleLowerCase("es") ?? ""
    const categoria = url.searchParams.get("categoria")
    const accion = url.searchParams.get("accion")
    const modulo = url.searchParams.get("modulo")
    return eventos.filter((evento) =>
      (!persona || `${evento.usuario?.nombre ?? ""} ${evento.usuario?.correo ?? ""}`.toLocaleLowerCase("es").includes(persona)) &&
      (!categoria || evento.categoria === categoria) &&
      (!accion || evento.accion === accion) &&
      (!modulo || evento.modulo === modulo),
    )
  }

  await page.route((url) => new URL(url).pathname === "/juntas/1/bitacora/resumen", async (route) => {
    if (fallarResumen) {
      fallarResumen = false
      return route.fulfill({ status: 503, json: { error: { code: "UNAVAILABLE", message: "Error simulado en el reporte" } } })
    }
    const filtrados = filtrar(new URL(route.request().url()))
    const actores = new Set(filtrados.map((evento) => evento.usuarioId === null ? "sistema" : String(evento.usuarioId)))
    return route.fulfill({ json: { totalEventos: filtrados.length, totalActores: actores.size, porActor: [] } })
  })
  await page.route((url) => new URL(url).pathname === "/juntas/1/bitacora", (route) => {
    const url = new URL(route.request().url())
    const limit = Number(url.searchParams.get("limit")) || 15
    const offset = Number(url.searchParams.get("offset")) || 0
    return route.fulfill({ json: filtrar(url).slice(offset, offset + limit) })
  })

  return { fallarProximoResumen: () => { fallarResumen = true } }
}

async function entrar(page: Page) {
  await page.goto("/login")
  await page.getByLabel("Usuario o correo").fill("demo.admin_a")
  await page.getByLabel("Contraseña", { exact: true }).fill(await demoPassword())
  await page.getByRole("button", { name: "Iniciar sesión", exact: true }).click()
  await page.getByRole("button", { name: "Entrar a Demo Junta A", exact: true }).click()
  await page.goto("/bitacora?junta=1")
  await expect(page.getByRole("button", { name: "Ver detalle del registro" }).first()).toBeVisible()
}

test("reporte de Bitácora hereda filtros, omite datos sensibles y permite CSV, impresión y uso móvil", async ({ page }, testInfo) => {
  await simularBitacora(page)
  await entrar(page)

  const persona = page.getByLabel("Buscar persona por nombre o correo")
  const respuestaPersona = page.waitForResponse((response) =>
    response.url().includes("/juntas/1/bitacora?") && new URL(response.url()).searchParams.get("persona") === "Ana Pérez",
  )
  await persona.fill("Ana Pérez")
  await respuestaPersona

  const respuestaModulo = page.waitForResponse((response) =>
    response.url().includes("/juntas/1/bitacora?") && new URL(response.url()).searchParams.get("modulo") === "security",
  )
  await page.getByRole("combobox", { name: "Módulo de bitácora" }).click()
  await page.getByRole("option", { name: "Seguridad", exact: true }).click()
  await respuestaModulo

  const respuestaAccion = page.waitForResponse((response) =>
    response.url().includes("/juntas/1/bitacora?") && new URL(response.url()).searchParams.get("accion") === "LOGIN",
  )
  // La lista se recarga al elegir el módulo y puede cerrar el selector abierto: se reintenta abrirlo y elegir (sin pausas fijas).
  await expect(async () => {
    await page.keyboard.press("Escape")
    await page.getByRole("combobox", { name: "Acción de bitácora" }).click()
    await page.getByRole("option", { name: "Inicio de sesión", exact: true }).click({ timeout: 3000 })
  }).toPass({ timeout: 20_000 })
  await respuestaAccion

  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de Bitácora" })
  const hoja = dialogo.getByRole("article", { name: "Reporte" })
  await expect(dialogo.getByRole("textbox", { name: "Persona", exact: true })).toHaveValue("Ana Pérez")
  await expect(dialogo.getByRole("combobox", { name: "Módulo del reporte" })).toContainText("Seguridad")
  await expect(dialogo.getByRole("combobox", { name: "Acción del reporte" })).toContainText("Inicio de sesión")
  await expect(hoja.getByRole("row")).toHaveCount(2)
  await expect(hoja).toContainText("Inicio de sesión")
  await expect(hoja).not.toContainText("Rol editado")
  await expect(hoja.getByRole("columnheader", { name: "Correo" })).toHaveCount(0)
  await expect(hoja.getByRole("columnheader", { name: "IP de origen" })).toHaveCount(0)
  await expect(hoja).not.toContainText("ana.perez@example.test")

  await dialogo.getByLabel("Correo", { exact: true }).click()
  await expect(hoja.getByRole("columnheader", { name: "Correo" })).toBeVisible()
  const descarga = page.waitForEvent("download")
  await dialogo.getByRole("button", { name: "Descargar CSV", exact: true }).click()
  const archivo = await descarga
  const ruta = testInfo.outputPath(archivo.suggestedFilename())
  await archivo.saveAs(ruta)
  const csv = await readFile(ruta, "utf8")
  expect(csv).toContain("ana.perez@example.test")
  expect(csv).not.toContain("DNI")
  expect(csv).not.toContain("Teléfono")

  await page.setViewportSize({ width: 390, height: 844 })
  expect(await dialogo.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  await dialogo.getByRole("radio", { name: "Opciones", exact: true }).click()
  await expect(dialogo.getByRole("combobox", { name: "Módulo del reporte" })).toBeVisible()
  await dialogo.getByRole("radio", { name: "Vista previa", exact: true }).click()
  await expect(hoja).toBeVisible()
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.printSolicitado = "true"
      window.dispatchEvent(new Event("afterprint"))
    }
  })
  await dialogo.getByRole("button", { name: "Imprimir", exact: true }).click()
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.printSolicitado)).toBe("true")
})

test("reporte de Bitácora muestra el error de carga y permite reintentar", async ({ page }) => {
  await simularBitacora(page)
  await entrar(page)
  // El reporte ya no usa el resumen: recorre la lista de 100 en 100, así que la falla se inyecta en esa petición (la pantalla ya cargó antes).
  let fallaReporte = true
  await page.route((url) => new URL(url).pathname === "/juntas/1/bitacora" && new URL(url).searchParams.get("limit") === "100", (route) => {
    if (!fallaReporte) return route.fallback()
    fallaReporte = false
    return route.fulfill({ status: 503, json: { error: { code: "UNAVAILABLE", message: "Error simulado en el reporte" } } })
  })
  await page.getByRole("button", { name: "Reportes", exact: true }).click()
  const dialogo = page.getByRole("dialog", { name: "Reporte de Bitácora" })
  await expect(dialogo.getByRole("alert")).toContainText("Error simulado en el reporte")
  await dialogo.getByRole("button", { name: "Reintentar", exact: true }).click()
  await expect(dialogo.getByRole("article", { name: "Reporte" })).toContainText("Inicio de sesión")
})
