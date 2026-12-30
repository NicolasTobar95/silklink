import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Fase 1, tarea 1.5: ajustes del grupo (F2). R-CG-11, R-CG-13, R-CG-22..25 y AC-CG-08.
test.describe.configure({ timeout: 60_000 });

const correo = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@silklink.test`;

async function registrar(page: Page, nombre: string) {
  await page.goto("/registro");
  await page.getByLabel("¿Cómo te llamamos?").fill(nombre);
  await page.getByLabel("Correo").fill(correo());
  await page.getByLabel("Contraseña", { exact: true }).fill("silklink123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
}

async function crearGrupo(page: Page, nombre: string, tipo: "Pareja" | "Grupo") {
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByText(tipo, { exact: true }).click();
  await page.getByRole("button", { name: "Crear y obtener invitación" }).click();
  await expect(page).toHaveURL(/\/ajustes$/);
  return page.url().split("/g/")[1]?.split("/")[0] ?? "";
}

/** Código de la invitación activa que muestra la tarjeta ("K7MQ-3XPA" → "K7MQ3XPA") */
async function codigoActivo(page: Page) {
  const texto = await page.getByText(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/).textContent();
  return (texto ?? "").replace("-", "");
}

async function unirse(browser: Browser, nombre: string, code: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await registrar(page, nombre);
  await page.goto(`/invitar/${code}`);
  await page.getByRole("button", { name: "Unirme al grupo" }).click();
  await expect(page).toHaveURL(/\/mapa$/);
  return { ctx, page };
}

test("invitación activa: nueva con opciones en grupo y revocar (R-CG-15, R-CG-22)", async ({ page }) => {
  await registrar(page, "Vera");
  await crearGrupo(page, "Los del depto", "Grupo");
  await expect(page.getByText("0 de 10 usos")).toBeVisible();

  await page.getByRole("button", { name: "Nueva invitación" }).click();
  const dialogo = page.getByRole("dialog", { name: "Nueva invitación" });
  await dialogo.getByLabel("Usos").fill("3");
  await dialogo.getByLabel("Días").fill("2");
  await dialogo.getByRole("button", { name: "Crear invitación" }).click();
  await expect(page.getByText("0 de 3 usos")).toBeVisible();

  // Al revocar la más nueva, queda a la vista la anterior
  await page.getByRole("button", { name: "Revocar" }).click();
  await expect(page.getByText("0 de 10 usos")).toBeVisible();
  await page.getByRole("button", { name: "Revocar" }).click();
  await expect(page.getByRole("button", { name: "Crear invitación" })).toBeVisible();
});

test("renombrar y pareja completa (R-CG-11)", async ({ page, browser, isMobile }) => {
  await registrar(page, "Vera");
  const g = await crearGrupo(page, "Nosotros", "Pareja");
  const code = await codigoActivo(page);
  const noa = await unirse(browser, "Noa", code);

  await page.reload();
  await expect(page.getByRole("heading", { name: "La pareja está completa" })).toBeVisible();
  await expect(page.getByText("Integrantes 2 de 2")).toBeVisible();

  const nombre = page.getByLabel("Nombre del grupo");
  await nombre.fill("Vera y Noa");
  if (isMobile) await nombre.blur();
  else await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Nombre guardado")).toBeVisible();
  // Noa lo ve en su selector de grupo (el socket avisa del cambio)
  await noa.page.goto(`/g/${g}/mapa`);
  await expect(noa.page.getByRole("button", { name: /Cambiar de grupo/ })).toContainText("Vera y Noa");

  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  await noa.ctx.close();
});

test("AC-CG-08: a quien quitan mientras mira el grupo lo saca a /inicio con el aviso", async ({ page, browser }) => {
  await registrar(page, "Vera");
  const g = await crearGrupo(page, "Nosotros", "Pareja");
  const noa = await unirse(browser, "Noa", await codigoActivo(page));
  await expect(noa.page).toHaveURL(new RegExp(`/g/${g}/mapa$`));

  await page.reload();
  await page.getByRole("button", { name: "Quitar del grupo" }).click();
  const confirmar = page.getByRole("alertdialog", { name: "¿Quitar a Noa?" });
  await expect(confirmar.getByText("Lo que creó se queda en el grupo.")).toBeVisible();
  await confirmar.getByRole("button", { name: "Quitar del grupo" }).click();
  await expect(page.getByText("Integrantes 1 de 2")).toBeVisible();

  await expect(noa.page).toHaveURL(/\/inicio$/);
  await expect(noa.page.getByText("Ya no eres parte de este grupo.")).toBeVisible();
  await noa.ctx.close();
});

test("salir y archivar llevan a /inicio (R-CG-13, R-CG-23)", async ({ page, browser }) => {
  await registrar(page, "Vera");
  await crearGrupo(page, "Los del depto", "Grupo");
  const noa = await unirse(browser, "Noa", await codigoActivo(page));
  await noa.page.goto(noa.page.url().replace(/\/mapa$/, "/ajustes"));
  await expect(noa.page.getByRole("button", { name: "Archivar grupo" })).toHaveCount(0);
  await noa.page.getByRole("button", { name: "Salir del grupo" }).click();
  await noa.page.getByRole("alertdialog").getByRole("button", { name: "Salir del grupo" }).click();
  await expect(noa.page).toHaveURL(/\/inicio$/);
  await expect(noa.page.getByRole("heading", { name: "Crear un grupo" })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Archivar grupo" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archivar grupo" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByRole("heading", { name: "Crear un grupo" })).toBeVisible();
  await noa.ctx.close();
});
