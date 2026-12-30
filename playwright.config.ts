import { defineConfig, devices } from "@playwright/test";

// Chromium de escritorio y WebKit móvil en cada PR (R-PL-25).
const DEV_PORT = 5180;
// La PWA solo existe en el build de producción (el service worker no se registra en `pnpm dev`)
const PREVIEW_PORT = 5181;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  // Dos servidores (dev y preview) más WebKit compiten por CPU: con muchos navegadores en paralelo,
  // las rutas diferidas tardan más de 5 s y las pruebas fallan al azar (T-33).
  workers: process.env.CI ? 2 : 4,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
  projects: [
    {
      name: "chromium",
      testIgnore: /pwa\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${DEV_PORT}` },
    },
    {
      // Safari de iPhone: la mitad de los usuarios (pareja) probablemente usa iOS
      name: "webkit-movil",
      testIgnore: /pwa\.spec\.ts/,
      use: { ...devices["iPhone 14"], baseURL: `http://localhost:${DEV_PORT}` },
    },
    {
      name: "pwa",
      testMatch: /pwa\.spec\.ts/,
      // PWA_BASE_URL permite correr estas pruebas contra staging: PWA_BASE_URL=https://… pnpm e2e --project pwa
      use: { ...devices["Pixel 7"], baseURL: process.env.PWA_BASE_URL ?? `http://localhost:${PREVIEW_PORT}` },
    },
  ],
  webServer: [
    {
      command: `pnpm dev --port ${DEV_PORT} --strictPort`,
      // TMDB e IGDB con las respuestas grabadas aunque haya claves en .dev.vars (T-65)
      env: { EXTERNO_SIMULADO: "1" },
      url: `http://localhost:${DEV_PORT}/api/salud`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `pnpm build && pnpm exec vite preview --port ${PREVIEW_PORT} --strictPort`,
      url: `http://localhost:${PREVIEW_PORT}/api/salud`,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
    },
  ],
});
