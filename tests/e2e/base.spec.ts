import { expect, test } from "@playwright/test";

// Fase 0, tarea 0.3 (ajustada en la 1.2: /inicio pide sesión): la SPA y la API comparten origen, el router resuelve las rutas
// y los errores de la API tienen siempre la forma { error: código }.

test("/ sin sesión lleva a /entrar y conserva a dónde iba", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/entrar\?next=%2Finicio$/);
  await expect(page.getByRole("heading", { name: "Hola de nuevo" })).toBeVisible();
});

test("una ruta desconocida muestra el 404 del diseño", async ({ page }) => {
  await page.goto("/esto/no/existe");
  await expect(page.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
  await page.getByRole("link", { name: "Ir al inicio" }).click();
  await expect(page).toHaveURL(/\/entrar\?next=%2Finicio$/);
});

test("/offline muestra la pantalla sin conexión", async ({ page }) => {
  await page.goto("/offline");
  await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
});

test("la API responde JSON con códigos conocidos", async ({ request }) => {
  const salud = await request.get("/api/salud");
  expect(salud.status()).toBe(200);
  expect(await salud.json()).toEqual({ ok: true });

  const noExiste = await request.get("/api/no-existe");
  expect(noExiste.status()).toBe(404);
  expect(await noExiste.json()).toEqual({ error: "not_found" });
});
