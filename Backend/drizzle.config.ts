import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";
import { databaseUrl, databaseTarget } from "./scripts/database-target.mjs";

config({ path: fileURLToPath(new URL(".env", import.meta.url)), quiet: true });

if (databaseTarget(process.env).environment !== "development") throw new Error("db:pull obtiene el contrato exclusivamente de development");
const url = databaseUrl(process.env, true)!;

export default defineConfig({
  dialect: "postgresql",
  schemaFilter: ["public"],
  out: process.env.DB_SCHEMA_OUT || "./src/db/generated-development",
  dbCredentials: { url },
});
