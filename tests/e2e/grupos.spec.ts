import { expect, test, type Browser, type Page } from "@playwright/test";

// Fase 1, tarea 1.4: inicio e invitaciones (B1, B2). AC-CG-02, AC-CG-04, AC-CG-05, AC-CG-06 y R-CG-21.

// Varias personas registrándose en el mismo test: en WebKit no alcanza con 30 s
test.describe.configure({ timeout: 60_000 });

const correo = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@silklink.test`;

async function registrar(page: Page, nombre: string, path = "/registro") {
  await page.goto(path);
  await page.getByLabel("¿Cómo te llamamos?").fill(nombre);
  await page.getByLabel("Correo").fill(correo());
  await page.getByLabel("Contraseña", { exact: true }).fill("silklink123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  // Esperar a que termine el registro: si no, lo que sigue puede llegar sin sesión
  await expect(page).not.toHaveURL(/\/registro/);
}

/** Otra persona, en su propio navegador */
async function otraPersona(browser: Browser) {
  const ctx = await browser.newContext();
  return { ctx, page: await ctx.newPage() };
}

async function crearConForm(page: Page, nombre: string, tipo: "Pareja" | "Grupo") {
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByText(tipo, { exact: true }).click();
  await page.getByRole("button", { name: "Crear y obtener invitación" }).click();
  await expect(page).toHaveURL(/\/g\/[0-9a-f-]{36}\/ajustes$/);
  return page.url().split("/g/")[1]?.split("/")[0] ?? "";
}

const invitar = async (page: Page, groupId: string) =>
  (await (await page.request.post(`/api/g/${groupId}/invitaciones`, { data: {} })).json()).code as string;

test("AC-CG-02: sin grupos, /inicio ofrece crear y unirse; crear lleva a los ajustes del grupo", async ({ page }) => {
  await registrar(page, "Noa");
  await expect(page.getByRole("heading", { name: "Hola, Noa" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Crear un grupo" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tengo un código" })).toBeVisible();

  const g = await crearConForm(page, "Noa & Vera", "Pareja");
  // Con grupos, /inicio redirige al último grupo
  await page.goto("/inicio");
  await expect(page).toHaveURL(new RegExp(`/g/${g}/mapa$`));
});

test("AC-CG-04: un anónimo con el link crea su cuenta y queda dentro del grupo", async ({ page, browser }) => {
  await registrar(page, "Vera");
  const g = await crearConForm(page, "Los del depto", "Grupo");
  const code = await invitar(page, g);

  const noa = await otraPersona(browser);
  await noa.page.goto(`/invitar/${code}`);
  await expect(noa.page.getByRole("heading", { name: "Te invitaron a un grupo en SilkLink" })).toBeVisible();
  await expect(noa.page.getByText("Los del depto")).toHaveCount(0); // R-CG-17
  await noa.page.getByRole("link", { name: "Crear cuenta" }).click();
  await expect(noa.page).toHaveURL((url) => url.pathname === "/registro" && url.searchParams.get("next") === `/invitar/${code}`);
  await registrar(noa.page, "Noa", noa.page.url().replace(/^https?:\/\/[^/]+/, ""));
  await expect(noa.page).toHaveURL(new RegExp(`/g/${g}/mapa$`));
  await noa.ctx.close();
});

test("con sesión: B2 muestra el grupo y se une; abrirlo otra vez lleva directo al grupo", async ({ page, browser }) => {
  await registrar(page, "Vera");
  const g = await crearConForm(page, "Los del depto", "Grupo");
  const code = await invitar(page, g);

  const noa = await otraPersona(browser);
  await registrar(noa.page, "Noa");
  await noa.page.goto(`/invitar/${code}`);
  await expect(noa.page.getByText("Vera te invitó a")).toBeVisible();
  await expect(noa.page.getByRole("heading", { name: "Los del depto" })).toBeVisible();
  await expect(noa.page.getByText("Grupo · 1 integrante")).toBeVisible();
  await noa.page.getByRole("button", { name: "Unirme al grupo" }).click();
  await expect(noa.page).toHaveURL(new RegExp(`/g/${g}/mapa$`));
  await expect(noa.page.getByText("Te uniste a Los del depto")).toBeVisible();

  await noa.page.goto(`/invitar/${code}`);
  await expect(noa.page).toHaveURL(new RegExp(`/g/${g}/mapa$`));
  await noa.ctx.close();
});

test("R-CG-21: unirse con el código desde /inicio; un código malo avisa debajo del campo", async ({ page, browser }) => {
  await registrar(page, "Vera");
  const g = await crearConForm(page, "Nosotros", "Pareja");
  const code = await invitar(page, g);

  const noa = await otraPersona(browser);
  await registrar(noa.page, "Noa");
  const campo = noa.page.getByLabel("Código de invitación");
  await campo.fill("zzzz-zzzz");
  await expect(campo).toHaveValue("ZZZZZZZZ");
  await noa.page.getByRole("button", { name: "Unirme" }).click();
  await expect(noa.page.getByText("No encontramos esa invitación.")).toBeVisible();

  await campo.fill(`${code.slice(0, 4).toLowerCase()} ${code.slice(4)}`);
  await noa.page.getByRole("button", { name: "Unirme" }).click();
  await expect(noa.page).toHaveURL(new RegExp(`/g/${g}/mapa$`));
  await noa.ctx.close();
});

test("AC-CG-05 y AC-CG-06: pareja completa e invitación inexistente muestran el motivo", async ({ page, browser }) => {
  await registrar(page, "Vera");
  const g = await crearConForm(page, "Nosotros", "Pareja");
  const primera = await invitar(page, g);
  const segunda = await invitar(page, g);

  const noa = await otraPersona(browser);
  await registrar(noa.page, "Noa");
  await noa.page.goto(`/invitar/${primera}`);
  await noa.page.getByRole("button", { name: "Unirme al grupo" }).click();
  await expect(noa.page).toHaveURL(new RegExp(`/g/${g}/mapa$`));

  const caro = await otraPersona(browser);
  await registrar(caro.page, "Caro");
  await caro.page.goto(`/invitar/${segunda}`);
  await expect(caro.page.getByRole("heading", { name: "El grupo está completo." })).toBeVisible();
  await caro.page.goto("/invitar/ZZZZZZZZ");
  await expect(caro.page.getByRole("heading", { name: "No encontramos esa invitación." })).toBeVisible();
  await caro.page.getByRole("link", { name: "Ir al inicio" }).click();
  await expect(caro.page).toHaveURL(/\/inicio$/);
  await noa.ctx.close();
  await caro.ctx.close();
});
