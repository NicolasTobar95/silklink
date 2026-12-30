import { expect, test } from "@playwright/test";

// Fase 0, tarea 0.6: PWA mínima (R-PL-06, R-PL-07) contra el build de producción (vite preview).
// La instalación real en Android e iPhone (AC-PL-01) se prueba a mano contra staging (tarea 0.7).

test("el manifest cumple R-PL-06 y sus íconos existen", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m).toMatchObject({ name: "SilkLink", short_name: "SilkLink", display: "standalone", start_url: "/inicio", lang: "es" });
  const sizes = m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}/${i.purpose}`);
  expect(sizes).toEqual(expect.arrayContaining(["192x192/any", "512x512/any", "512x512/maskable"]));
  for (const icon of m.icons as Array<{ src: string }>) expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
});

test("el service worker se instala y controla la página", async ({ page }) => {
  await page.goto("/entrar");
  await expect(page.getByRole("heading", { name: "Hola de nuevo" })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const controlado = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
  expect(controlado).toBe(true);
});

test("sin conexión muestra solo el aviso (R-PL-07)", async ({ page, context }) => {
  await page.goto("/entrar");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // ahora el service worker controla la página y tiene el shell precacheado

  await context.setOffline(true);
  await page.goto("/g/cualquier-grupo/mapa");
  await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();

  // Al volver la conexión, "Reintentar" recarga la misma ruta
  await context.setOffline(false);
  await page.getByRole("button", { name: "Reintentar" }).click();
  // Se volvió a pedir la misma ruta: como no hay sesión, el loader la manda a entrar conservando el destino
  await expect(page).toHaveURL(/\/entrar\?next=%2Fg%2Fcualquier-grupo%2Fmapa$/);
});

test("/api nunca sale del caché del service worker", async ({ page, context }) => {
  await page.goto("/entrar");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  const status = await page.evaluate(async () => {
    try {
      return (await fetch("/api/salud")).status;
    } catch {
      return "sin red";
    }
  });
  expect(status).toBe("sin red");
});
