import { expect, test, type Browser, type Page } from "@playwright/test";
import type { GroupItemsResponse, LibraryResponse, MapResponse } from "../../shared/api";
import { tmdb } from "../fixtures/catalogo";

// Fase 3, tarea 3.9: AC-CA-01 a AC-CA-06 (spec 03 "Pruebas obligatorias"). Cada prueba crea su propia pareja.
// TMDB e IGDB no se llaman nunca: el servidor de Playwright corre con EXTERNO_SIMULADO=1 y el Worker responde con
// las respuestas grabadas de tests/fixtures/catalogo.ts (T-59, T-65), las mismas que usan MSW y las del Worker.
// Solo en Chromium de escritorio (T-64).

test.describe.configure({ timeout: 90_000 });
test.skip(({ isMobile }) => isMobile, "dos navegadores y arrastres: solo escritorio");

const correo = (n: string) => `e2e-cat-${n}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@silklink.test`;

async function persona(browser: Browser, baseURL: string, nombre: string) {
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
  // Estas pruebas usan la tarjeta completa (notas y píldora de estado): vista Detalles (T-95)
  await ctx.addInitScript(() => localStorage.setItem("silklink:vista-catalogo", "detalles"));
  const page = await ctx.newPage();
  const res = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: { email: correo(nombre), password: "silklink123", name: nombre, timezone: "America/Santiago" },
  });
  expect(res.ok(), await res.text()).toBe(true);
  return { ctx, page };
}

async function grupo(page: Page, name: string, kind: "pareja" | "grupo" = "pareja") {
  const res = await page.request.post("/api/grupos", { data: { name, kind } });
  expect(res.ok(), await res.text()).toBe(true);
  return ((await res.json()) as { groupId: string }).groupId;
}

/** Ana crea una pareja e invita a Beto */
async function pareja(browser: Browser, baseURL: string) {
  const ana = await persona(browser, baseURL, "Ana");
  const beto = await persona(browser, baseURL, "Beto");
  const g = await grupo(ana.page, "Ana & Beto");
  const { code } = await (await ana.page.request.post(`/api/g/${g}/invitaciones`, { data: {} })).json();
  expect((await beto.page.request.post(`/api/invitaciones/${code}/aceptar`)).ok()).toBe(true);
  return { g, ana: ana.page, beto: beto.page, close: () => Promise.all([ana.ctx.close(), beto.ctx.close()]) };
}

/** Importa Superman (1978, TMDB 1924) y lo agrega a la lista del grupo */
async function superman(page: Page, g: string) {
  const imp = await page.request.post("/api/catalogo/importar", { data: { source: "tmdb", externalId: "1924", mediaType: "movie" } });
  expect(imp.ok(), await imp.text()).toBe(true);
  const { catalogItemId } = (await imp.json()) as { catalogItemId: string };
  const add = await page.request.post(`/api/g/${g}/catalogo`, { data: { catalogItemId } });
  expect(add.ok(), await add.text()).toBe(true);
  return { catalogItemId, groupItemId: ((await add.json()) as { groupItemId: string }).groupItemId };
}

const lista = async (page: Page, g: string) => (await (await page.request.get(`/api/g/${g}/catalogo`)).json()) as GroupItemsResponse;
const biblioteca = async (page: Page) => (await (await page.request.get("/api/biblioteca?tipo=movie")).json()) as LibraryResponse;

async function abrirCatalogo(page: Page, g: string) {
  await page.goto(`/g/${g}/catalogo?tipo=movie`);
  await expect(page.getByRole("heading", { name: /Lo que queremos/ })).toBeVisible();
}

/** PNG de 600×900 hecho en el navegador (una portada "real") */
async function png(page: Page): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 900;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#7B5EA7";
      ctx.fillRect(0, 0, 600, 900);
    }
    return c.toDataURL("image/png").split(",")[1] ?? "";
  });
  return Buffer.from(data, "base64");
}

