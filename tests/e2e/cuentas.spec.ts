import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

// Fase 1, tareas 1.2 y 1.8: acceso sin correos (D-19) y los AC de cuentas: AC-CG-01, 03, 07, 09 y 10.
// AC-CG-02, 04, 05 y 06 están en grupos.spec.ts; AC-CG-08 en ajustes-grupo.spec.ts.
// .dev.vars permite *@silklink.test (R-CG-03); @otro.test queda fuera.

const correo = (dominio = "silklink.test") => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@${dominio}`;

async function registrar(page: Page, email: string, path = "/registro") {
  await page.goto(path);
  await page.getByLabel("¿Cómo te llamamos?").fill("Prueba");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("silklink123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
}

test("AC-CG-01: un correo de la lista se registra y entra directo", async ({ page }) => {
  await registrar(page, correo());
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByRole("heading", { name: "Hola, Prueba" })).toBeVisible();
});

test("AC-CG-01: un correo fuera de la lista ve el aviso y no entra", async ({ page }) => {
  await registrar(page, correo("otro.test"));
  await expect(page.getByRole("alert")).toHaveText("Este correo no tiene acceso a SilkLink.");
  await expect(page).toHaveURL(/\/registro$/);
});

test("la contraseña se valida al salir del campo", async ({ page }) => {
  await page.goto("/registro");
  const campo = page.getByLabel("Contraseña", { exact: true });
  await campo.fill("abc");
  await campo.blur();
  await expect(campo).toHaveAttribute("aria-invalid", "true");
});

test("R-CG-04: credenciales malas muestran el aviso; al entrar vuelve a next", async ({ page }) => {
  const email = correo();
  await registrar(page, email);
  await expect(page).toHaveURL(/\/inicio$/);
  // Sin botón de salir hasta Mi cuenta (1.6): se cierra la sesión desde la página, con su Origin
  await page.evaluate(() => fetch("/api/auth/sign-out", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }));

  await page.goto("/entrar?next=%2Finicio");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("otra-clave-9");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("alert")).toHaveText("Correo o contraseña incorrectos.");

  await page.getByLabel("Contraseña", { exact: true }).fill("silklink123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
});

test("/recuperar explica cómo pedir el enlace y /restablecer sin token avisa", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByRole("link", { name: "¿Olvidaste tu contraseña?" }).click();
  await expect(page.getByText("Pídele a quien administra SilkLink")).toBeVisible();
  await page.goto("/restablecer?token=no-sirve");
  await page.getByLabel("Contraseña", { exact: true }).fill("clave-nueva-1");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.getByRole("alert")).toHaveText("Ese enlace ya no sirve. Pide uno nuevo.");
});

for (const ruta of ["/entrar", "/registro", "/recuperar", "/restablecer?token=x", "/cuenta-desactivada"]) {
  test(`${ruta} sin violaciones de accesibilidad`, async ({ page }) => {
    await page.goto(ruta);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}

// --- Tarea 1.8: AC-CG-03, AC-CG-07, AC-CG-09 y AC-CG-10 (AC-CG-02 y AC-CG-04 están en grupos.spec.ts) ---

/** Una persona en su propio navegador, ya registrada */
async function persona(browser: Browser, nombre: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const email = correo();
  await page.goto("/registro");
  await page.getByLabel("¿Cómo te llamamos?").fill(nombre);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("silklink123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  return { ctx, page, email };
}

async function crearGrupo(page: Page, nombre: string, tipo: "Pareja" | "Grupo") {
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByText(tipo, { exact: true }).click();
  await page.getByRole("button", { name: "Crear y obtener invitación" }).click();
  await expect(page).toHaveURL(/\/g\/[0-9a-f-]{36}\/ajustes$/);
  return page.url().split("/g/")[1]?.split("/")[0] ?? "";
}

async function unirse(page: Page, code: string) {
  await page.goto(`/invitar/${code}`);
  await page.getByRole("button", { name: "Unirme al grupo" }).click();
  await expect(page).toHaveURL(/\/mapa$/);
}

const nuevoCodigo = async (page: Page, groupId: string) =>
  (await (await page.request.post(`/api/g/${groupId}/invitaciones`, { data: {} })).json()).code as string;

test.describe("varias personas", () => {
  test.describe.configure({ timeout: 90_000 });

  test("AC-CG-03: la invitación de una pareja tiene 8 caracteres, 1 uso y vence en 7 días", async ({ browser }) => {
    const ana = await persona(browser, "Ana");
    await crearGrupo(ana.page, "Ana y Beto", "Pareja");
    const codigo = await ana.page.getByText(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/).textContent();
    expect(codigo?.replace("-", "")).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    const vence = await ana.page.evaluate(() =>
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString("es", { day: "numeric", month: "long" }),
    );
    await expect(ana.page.getByText(`0 de 1 usos · vence el ${vence}`)).toBeVisible();
    await ana.ctx.close();
  });

  test("AC-CG-07: si el owner sale, el integrante activo más antiguo pasa a ser owner", async ({ browser }) => {
    const ana = await persona(browser, "Ana");
    const g = await crearGrupo(ana.page, "Los del depto", "Grupo");
    const beto = await persona(browser, "Beto");
    await unirse(beto.page, await nuevoCodigo(ana.page, g));
    const caro = await persona(browser, "Caro");
    await unirse(caro.page, await nuevoCodigo(ana.page, g));

    await ana.page.goto(`/g/${g}/ajustes`);
    await ana.page.getByRole("button", { name: "Salir del grupo" }).click();
    await ana.page.getByRole("alertdialog").getByRole("button", { name: "Salir del grupo" }).click();
    await expect(ana.page).toHaveURL(/\/inicio$/);
    // Ana deja de ver el grupo
    await ana.page.goto(`/g/${g}/mapa`);
    await expect(ana.page).toHaveURL(/\/inicio$/);
    await expect(ana.page.getByText("Ya no eres parte de este grupo.")).toBeVisible();

    await beto.page.goto(`/g/${g}/ajustes`);
    const integrantes = beto.page.getByRole("region", { name: /Integrantes/ });
    await expect(integrantes.getByRole("listitem")).toHaveCount(2);
    await expect(integrantes.getByRole("listitem").filter({ hasText: "Beto" })).toContainText("Creador/a · tú");
    await expect(integrantes.getByRole("button", { name: "Quitar del grupo" })).toHaveCount(1);

    await caro.page.goto(`/g/${g}/ajustes`);
    await expect(caro.page.getByRole("region", { name: /Integrantes/ }).getByRole("listitem").filter({ hasText: "Beto" })).toContainText("Creador/a");
    await Promise.all([ana.ctx.close(), beto.ctx.close(), caro.ctx.close()]);
  });

  test("AC-CG-09: al desactivar se cierra la sesión, no puede entrar y los demás ven la etiqueta", async ({ browser }) => {
    const ana = await persona(browser, "Ana");
    const g = await crearGrupo(ana.page, "Ana y Beto", "Pareja");
    const beto = await persona(browser, "Beto");
    await unirse(beto.page, await nuevoCodigo(ana.page, g));

    await beto.page.goto("/ajustes");
    await beto.page.getByRole("button", { name: "Desactivar cuenta" }).click();
    await beto.page.getByLabel("Escribe tu contraseña para confirmar").fill("silklink123");
    await beto.page.getByRole("button", { name: "Desactivar", exact: true }).click();
    await expect(beto.page).toHaveURL(/\/cuenta-desactivada$/);
    // La sesión fue revocada: 401, o 403 account_deactivated mientras sigue en la caché de 5 min (spec 01, T-52)
    const me = await beto.page.request.get("/api/me");
    if (me.status() === 403) expect(await me.json()).toEqual({ error: "account_deactivated" });
    else expect(me.status()).toBe(401);
    await beto.page.goto("/entrar");
    await beto.page.getByLabel("Correo").fill(beto.email);
    await beto.page.getByLabel("Contraseña", { exact: true }).fill("silklink123");
    await beto.page.getByRole("button", { name: "Entrar" }).click();
    await expect(beto.page).toHaveURL(/\/cuenta-desactivada$/);

    // Sigue en el grupo con la etiqueta (los recuerdos llegan en la Fase 2; las notificaciones en la 4)
    await ana.page.goto(`/g/${g}/ajustes`);
    await expect(ana.page.getByRole("listitem").filter({ hasText: "Beto" })).toContainText("cuenta desactivada");
    await Promise.all([ana.ctx.close(), beto.ctx.close()]);
  });
});

test("AC-CG-10: al recargar se abre el último grupo elegido en el selector", async ({ page, isMobile }) => {
  await registrar(page, correo());
  await expect(page).toHaveURL(/\/inicio$/);
  const crear = async (name: string, kind: string) =>
    (await (await page.request.post("/api/grupos", { data: { name, kind } })).json()).groupId as string;
  const pareja = await crear("Noa & Vera", "pareja");
  const grupo = await crear("Los del depto", "grupo");

  const elegir = async (nombre: RegExp) => {
    await page.getByRole("button", { name: /Cambiar de grupo/ }).click();
    if (isMobile) await page.getByRole("dialog").getByRole("button", { name: nombre }).click();
    else await page.getByRole("menuitem", { name: nombre }).click();
  };

  await page.goto(`/g/${pareja}/mapa`);
  await elegir(/Los del depto/);
  await expect(page).toHaveURL(new RegExp(`/g/${grupo}/mapa$`));
  await expect.poll(async () => (await (await page.request.get("/api/me")).json()).profile.lastGroupId).toBe(grupo);
  // "Recargar la app": abrirla desde su inicio
  await page.goto("/");
  await expect(page).toHaveURL(new RegExp(`/g/${grupo}/mapa$`));

  await elegir(/Noa & Vera/);
  await expect(page).toHaveURL(new RegExp(`/g/${pareja}/mapa$`));
  await expect.poll(async () => (await (await page.request.get("/api/me")).json()).profile.lastGroupId).toBe(pareja);
  await page.goto("/");
  await expect(page).toHaveURL(new RegExp(`/g/${pareja}/mapa$`));
});
