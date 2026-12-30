import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Fase 1, tarea 1.3: cascarón del grupo (barra inferior en móvil, barra lateral en escritorio, selector de grupo).
// Los grupos se crean por la API con la sesión del navegador: las pantallas de crear llegan en la 1.4.

async function entrarConDosGrupos(page: Page) {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@silklink.test`;
  await page.goto("/registro");
  await page.getByLabel("¿Cómo te llamamos?").fill("Noa");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("silklink123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  const crear = async (name: string, kind: string) =>
    (await (await page.request.post("/api/grupos", { data: { name, kind } })).json()).groupId as string;
  const pareja = await crear("Noa & Vera", "pareja");
  const grupo = await crear("Los del depto", "grupo");
  return { pareja, grupo };
}

test("móvil: barra inferior, selector de grupo y Más", async ({ page, isMobile }) => {
  test.skip(!isMobile, "solo móvil");
  const { pareja, grupo } = await entrarConDosGrupos(page);
  await page.goto(`/g/${pareja}`);
  await expect(page).toHaveURL(new RegExp(`/g/${pareja}/mapa$`));

  const nav = page.getByRole("navigation", { name: "Secciones del grupo" });
  await expect(nav.getByRole("link", { name: "Mapa" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Catálogo" }).click();
  await expect(page.getByRole("heading", { name: "Lo que queremos ver" })).toBeVisible();

  await page.getByRole("button", { name: /Cambiar de grupo/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Los del depto/ }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${grupo}/mapa$`));
  // R-CG-12: se guarda el último grupo
  await expect.poll(async () => (await (await page.request.get("/api/me")).json()).profile.lastGroupId).toBe(grupo);

  await nav.getByRole("link", { name: "Más" }).click();
  await expect(page.getByRole("link", { name: /Ajustes del grupo/ })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} ${n.failureSummary ?? ""}`).join(" | ")}`)).toEqual([]);
});

test("escritorio: barra lateral, menú de grupos y Más redirige al mapa", async ({ page, isMobile }) => {
  test.skip(isMobile, "solo escritorio");
  await page.setViewportSize({ width: 1440, height: 900 });
  const { pareja, grupo } = await entrarConDosGrupos(page);
  await page.goto(`/g/${pareja}/mas`);
  await expect(page).toHaveURL(new RegExp(`/g/${pareja}/mapa$`));

  await expect(page.getByRole("navigation", { name: "Secciones del grupo" }).getByRole("link", { name: "Actividad" })).toBeVisible();
  await page.getByRole("button", { name: /Cambiar de grupo/ }).click();
  await page.getByRole("menuitem", { name: /Los del depto/ }).click();
  await expect(page).toHaveURL(new RegExp(`/g/${grupo}/mapa$`));

  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => `${n.target.join(" ")} ${n.failureSummary ?? ""}`).join(" | ")}`)).toEqual([]);
});

test("un grupo ajeno manda a /inicio con el aviso, y de ahí a su último grupo", async ({ page }) => {
  const { grupo } = await entrarConDosGrupos(page);
  await page.goto(`/g/${crypto.randomUUID()}/mapa`);
  await expect(page).toHaveURL(new RegExp(`/g/${grupo}/mapa$`));
  await expect(page.getByText("Ya no eres parte de este grupo.")).toBeVisible();
});
