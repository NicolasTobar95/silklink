import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { fileURLToPath } from "node:url";

const alias = {
  "@": fileURLToPath(new URL("./src", import.meta.url)),
  "@shared": fileURLToPath(new URL("./shared", import.meta.url)),
};

// Tres proyectos (patrones §6): la SPA en jsdom, el Worker dentro del runtime de Workers con D1 real,
// y pruebas de Node para herramientas (DB-T10 corre ESLint).
export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      {
        resolve: { alias },
        test: { name: "spa", environment: "jsdom", include: ["src/**/*.test.{ts,tsx}", "shared/**/*.test.ts"] },
      },
      {
        resolve: { alias },
        plugins: [
          cloudflareTest(async () => ({
            wrangler: { configPath: "./wrangler.jsonc" },
            miniflare: {
              bindings: {
                TEST_MIGRATIONS: await readD1Migrations(fileURLToPath(new URL("./worker/migrations", import.meta.url))),
                // Las pruebas no dependen de .dev.vars (en CI no existe)
                BETTER_AUTH_SECRET: "secreto-solo-para-pruebas-0123456789abcdef",
                TICK_SECRET: "tick-solo-para-pruebas-0123456789abcdef",
                ENVIRONMENT: "development",
                // Correos de prueba permitidos (R-CG-03); @otro.test queda fuera para el caso negativo
                ALLOWED_EMAILS: "*@silklink.test",
                // Con claves el Worker no usa las respuestas simuladas de desarrollo (T-59): las pruebas
                // interceptan fetch ellas mismas y cuentan las llamadas
                EXTERNO_SIMULADO: "",
                TMDB_API_TOKEN: "tmdb-solo-para-pruebas",
                TWITCH_CLIENT_ID: "twitch-solo-para-pruebas",
                TWITCH_CLIENT_SECRET: "twitch-secreto-solo-para-pruebas",
                // Par VAPID generado solo para pruebas (no es el de ningún entorno): firma de verdad, fetch interceptado
                VAPID_PUBLIC_KEY: "BOGq9kSTj4Hh4Ggy2S5Yh7ERroLXMPR9lcUqdXxoyH8r6TWUhnP9rOrCvwltWXJVPQbF_Hi0voCZPp47swC5imE",
                VAPID_PRIVATE_KEY: "lJ6Oes4aeUfh-wNleA7MeqjXrvNJww4UsJBEV3BpDjY",
                VAPID_SUBJECT: "mailto:pruebas@silklink.test",
                ADMIN_EMAILS: "admin@silklink.test",
              },
            },
          })),
        ],
        // 15 s: cada usuario de prueba se registra y entra con PBKDF2 a 100.000 iteraciones (T-25), y una
        // prueba con 3 usuarios rozaba los 5 s por defecto
        test: { name: "worker", include: ["worker/test/**/*.test.ts"], setupFiles: ["./worker/test/setup.ts"], testTimeout: 15_000 },
      },
      {
        test: { name: "node", environment: "node", include: ["tests/node/**/*.test.ts"] },
      },
    ],
  },
});
