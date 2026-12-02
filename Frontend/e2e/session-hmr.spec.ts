import { test, expect } from "@playwright/test"
import { createServer } from "vite"
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

test("V18: actualizar el cliente de sesión recarga y permite iniciar sesión nuevamente", async ({ page }) => {
  // Copia aislada: no dispara HMR en la demo que utiliza el desarrollador.
  const directory = await mkdtemp(join(tmpdir(), "water7-hmr-"))
  const source = await readFile(new URL("../src/lib/api.ts", import.meta.url), "utf8")
  await writeFile(join(directory, "api.ts"), source)
  await writeFile(join(directory, "index.html"), `<html><body>
    <button id="login">Ingresar</button><p id="status">Sin sesión</p>
    <script type="module" src="/main.js"></script></body></html>`)
  await writeFile(join(directory, "main.js"), `
    import { login, subscribeSession } from '/api.ts';
    sessionStorage.loads = String(Number(sessionStorage.loads || 0) + 1);
    subscribeSession(value => document.querySelector('#status').textContent = value ? 'Con sesión' : 'Sin sesión');
    document.querySelector('#login').onclick = () => login('demo', 'fixture');
    // Modela un componente conservado por Fast Refresh con su suscripción anterior.
    import.meta.hot.accept('/api.ts', () => {});
  `)
  const server = await createServer({ configFile: false, root: directory, logLevel: "silent", server: { host: "127.0.0.1", port: 0 } })
  try {
    await server.listen()
    const address = server.httpServer!.address()
    if (!address || typeof address === "string") throw new Error("No se pudo iniciar Vite de prueba")
    await page.route("**/api/auth/login", (route) => route.fulfill({ json: {
      accessToken: "fixture-token", expiresIn: 900,
      user: { id: 1, username: "demo", email: "demo@example.test", name: "Demo", active: true, superadmin: false, mustChangePassword: false }, juntas: [],
    } }))
    await page.goto(`http://127.0.0.1:${address.port}`)
    await page.getByRole("button", { name: "Ingresar", exact: true }).click()
    await expect(page.locator("#status")).toHaveText("Con sesión")
    await writeFile(join(directory, "api.ts"), `${source}\n// Actualización de desarrollo\n`)
    await expect.poll(() => page.evaluate(() => Number(sessionStorage.loads))).toBe(2)
    await page.getByRole("button", { name: "Ingresar", exact: true }).click()
    await expect(page.locator("#status")).toHaveText("Con sesión")
  } finally {
    await server.close()
    await rm(directory, { recursive: true, force: true })
  }
})
