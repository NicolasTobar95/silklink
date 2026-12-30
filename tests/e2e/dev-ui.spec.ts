import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Fase 0, tarea 0.2: el catálogo de componentes no tiene problemas de accesibilidad (WCAG 2.1 AA)
// y no se desborda a 360 px (AC-PL-06).

test.describe("/dev/ui", () => {
  test("sin violaciones de accesibilidad", async ({ page }) => {
    await page.goto("/dev/ui");
    await expect(page.getByRole("heading", { name: /Pastel/ })).toBeVisible();
    const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const resumen = result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
    expect(resumen).toEqual([]);
  });

  test("sin desplazamiento horizontal a 360 px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/dev/ui");
    await expect(page.getByRole("heading", { name: /Pastel/ })).toBeVisible();
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scroll).toBeLessThanOrEqual(360);
  });

  test("los controles responden al teclado", async ({ page }) => {
    await page.goto("/dev/ui");
    const tabs = page.getByRole("tablist", { name: "Tipo de catálogo" });
    await tabs.getByRole("tab", { name: "Pelis" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.getByRole("tab", { name: "Series" })).toHaveAttribute("aria-selected", "true");
    await expect(tabs.getByRole("tab", { name: "Series" })).toBeFocused();

    const sw = page.getByRole("switch", { name: /Recordatorios de planes/ });
    await expect(sw).toBeChecked();
    await sw.press("Space");
    await expect(sw).not.toBeChecked();

    await page.getByRole("button", { name: "Abrir diálogo" }).click();
    const dialog = page.getByRole("alertdialog", { name: "¿Enviar a la papelera?" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Abrir diálogo" })).toBeFocused();
  });
});