test("AC-CA-01: buscar \"superman\" muestra póster y año, y al elegir uno se escoge entre varias imágenes", async ({ browser, baseURL }) => {
  const { g, ana, close } = await pareja(browser, baseURL ?? "");
  await ana.goto(`/g/${g}/catalogo?tipo=movie&agregar=buscar`);
  // El foco ya está en el buscador al abrir
  await expect(ana.getByRole("searchbox", { name: "Buscar peli" })).toBeFocused();
  await ana.keyboard.type("superman");

  const resultados = ana.getByRole("list", { name: "Resultados" });
  const de1978 = resultados.getByRole("button", { name: /Superman.*1978/ });
  await expect(de1978).toBeVisible();
  await expect(de1978.getByRole("img", { name: "Póster de Superman" })).toBeVisible();

  await de1978.click();
  const imagenes = ana.getByRole("radiogroup", { name: "Elige la imagen" });
  await expect(imagenes.getByRole("radio", { name: "Imagen por defecto" })).toBeChecked();
  await imagenes.getByRole("radio", { name: "Imagen 3" }).click();
  await expect(imagenes.getByRole("radio", { name: "Imagen 3" })).toBeChecked();

  await ana.getByRole("button", { name: "Agregar a la lista" }).click();
  await expect(ana.getByText("Agregado a la lista")).toBeVisible();
  const { items } = await lista(ana, g);
  expect(items.map((i) => i.item.title)).toEqual(["Superman"]);
  // La imagen elegida queda como la de este grupo: la 3.ª opción es el 2.º póster de la grabación (el por
  // defecto va primero)
  expect(items[0]?.customImageUrl).toBe(`https://image.tmdb.org/t/p/w500${tmdb.movie1924Images.posters[1]?.file_path ?? ""}`);
  await close();
});

test("AC-CA-02: marcar \"Vista\" cambia para todo el grupo y no toca bibliotecas ni otros grupos", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  const { catalogItemId } = await superman(ana, g);
  // Ana lo tiene pendiente en su biblioteca y en otro grupo suyo
  expect((await ana.request.put(`/api/biblioteca/${catalogItemId}`, { data: { status: "pending" } })).ok()).toBe(true);
  const otro = await grupo(ana, "Amigas", "grupo");
  expect((await ana.request.post(`/api/g/${otro}/catalogo`, { data: { catalogItemId } })).ok()).toBe(true);

  await abrirCatalogo(ana, g);
  await abrirCatalogo(beto, g);
  await beto.getByRole("button", { name: "Estado: Pendiente. Cambiar estado de Superman" }).click();
  await beto.getByRole("menuitemradio", { name: "Vista" }).click();

  // Ana, con la lista abierta, lo ve cambiar (tiempo real)
  await expect(ana.getByRole("button", { name: "Estado: Vista. Cambiar estado de Superman" })).toBeVisible({ timeout: 2_000 });
  expect((await biblioteca(ana)).items.map((i) => i.status)).toEqual(["pending"]);
  expect((await lista(ana, otro)).items.map((i) => i.status)).toEqual(["pending"]);
  await close();
});

test("AC-CA-03: evaluar con 4 estrellas desde el grupo lo lleva a \"Evaluadas\" sin estado y se ve en todos sus grupos", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  const { catalogItemId } = await superman(ana, g);
  const otro = await grupo(beto, "Familia", "grupo");
  expect((await beto.request.post(`/api/g/${otro}/catalogo`, { data: { catalogItemId } })).ok()).toBe(true);

  await abrirCatalogo(beto, g);
  await beto.getByRole("button", { name: "Tu nota de Superman: sin evaluar. Evaluar" }).click();
  const estrellas = beto.getByRole("slider", { name: "Tu nota de Superman" });
  await estrellas.focus();
  await estrellas.press("End");
  await estrellas.press("ArrowLeft");
  await estrellas.press("ArrowLeft");
  await expect(estrellas).toHaveAttribute("aria-valuenow", "4");
  await beto.keyboard.press("Escape");
  await expect(beto.getByRole("button", { name: "Tu nota de Superman: 4 de 5 estrellas. Evaluar" })).toBeVisible();

  await beto.goto("/biblioteca?mia=si");
  const tarjeta = beto.getByRole("link", { name: /Superman/ });
  await expect(tarjeta).toContainText("Sin estado");
  await expect(tarjeta).toContainText("4");

  await abrirCatalogo(beto, otro);
  await expect(beto.getByRole("button", { name: "Tu nota de Superman: 4 de 5 estrellas. Evaluar" })).toBeVisible();
  await close();
});

