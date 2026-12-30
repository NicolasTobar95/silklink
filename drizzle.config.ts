import { defineConfig } from "drizzle-kit";

// Solo genera SQL desde el esquema (pnpm db:generate). Las migraciones se aplican con Wrangler.
// Los triggers se agregan a mano en cada archivo generado (patrones §3.1–§3.3).
export default defineConfig({
  dialect: "sqlite",
  schema: "./worker/src/db/schema.ts",
  out: "./worker/migrations",
});
