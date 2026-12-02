import { defineConfig } from "@playwright/test"
import {randomUUID} from "node:crypto"

// Cada ejecución reconstruye el contrato DBA; no hereda usuarios ni catálogos de otra corrida.
const demoDataName=process.env.WATER7_E2E_DATA_NAME??`security-e2e-${randomUUID()}`
process.env.WATER7_E2E_DATA_NAME=demoDataName

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["line"], ["html", { open: "never" }]] : "list",
  workers: 1,
  timeout: 60_000, // margen para el runner del CI, que es 2–3 veces más lento que un equipo local
  expect: { timeout: 10_000 },
  use: {
    baseURL: "http://localhost:5184",
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: [
    { command: "npm --prefix ../Backend run dev:security-demo", url: "http://localhost:3101/health", reuseExistingServer: false, timeout: 60_000,
      env: { DEMO_PORT: "3101", DEMO_FRONTEND_URL: "http://localhost:5184", DEMO_DATA_NAME: demoDataName, DEMO_RATE_LIMIT_MAX: "1000" } },
    { command: "npm run dev -- --host localhost --port 5184 --strictPort", url: "http://localhost:5184", reuseExistingServer: false, timeout: 60_000,
      env: { VITE_API_URL: "http://localhost:3101" } },
  ],
})
