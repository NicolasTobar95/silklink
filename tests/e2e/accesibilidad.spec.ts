import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Fase 5, tareas 5.4 y 5.5: axe en las pantallas principales (cero violaciones "serious" o "critical", R-PL-05)
// y AC-PL-06 (a 360 px ninguna ruta tiene scroll horizontal). Una pareja propia con un poco de todo.

test.describe.configure({ timeout: 180_000 });

const correo = (n: string) => `e2e-a11y-${n}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@silklink.test`;

async function pareja(browser: Browser, baseURL: string, viewport?: { width: number; height: number }) {
  const ctx = await browser.newContext({ baseURL, ...(viewport ? { viewport } : {}) });
  const page = await ctx.newPage();
  const ana = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: { email: correo("ana"), password: "silklink123", name: "Ana", timezone: "America/Santiago" },
  });
  expect(ana.ok(), await ana.text()).toBe(true);
  const { groupId: g } = (await (await page.request.post("/api/grupos", { data: { name: "Ana & Beto", kind: "pareja" } })).json()) as { groupId: string };
  const r = await page.request.post(`/api/g/${g}/recuerdos`, { data: { title: "Viaje a Pucón", body: "Volcán", happenedOn: "2024-02-10", happenedPrecision: "day", posX: 0, posY: 0 } });
  const memoryId = ((await r.json()) as { id: string }).id;
  await page.request.post(`/api/g/${g}/recuerdos`, { data: { title: "Asado", happenedOn: "2023-12-24", happenedPrecision: "day", posX: 260, posY: 40 } });
  const { catalogItemId } = (await (await page.request.post("/api/catalogo/manual", { data: { mediaType: "movie", title: "Amélie", year: 2001 } })).json()) as { catalogItemId: string };
  await page.request.post(`/api/g/${g}/catalogo`, { data: { catalogItemId } });
  await page.request.post(`/api/g/${g}/planes`, { data: { title: "Cine en casa", startsAt: Date.now() + 3 * 86_400_000, reminderOffsets: [60] } });
  return { ctx, page, g, memoryId, catalogItemId };
}

const rutas = (g: string, memoryId: string, catalogItemId: string) => [
  "/inicio",
  `/g/${g}/mapa`,
  `/g/${g}/mapa?r=${memoryId}`,
  `/g/${g}/mapa?vista=lista`,
  `/g/${g}/mapa?filtros=1`,
  `/g/${g}/catalogo`,
  `/g/${g}/planes`,
  `/g/${g}/planes/nuevo`,
  `/g/${g}/actividad`,
  `/g/${g}/papelera`,
  `/g/${g}/ajustes`,
  `/g/${g}/mas`,
  "/biblioteca",
  `/item/${catalogItemId}`,
  "/ajustes",
  "/instalar",
  "/ruta-que-no-existe",
];

/** Espera a que la ruta diferida termine de cargar (sin esqueletos ocupados) */
async function abrir(page: Page, path: string) {
  await page.goto(path);
  // El formulario de plan en móvil va en un portal a pantalla completa, fuera de <main>
  await expect(page.locator("main, [role=dialog], form").filter({ visible: true }).first(), path).toBeVisible();
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0, { timeout: 15_000 });
}

async function violaciones(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return r.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
}

test("axe: sin violaciones serias ni críticas en las pantallas principales (R-PL-05)", async ({ browser, baseURL, isMobile }) => {
  const { ctx, page, g, memoryId, catalogItemId } = await pareja(browser, baseURL ?? "", isMobile ? undefined : { width: 1440, height: 900 });
  const errores: string[] = [];
  for (const path of rutas(g, memoryId, catalogItemId)) {
    await abrir(page, path);
    for (const v of await violaciones(page)) errores.push(`${path} → ${v}`);
  }
  await ctx.close();

  // Sin sesión: entrar y registro
  const anon = await browser.newContext({ baseURL: baseURL ?? "" });
  const p = await anon.newPage();
  for (const path of ["/entrar", "/registro"]) {
    await abrir(p, path);
    for (const v of await violaciones(p)) errores.push(`${path} → ${v}`);
  }
  await anon.close();
  expect(errores).toEqual([]);
});

test("AC-PL-06: a 360 px ninguna ruta tiene scroll horizontal", async ({ browser, baseURL, isMobile }) => {
  test.skip(isMobile, "se fija el ancho a mano en Chromium");
  const { ctx, page, g, memoryId, catalogItemId } = await pareja(browser, baseURL ?? "", { width: 360, height: 780 });
  const anchas: string[] = [];
  for (const path of [...rutas(g, memoryId, catalogItemId), "/entrar", "/registro"]) {
    await abrir(page, path);
    const ancho = await page.evaluate(() => document.documentElement.scrollWidth);
    if (ancho > 360) anchas.push(`${path}: ${ancho}px`);
  }
  await ctx.close();
  expect(anchas).toEqual([]);
});

test("teclado: Esc cierra hojas y popovers y el foco vuelve a quien los abrió (R-PL-05)", async ({ browser, baseURL, isMobile }) => {
  test.skip(isMobile, "teclado físico: solo escritorio");
  const { ctx, page, g } = await pareja(browser, baseURL ?? "", { width: 1440, height: 900 });

  // C7 · Filtros del mapa
  await abrir(page, `/g/${g}/mapa`);
  const quien = page.getByRole("button", { name: /^Quién: todos/ });
  await quien.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Filtrar recuerdos" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(quien).toBeFocused();

  // Popover de la nota en el catálogo, en la vista Detalles (T-95)
  await page.evaluate(() => localStorage.setItem("silklink:vista-catalogo", "detalles"));
  await abrir(page, `/g/${g}/catalogo`);
  const nota = page.getByRole("button", { name: /^Tu nota de Amélie/ });
  await nota.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("slider", { name: "Tu nota de Amélie" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("slider")).toHaveCount(0);
  await expect(nota).toBeFocused();
  await ctx.close();
});

test("sin conexión: el banner empuja la pantalla y no tapa la cabecera (G, R-PL-07)", async ({ browser, baseURL, isMobile }) => {
  const { ctx, page, g } = await pareja(browser, baseURL ?? "", isMobile ? undefined : { width: 1440, height: 900 });
  const banner = page.getByRole("status").filter({ hasText: "Sin conexión" });
  // Una pantalla de flujo normal (catálogo), una a pantalla completa (mapa) y el formulario en un portal (plan nuevo)
  for (const [path, cabecera] of [
    [`/g/${g}/catalogo`, page.getByRole("heading", { level: 1 }).first()],
    // En el lienzo móvil no hay h1: arriba va el selector de grupo
    [`/g/${g}/mapa`, isMobile ? page.getByRole("button", { name: /^Cambiar de grupo/ }).first() : page.getByRole("heading", { level: 1 }).first()],
    [`/g/${g}/planes/nuevo`, page.locator("form").first()],
  ] as const) {
    await abrir(page, path);
    await ctx.setOffline(true);
    await expect(banner).toBeVisible();
    const b = await banner.boundingBox();
    const h = await cabecera.boundingBox({ timeout: 10_000 });
    expect(b && h && h.y >= b.y + b.height - 1, `${path}: la cabecera queda bajo el banner`).toBe(true);
    await ctx.setOffline(false);
    await expect(banner).toHaveCount(0);
  }
  await ctx.close();
});
