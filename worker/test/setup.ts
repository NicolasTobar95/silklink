import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

// Cada archivo de prueba tiene su propia D1 aislada: se le aplican todas las migraciones.
await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
