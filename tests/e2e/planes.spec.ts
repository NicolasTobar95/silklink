import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test, type Browser } from "@playwright/test";
import type { MapResponse, PlansResponse } from "../../shared/api";

// Fase 4, tarea 4.8: AC-PN-01, AC-PN-02 y AC-PN-04 desde la UI, con la comprobación de los recordatorios en la
// D1 local (ninguna ruta los devuelve). Cada prueba crea su propia pareja.

test.describe.configure({ timeout: 90_000 });

const WRANGLER = fileURLToPath(new URL("../../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const correo = (n: string) => `e2e-planes-${n}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@silklink.test`;
const MIN = 60_000;

/** Consulta a la D1 local con wrangler, sin shell (en Windows rompería las comillas). Solo ids generados aquí. */
function d1<T>(sql: string, intentos = 4): T[] {
  let out: string;
  try {
    out = execFileSync(process.execPath, [WRANGLER, "d1", "execute", "DB", "--local", "--json", "--command", sql], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch (err) {
    // Con la suite completa el servidor de desarrollo tiene la base ocupada: se reintenta
    if (intentos <= 1) throw err;
    execFileSync(process.execPath, ["-e", "setTimeout(() => {}, 1500)"]);
    return d1<T>(sql, intentos - 1);
  }
  return ((JSON.parse(out) as Array<{ results: T[] }>)[0]?.results ?? []) as T[];
}

async function persona(browser: Browser, baseURL: string, nombre: string, isMobile: boolean) {
  const ctx = await browser.newContext(isMobile ? { baseURL } : { baseURL, viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const res = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL },
    data: { email: correo(nombre), password: "silklink123", name: nombre, timezone: "America/Santiago" },
  });
  expect(res.ok(), await res.text()).toBe(true);
  return { ctx, page };
}

async function pareja(browser: Browser, baseURL: string, isMobile: boolean) {
  const ana = await persona(browser, baseURL, "Ana", isMobile);
  const beto = await persona(browser, baseURL, "Beto", isMobile);
  const { groupId: g } = await (await ana.page.request.post("/api/grupos", { data: { name: "Ana & Beto", kind: "pareja" } })).json();
  const { code } = await (await ana.page.request.post(`/api/g/${g}/invitaciones`, { data: {} })).json();
  expect((await beto.page.request.post(`/api/invitaciones/${code}/aceptar`)).ok()).toBe(true);
  return { g: g as string, ana: ana.page, close: () => Promise.all([ana.ctx.close(), beto.ctx.close()]) };
}

/** Pasado mañana en Santiago (así el aviso de 1 día siempre queda en el futuro), para el campo de fecha */
function pasadoMananaSantiago(): string {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" });
  return f.format(new Date(Date.now() + 2 * 24 * 60 * MIN));
}

test("AC-PN-01 y AC-PN-02: crear un plan desde la UI y cambiarle la hora", async ({ browser, baseURL, isMobile }) => {
  const { g, ana, close } = await pareja(browser, baseURL ?? "", isMobile);
  await ana.goto(`/g/${g}/planes`);
  await expect(ana.getByText("Todavía no hay planes")).toBeVisible();
  await ana.getByRole("button", { name: "Nuevo plan" }).first().click();

  await ana.getByLabel("¿Qué van a hacer?").fill("Cine en casa");
  await ana.getByLabel("Día", { exact: true }).fill(pasadoMananaSantiago());
  await ana.getByLabel("Hora", { exact: true }).fill("21:00");
  await expect(ana.getByText("Hora de Santiago. Cada uno la ve en su zona horaria.")).toBeVisible();
  // Por defecto 1 día y 1 hora (D-07)
  await expect(ana.getByRole("checkbox", { name: "1 día", exact: true })).toBeChecked();
  await expect(ana.getByRole("checkbox", { name: "1 hora", exact: true })).toBeChecked();
  await ana.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(ana.getByRole("link", { name: /Cine en casa/ })).toBeVisible();

  const { plans } = (await (await ana.request.get(`/api/g/${g}/planes`)).json()) as PlansResponse;
  const plan = plans[0];
  expect(plan?.title).toBe("Cine en casa");
  const id = plan?.id ?? "";
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  const startsAt = plan?.startsAt ?? 0;

  // AC-PN-01: 2 recordatorios por integrante activo con la hora correcta en UTC
  type R = { offset_minutes: number; remind_at: number; n: number };
  const antes = d1<R>(`SELECT offset_minutes, remind_at, count(*) AS n FROM plan_reminders WHERE plan_id = '${id}' AND sent_at IS NULL AND skipped_at IS NULL GROUP BY offset_minutes, remind_at ORDER BY offset_minutes`);
  expect(antes).toEqual([
    { offset_minutes: 60, remind_at: startsAt - 60 * MIN, n: 2 },
    { offset_minutes: 1440, remind_at: startsAt - 1440 * MIN, n: 2 },
  ]);

  // AC-PN-02: otra hora → los pendientes quedan con la nueva y ninguno con la anterior
  await ana.getByRole("link", { name: /Cine en casa/ }).click();
  await ana.getByLabel("Hora", { exact: true }).fill("22:30");
  await ana.getByRole("button", { name: isMobile ? "Guardar" : "Guardar cambios", exact: true }).click();
  await expect(ana.getByText("22:30").first()).toBeVisible();
  const nuevo = startsAt + 90 * MIN;
  const despues = d1<R>(`SELECT offset_minutes, remind_at, count(*) AS n FROM plan_reminders WHERE plan_id = '${id}' AND sent_at IS NULL AND skipped_at IS NULL GROUP BY offset_minutes, remind_at ORDER BY offset_minutes`);
  expect(despues).toEqual([
    { offset_minutes: 60, remind_at: nuevo - 60 * MIN, n: 2 },
    { offset_minutes: 1440, remind_at: nuevo - 1440 * MIN, n: 2 },
  ]);
  await close();
});

test("AC-PN-04: un plan pasado se convierte en recuerdo con su item y aparece en el mapa", async ({ browser, baseURL, isMobile }) => {
  const { g, ana, close } = await pareja(browser, baseURL ?? "", isMobile);
  const item = await (await ana.request.post("/api/catalogo/manual", { data: { mediaType: "movie", title: "Amélie", year: 2001 } })).json();
  const { groupItemId } = await (await ana.request.post(`/api/g/${g}/catalogo`, { data: { catalogItemId: item.catalogItemId } })).json();
  const res = await ana.request.post(`/api/g/${g}/planes`, {
    data: { title: "Ver Amélie", startsAt: Date.now() - 3 * 60 * MIN, reminderOffsets: [60], groupItemId, notes: "Con pizza" },
  });
  expect(res.ok()).toBe(true);
  const { planId } = await res.json();

  await ana.goto(`/g/${g}/planes`);
  await expect(ana.getByText("¿Se hizo?")).toBeVisible();
  await ana.getByRole("button", { name: "Convertir en recuerdo" }).click();
  await expect(ana).toHaveURL(new RegExp(`/g/${g}/mapa\\?r=`));
  const memoryId = new URL(ana.url()).searchParams.get("r");

  const map = (await (await ana.request.get(`/api/g/${g}/mapa`)).json()) as MapResponse;
  const mem = map.memories.find((m) => m.id === memoryId);
  expect(mem).toMatchObject({ title: "Ver Amélie", body: "Con pizza", happenedPrecision: "day" });
  expect(map.links.some((l) => l.memoryId === memoryId && l.groupItemId === groupItemId)).toBe(true);

  const plan = (await (await ana.request.get(`/api/g/${g}/planes/${planId}`)).json()) as PlansResponse["plans"][number];
  expect(plan).toMatchObject({ status: "done", memoryId });

  await ana.goto(`/g/${g}/planes`);
  await expect(ana.getByText("¿Se hizo?")).toHaveCount(0);
  await ana.getByRole("button", { name: "Pasados" }).click();
  await expect(ana.getByText("Se convirtió en recuerdo")).toBeVisible();
  await close();
});