test("AC-CA-04: cambiar la nota de 4 a 3,5 desde la ficha se ve en el grupo en menos de 2 s", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  const { catalogItemId } = await superman(ana, g);
  expect((await ana.request.put(`/api/notas/${catalogItemId}`, { data: { rating: 4 } })).ok()).toBe(true);
  expect((await beto.request.put(`/api/notas/${catalogItemId}`, { data: { rating: 5 } })).ok()).toBe(true);

  await abrirCatalogo(beto, g);
  await expect(beto.getByRole("img", { name: "Ana: 4 de 5 estrellas" })).toBeVisible();
  await expect(beto.getByRole("img", { name: "Promedio del grupo: 4,5 de 5 estrellas" })).toBeVisible();

  await ana.goto(`/item/${catalogItemId}`);
  const estrellas = ana.getByRole("slider", { name: "Tu nota" });
  await expect(estrellas).toHaveAttribute("aria-valuenow", "4");
  const guardado = ana.waitForResponse((r) => r.url().endsWith(`/api/notas/${catalogItemId}`) && r.request().method() === "PUT");
  await estrellas.focus();
  await estrellas.press("ArrowLeft");
  await guardado;

  await expect(beto.getByRole("img", { name: "Ana: 3,5 de 5 estrellas" })).toBeVisible({ timeout: 2_000 });
  // (3,5 + 5) / 2 = 4,25 → 4,3 (un decimal, como el Worker)
  await expect(beto.getByRole("img", { name: "Promedio del grupo: 4,3 de 5 estrellas" })).toBeVisible({ timeout: 2_000 });
  await close();
});

test("AC-CA-06: un item que no está en las APIs se crea a mano con año e imagen propia y se vincula desde un recuerdo", async ({ browser, baseURL }) => {
  const { g, ana, close } = await pareja(browser, baseURL ?? "");
  await ana.goto(`/g/${g}/catalogo?tipo=movie&agregar=buscar`);
  await ana.getByRole("searchbox", { name: "Buscar peli" }).fill("cortometraje de la abuela");
  await ana.getByRole("button", { name: "Agrégalo a mano" }).first().click();

  await ana.getByLabel("Título").fill("El corto de la abuela");
  await ana.getByLabel("Año").fill("1994");
  await ana.locator('input[type="file"]').setInputFiles({ name: "portada.png", mimeType: "image/png", buffer: await png(ana) });
  await expect(ana.getByRole("button", { name: "Cambiar portada" })).toBeVisible();
  await ana.getByRole("button", { name: "Agregar a la lista" }).click();
  await expect(ana.getByText("Agregado a la lista")).toBeVisible();

  const item = (await lista(ana, g)).items.find((i) => i.item.title === "El corto de la abuela");
  expect(item?.item.source).toBe("manual");
  expect(item?.item.year).toBe(1994);
  expect(item?.item.imageUrl).toBeTruthy();

  // Se vincula desde un recuerdo nuevo
  await ana.goto(`/g/${g}/mapa?nuevo=1`);
  await ana.getByRole("dialog").getByLabel("Título").fill("Tarde con la abuela");
  await ana.getByText("Lugares, pelis o juegos").locator("..").getByRole("button", { name: "Agregar" }).click();
  await ana.getByRole("button", { name: /El corto de la abuela.*1994/ }).click();
  await ana.getByRole("button", { name: "Guardar" }).click();
  await expect(ana).toHaveURL(/[?&]r=/);

  const mapa = (await (await ana.request.get(`/api/g/${g}/mapa`)).json()) as MapResponse;
  const recuerdo = mapa.memories.find((m) => m.title === "Tarde con la abuela");
  expect(mapa.links.filter((l) => l.memoryId === recuerdo?.id).map((l) => l.groupItemId)).toEqual([item?.id]);
  await close();
});

