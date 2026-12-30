import { expect, test, type Browser, type Page } from "@playwright/test";
import type { MapResponse } from "../../shared/api";

// Fase 2, tarea 2.10: AC-MR-01 a AC-MR-06 con dos personas en navegadores separados (spec 02 "Pruebas").
// Cada prueba crea su propia pareja (no toca el grupo del seed ni choca con las otras en paralelo).
// Solo en Chromium de escritorio: los gestos de arrastre del lienzo se prueban con el mouse (T-50).

test.describe.configure({ timeout: 90_000 });
test.skip(({ isMobile }) => isMobile, "arrastres del lienzo con mouse: solo escritorio");

const correo = (n: string) => `e2e-mapa-${n}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@silklink.test`;

async function persona(browser: Browser, baseURL: string, nombre: string) {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const res = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: { email: correo(nombre), password: "silklink123", name: nombre, timezone: "America/Santiago" },
  });
  expect(res.ok(), await res.text()).toBe(true);
  return { ctx, page };
}

/** Ana crea una pareja e invita a Beto; los dos abren el mapa */
async function pareja(browser: Browser, baseURL: string) {
  const ana = await persona(browser, baseURL, "Ana");
  const beto = await persona(browser, baseURL, "Beto");
  const { groupId: g } = await (await ana.page.request.post("/api/grupos", { data: { name: "Ana & Beto", kind: "pareja" } })).json();
  const { code } = await (await ana.page.request.post(`/api/g/${g}/invitaciones`, { data: {} })).json();
  expect((await beto.page.request.post(`/api/invitaciones/${code}/aceptar`)).ok()).toBe(true);
  return { g: g as string, ana: ana.page, beto: beto.page, close: () => Promise.all([ana.ctx.close(), beto.ctx.close()]) };
}

async function recuerdo(page: Page, g: string, title: string, posX: number, posY: number, extra: Record<string, string> = {}) {
  const res = await page.request.post(`/api/g/${g}/recuerdos`, {
    data: { title, happenedOn: "2024-02-10", happenedPrecision: "day", posX, posY, ...extra },
  });
  expect(res.ok(), await res.text()).toBe(true);
  return ((await res.json()) as { id: string }).id;
}

const conectar = async (page: Page, g: string, a: string, b: string) =>
  expect((await page.request.post(`/api/g/${g}/conexiones`, { data: { a, b } })).ok()).toBe(true);

const mapa = async (page: Page, g: string) => (await (await page.request.get(`/api/g/${g}/mapa`)).json()) as MapResponse;

const nodo = (page: Page, title: string) => page.getByRole("button", { name: `Abrir recuerdo: ${title}` });
const hilos = (page: Page) => page.locator(".react-flow__edge");

async function abrirMapa(page: Page, g: string) {
  await page.goto(`/g/${g}/mapa`);
  await expect(page.getByRole("heading", { name: /Nuestro mapa de/ })).toBeVisible();
}

/** PNG de 1600×1200 hecho en el navegador (una foto "real" para el selector) */
async function png(page: Page): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 1200;
    const x = c.getContext("2d");
    if (!x) throw new Error("sin canvas");
    x.fillStyle = "#2F6BB5";
    x.fillRect(0, 0, 1600, 1200);
    return c.toDataURL("image/png").split(",")[1] ?? "";
  });
  return Buffer.from(data, "base64");
}

