import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Fase 1, tarea 1.7: Instalar (F4) y banner de instalación. R-PL-08, R-PN-20.
test.describe.configure({ timeout: 60_000 });

const correo = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@silklink.test`;

async function grupoNuevo(page: Page) {
  await page.goto("/registro");
  await page.getByLabel("¿Cómo te llamamos?").fill("Noa");
  await page.getByLabel("Correo").fill(correo());
  await page.getByLabel("Contraseña", { exact: true }).fill("silklink123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  await page.getByLabel("Nombre").fill("Noa & Vera");
  await page.getByText("Pareja", { exact: true }).click();
  await page.getByRole("button", { name: "Crear y obtener invitación" }).click();
  await expect(page).toHaveURL(/\/ajustes$/);
}

/** Chromium dispara beforeinstallprompt solo con criterios de instalación reales: aquí se simula */
async function simularPrompt(page: Page) {
  await page.evaluate(() => {
    const e = new Event("beforeinstallprompt", { cancelable: true }) as Event & Record<string, unknown>;
    e.prompt = async () => {
      (window as unknown as Record<string, boolean>).__prompt = true;
    };
    e.userChoice = Promise.resolve({ outcome: "accepted" });
    window.dispatchEvent(e);
  });
}

const banner = (page: Page) => page.getByRole("status").filter({ hasText: "Instala SilkLink para recibir los recordatorios." });

test.describe("Android y escritorio", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "beforeinstallprompt solo existe en Chromium");

  test("/instalar: sin diálogo nativo explica el menú; con él, el botón lo abre", async ({ page }) => {
    await page.goto("/instalar");
    await expect(page.getByRole("heading", { name: "Instala SilkLink" })).toBeVisible();
    await expect(page.getByText("Usa el menú del navegador y elige Instalar app.")).toBeVisible();

    await simularPrompt(page);
    await page.getByRole("button", { name: "Instalar SilkLink" }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as Record<string, boolean>).__prompt)).toBe(true);
    await expect(page.getByText("¡Listo! Abre SilkLink desde su ícono.")).toBeVisible();

    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations).toEqual([]);
  });

  test("banner: aparece con el diálogo nativo, se descarta y no vuelve en 30 días (R-PL-08)", async ({ page }) => {
    await grupoNuevo(page);
    await expect(banner(page)).toHaveCount(0);
    await simularPrompt(page);
    await expect(banner(page)).toBeVisible();

    await page.getByRole("button", { name: "Ocultar aviso de instalación" }).click();
    await expect(banner(page)).toHaveCount(0);

    await page.reload();
    await simularPrompt(page);
    await expect(page.getByRole("heading", { name: "Ajustes del grupo" })).toBeVisible();
    await expect(banner(page)).toHaveCount(0);

    // Pasados 30 días vuelve a aparecer
    await page.evaluate(() => localStorage.setItem("silklink:instalar-descartado", String(Date.now() - 31 * 24 * 60 * 60 * 1000)));
    await page.reload();
    await simularPrompt(page);
    await expect(banner(page)).toBeVisible();
    await banner(page).getByRole("button", { name: "Instalar" }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as Record<string, boolean>).__prompt)).toBe(true);
  });
});

test.describe("iPhone", () => {
  test.skip(({ browserName }) => browserName !== "webkit", "guía para Safari de iOS");

  test("/instalar muestra los tres pasos (R-PN-20)", async ({ page }) => {
    await page.goto("/instalar");
    await expect(page.getByRole("heading", { name: "Instala SilkLink en tu iPhone" })).toBeVisible();
    const pasos = page.getByRole("listitem");
    await expect(pasos).toHaveCount(3);
    await expect(pasos.nth(0)).toContainText("Toca Compartir");
    await expect(pasos.nth(1)).toContainText("Agregar a inicio");
    await expect(pasos.nth(2)).toContainText("Ábrela desde el ícono");
    await expect(page.getByText("Requiere iOS 16.4 o superior.")).toBeVisible();
    await expect(page.getByText("Abre esta página en Safari para instalarla.")).toHaveCount(0);

    const dir = process.env.CAPTURAS;
    if (dir) await page.screenshot({ path: `${dir}/instalar-iphone.png` });
    await page.getByRole("button", { name: "Ahora no" }).click();
    await expect(page).toHaveURL(/\/(inicio|entrar)/);
  });

  test("banner con la guía en el grupo", async ({ page }) => {
    await grupoNuevo(page);
    await expect(banner(page)).toBeVisible();
    const dir = process.env.CAPTURAS;
    if (dir) await page.screenshot({ path: `${dir}/banner-iphone.png` });
    await banner(page).getByRole("link", { name: "Cómo instalar" }).click();
    await expect(page).toHaveURL(/\/instalar$/);
    await page.getByRole("button", { name: "Ahora no" }).click();
    await expect(page).toHaveURL(/\/ajustes$/);
  });
});