test("AC-CA-05: lo que Ana evalúa solo en su biblioteca no aparece en ninguna respuesta que vea Beto", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  const imp = await ana.request.post("/api/catalogo/importar", { data: { source: "tmdb", externalId: "1061474", mediaType: "movie" } });
  const { catalogItemId } = (await imp.json()) as { catalogItemId: string };
  expect((await ana.request.put(`/api/notas/${catalogItemId}`, { data: { rating: 4.5 } })).ok()).toBe(true);

  // Lo que la SPA de Beto pide: la lista del grupo, su biblioteca y la ficha del item (si adivinara el id)
  const respuestas = [
    await (await beto.request.get(`/api/g/${g}/catalogo`)).text(),
    await (await beto.request.get("/api/biblioteca?tipo=movie")).text(),
    await (await beto.request.get(`/api/catalogo/${catalogItemId}`)).text(),
  ];
  expect(respuestas[0]).not.toContain(catalogItemId);
  expect(respuestas[1]).not.toContain(catalogItemId);
  // La ficha es pública como dato del catálogo, pero "mine" y "groups" son solo de Beto: ni la nota ni el nombre de Ana
  const ficha = JSON.parse(respuestas[2] ?? "{}") as { mine: { rating: number | null; inLibrary: boolean }; groups: unknown[] };
  expect(ficha.mine).toMatchObject({ rating: null, inLibrary: false });
  expect(ficha.groups).toEqual([]);
  expect(respuestas.join("")).not.toMatch(/4\.5|Ana/);
  await close();
});

test("R-CA-26: si Beto agrega lo que Ana evaluó solo para ella, su nota sigue oculta hasta que Ana la muestra", async ({ browser, baseURL }) => {
  const { g, ana, beto, close } = await pareja(browser, baseURL ?? "");
  const imp = await ana.request.post("/api/catalogo/importar", { data: { source: "tmdb", externalId: "1924", mediaType: "movie" } });
  const { catalogItemId } = (await imp.json()) as { catalogItemId: string };
  expect((await ana.request.put(`/api/notas/${catalogItemId}`, { data: { rating: 4.5 } })).ok()).toBe(true);
  await ana.waitForTimeout(5);
  expect((await beto.request.post(`/api/g/${g}/catalogo`, { data: { catalogItemId } })).ok()).toBe(true);

  // El sondeo no funciona: Beto ve a Ana sin evaluar y sin promedio
  await abrirCatalogo(beto, g);
  await expect(beto.getByRole("img", { name: "Ana: sin evaluar" })).toBeVisible();
  // Sin promedio se ven las 5 estrellas vacías (T-99)
  await expect(beto.getByRole("img", { name: "Promedio del grupo: sin evaluar" })).toBeVisible();

  // Ana ve "sin evaluar" en su chip, abre el popover y la muestra
  await abrirCatalogo(ana, g);
  await ana.getByRole("button", { name: "Tu nota de Superman: sin evaluar. Evaluar" }).click();
  await expect(ana.getByText("Tu nota todavía no se ve en este grupo")).toBeVisible();
  await expect(ana.getByRole("slider", { name: "Tu nota de Superman" })).toHaveAttribute("aria-valuenow", "4.5");
  await ana.getByRole("button", { name: "Mostrarla" }).click();
  await expect(ana.getByRole("button", { name: "Tu nota de Superman: 4,5 de 5 estrellas. Evaluar" })).toBeVisible();

  await expect(beto.getByRole("img", { name: "Ana: 4,5 de 5 estrellas" })).toBeVisible({ timeout: 2_000 });
  await close();
});