const centro = async (page: Page, title: string) => {
  const box = await nodo(page, title).boundingBox();
  if (!box) throw new Error(`sin nodo ${title}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test("AC-MR-01 y AC-MR-02: el primer recuerdo con foto va al centro con su portada y la otra persona lo ve en menos de 2 s", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  await abrirMapa(ana, g);
  await abrirMapa(beto, g);

  await ana.getByRole("button", { name: "Agregar el primero" }).click();
  const form = ana.getByRole("dialog");
  await form.getByLabel("Título").fill("Primera cita");
  await form.locator('input[type="file"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: await png(ana) });
  await expect(form.getByText("Achicando…")).toHaveCount(0);
  await form.getByRole("button", { name: "Guardar recuerdo" }).click();
  await expect(form).toBeHidden({ timeout: 20_000 });

  // AC-MR-02: menos de 2 s desde que quedó guardado
  await expect(nodo(beto, "Primera cita")).toBeVisible({ timeout: 2_000 });

  // AC-MR-01: al centro (R-MR-10) y con la miniatura como portada
  const { memories, photos } = await mapa(ana, g);
  expect(memories).toHaveLength(1);
  expect([memories[0]?.posX, memories[0]?.posY]).toEqual([0, 0]);
  expect(photos).toHaveLength(1);
  await expect(nodo(beto, "Primera cita").locator("img")).toHaveAttribute("src", /_thumb\.(webp|jpg)/);
  await close();
});

test("AC-MR-03: arrastrar del asa de un recuerdo a otro los conecta para los dos; repetir no duplica", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  await recuerdo(ana, g, "Asado", -200, 0);
  await recuerdo(ana, g, "Playa", 200, 0);
  await abrirMapa(ana, g);
  await abrirMapa(beto, g);

  const unir = async () => {
    await nodo(ana, "Asado").hover();
    // El asa es solo para mouse o dedo (aria-hidden): se busca dentro del nodo
    const asa = ana.locator(".react-flow__node", { has: nodo(ana, "Asado") }).locator(".react-flow__handle-right");
    const desde = await asa.boundingBox();
    if (!desde) throw new Error("sin asa");
    const hasta = await centro(ana, "Playa");
    await ana.mouse.move(desde.x + desde.width / 2, desde.y + desde.height / 2);
    await ana.mouse.down();
    await ana.mouse.move(hasta.x, hasta.y, { steps: 12 });
    await ana.mouse.up();
  };

  await unir();
  await expect(hilos(ana)).toHaveCount(1);
  await expect(hilos(beto)).toHaveCount(1, { timeout: 5_000 });

  await unir();
  await expect.poll(async () => (await mapa(ana, g)).edges.length).toBe(1);
  await expect(hilos(beto)).toHaveCount(1);
  await close();
});

test("AC-MR-04: la otra persona ve el arrastre en vivo y la posición queda al recargar", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  await recuerdo(ana, g, "Cumple", 0, 0);
  await recuerdo(ana, g, "Viaje", 300, 200);
  await abrirMapa(ana, g);
  await abrirMapa(beto, g);

  const antes = await centro(beto, "Cumple");
  const desde = await centro(ana, "Cumple");
  await ana.mouse.move(desde.x, desde.y);
  await ana.mouse.down();
  await ana.mouse.move(desde.x - 160, desde.y + 120, { steps: 20 });

  // Todavía sin soltar: Beto ya lo ve moverse (R-MR-23)
  await expect.poll(async () => (await centro(beto, "Cumple")).x, { timeout: 3_000 }).toBeLessThan(antes.x - 40);
  await ana.mouse.up();

  await expect.poll(async () => (await mapa(ana, g)).memories.find((m) => m.title === "Cumple")?.posX ?? 0).toBeLessThan(-40);
  const guardado = (await mapa(ana, g)).memories.find((m) => m.title === "Cumple");
  await beto.reload();
  await expect(nodo(beto, "Cumple")).toBeVisible();
  expect((await mapa(beto, g)).memories.find((m) => m.title === "Cumple")).toMatchObject({ posX: guardado?.posX, posY: guardado?.posY });
  await close();
});

test("AC-MR-05: borrar un recuerdo quita sus 2 hilos; restaurarlo desde la papelera los devuelve", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  const centroId = await recuerdo(ana, g, "Mudanza", 0, 0);
  await conectar(ana, g, centroId, await recuerdo(ana, g, "Pintar", -260, 120));
  await conectar(ana, g, centroId, await recuerdo(ana, g, "Plantas", 260, 120));
  await abrirMapa(ana, g);
  await abrirMapa(beto, g);
  await expect(hilos(beto)).toHaveCount(2);

  await nodo(ana, "Mudanza").click();
  await ana.getByRole("button", { name: "Más acciones" }).click();
  await ana.getByRole("menuitem", { name: "Enviar a la papelera" }).click();
  await ana.getByRole("alertdialog").getByRole("button", { name: "Enviar a la papelera" }).click();

  await expect(nodo(beto, "Mudanza")).toHaveCount(0, { timeout: 5_000 });
  await expect(hilos(beto)).toHaveCount(0);

  await ana.goto(`/g/${g}/papelera`);
  const fila = ana.getByRole("listitem").filter({ hasText: "Recuerdo · Mudanza" });
  await expect(fila.getByText("Lo borró Ana")).toBeVisible();
  await fila.getByRole("button", { name: "Restaurar" }).click();
  await expect(ana.getByText("Mudanza volvió a su lugar.")).toBeVisible();

  await expect(nodo(beto, "Mudanza")).toBeVisible({ timeout: 5_000 });
  await expect(hilos(beto)).toHaveCount(2);
  await close();
});

test("AC-MR-06: un recuerdo con precisión año muestra solo el año en el nodo y en el detalle", async ({ browser, baseURL }) => {
  const { g, ana, close } = await pareja(browser, baseURL ?? "");
  await recuerdo(ana, g, "Mochileo", 0, 0, { happenedOn: "2019-01-01", happenedPrecision: "year" });
  await abrirMapa(ana, g);
  await expect(nodo(ana, "Mochileo")).toContainText("2019");
  await nodo(ana, "Mochileo").click();
  const detalle = ana.getByRole("region", { name: "Recuerdo: Mochileo" });
  await expect(detalle.getByText("2019", { exact: true })).toBeVisible();
  await close();
});

test("AC-MR-07: con el filtro por autor, los recuerdos de otros se atenúan y los hilos se siguen viendo", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  const deAna = await recuerdo(ana, g, "Feria", 0, 0);
  const deBeto = await recuerdo(beto, g, "Teatro", 300, 100);
  await conectar(ana, g, deAna, deBeto);
  await abrirMapa(ana, g);
  await expect(hilos(ana)).toHaveCount(1);

  await ana.getByRole("button", { name: /^Quién: todos/ }).click();
  const hoja = ana.getByRole("dialog", { name: "Filtrar recuerdos" });
  await hoja.getByRole("button", { name: "Beto", exact: true }).click();
  await hoja.getByRole("button", { name: "Ver 1 recuerdo" }).click();

  await expect(ana).toHaveURL(new RegExp(`quien=`));
  await expect(ana.getByRole("button", { name: /^Quién: Beto/ })).toBeVisible();
  // El de Ana queda al 20 %; el de Beto, normal; el hilo entre los dos sigue ahí
  await expect(nodo(ana, "Feria")).toHaveCSS("opacity", "0.2");
  await expect(nodo(ana, "Teatro")).toHaveCSS("opacity", "1");
  await expect(hilos(ana)).toHaveCount(1);
  await close();
});
