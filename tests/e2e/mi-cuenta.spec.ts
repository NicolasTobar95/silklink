import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Fase 1, tarea 1.6: Mi cuenta (F3). R-CG-07, R-CG-26..28.
test.describe.configure({ timeout: 60_000 });

const correo = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@silklink.test`;

async function registrar(page: Page, nombre: string) {
  const email = correo();
  await page.goto("/registro");
  await page.getByLabel("¿Cómo te llamamos?").fill(nombre);
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("silklink123");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/inicio$/);
  return email;
}

async function entrar(page: Page, email: string, password: string) {
  await page.goto("/entrar");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("perfil: nombre, zona horaria con buscador y avisos se guardan (R-CG-07)", async ({ page, isMobile }) => {
  await registrar(page, "Noa");
  await page.goto("/ajustes");

  const nombre = page.getByLabel("Nombre", { exact: true });
  await nombre.fill("Martín");
  await nombre.press("Enter");
  await expect(page.getByText("Nombre guardado")).toBeVisible();

  await page.getByRole("button", { name: /Zona horaria/ }).click();
  const dialogo = page.getByRole("dialog", { name: "Zona horaria" });
  await dialogo.getByLabel("Buscar zona").fill("madrid");
  await dialogo.getByRole("button", { name: /^Madrid \(GMT\+\d\)/ }).click();
  await expect(page.getByText("Zona horaria guardada")).toBeVisible();
  // El toast queda encima del interruptor un momento
  await expect(page.getByText("Zona horaria guardada")).toBeHidden({ timeout: 10_000 });

  const recuerdos = page.getByRole("switch", { name: "Recuerdos nuevos" });
  await expect(recuerdos).not.toBeChecked();
  // Se toca la fila, como una persona (la perilla visual queda sobre el input)
  await page.getByText("Recuerdos nuevos", { exact: true }).click();
  await expect(recuerdos).toBeChecked();

  await page.reload();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("Martín");
  await expect(page.getByRole("button", { name: /Zona horaria Madrid/ })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Recuerdos nuevos" })).toBeChecked();
  // Estado del dispositivo (R-PN-18, R-PN-20): sin suscripción, "Activar"; iPhone sin instalar, link a /instalar
  if (isMobile) await expect(page.getByRole("link", { name: "Instalar la app" })).toBeVisible();
  // Chromium sin interfaz trae el permiso bloqueado y en CI no hay VITE_VAPID_PUBLIC_KEY: según el caso se ve
  // "Activar", la explicación del bloqueo o que este navegador no puede recibirlas
  else await expect(page.getByText(/todavía no recibe notificaciones|bloqueó las notificaciones|no puede recibir notificaciones/)).toBeVisible();

  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations).toEqual([]);
});

test("avatar: recorte cuadrado, subida y foto visible (R-CG-07, R-PL-13)", async ({ page }) => {
  await registrar(page, "Vera");
  await page.goto("/ajustes");
  // Una imagen apaisada generada en el navegador (sin archivos de prueba en el repo)
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#2F6BB5";
      ctx.fillRect(0, 0, 600, 400);
      ctx.fillStyle = "#F6A934";
      ctx.fillRect(200, 100, 200, 200);
    }
    return c.toDataURL("image/png").split(",")[1] ?? "";
  });
  await page.locator('input[type="file"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });

  const dialogo = page.getByRole("dialog", { name: "Cambiar foto" });
  await expect(dialogo.getByRole("group", { name: /Encuadre de la foto/ })).toBeVisible();
  await dialogo.getByLabel("Acercar").fill("1.5");
  await dialogo.getByRole("group", { name: /Encuadre de la foto/ }).press("ArrowLeft");
  await dialogo.getByRole("button", { name: "Guardar foto" }).click();
  await expect(page.getByText("Foto guardada")).toBeVisible();

  const foto = page.getByRole("img", { name: "Vera" }).locator("img");
  await expect(foto).toHaveAttribute("src", /\/api\/dev\/r2\/avatars\//);
  await expect.poll(() => foto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(256);
});

test("cambiar contraseña: la actual equivocada se avisa; la nueva sirve para entrar", async ({ page }) => {
  const email = await registrar(page, "Caro");
  await page.goto("/ajustes");
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  const dialogo = page.getByRole("dialog", { name: "Cambiar contraseña" });
  await dialogo.getByLabel("Contraseña actual").fill("noesesta123");
  await dialogo.getByLabel("Contraseña nueva").fill("otraclave456");
  await dialogo.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(dialogo.getByText("Esa no es tu contraseña.")).toBeVisible();

  await dialogo.getByLabel("Contraseña actual").fill("silklink123");
  await dialogo.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page.getByText("Contraseña cambiada")).toBeVisible();

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await entrar(page, email, "otraclave456");
  await expect(page).toHaveURL(/\/inicio$/);
});

test("desactivar: pide la contraseña, saca a /cuenta-desactivada y ya no deja entrar (R-CG-26, R-CG-27)", async ({ page }) => {
  const email = await registrar(page, "Dani");
  await page.goto("/ajustes");
  await page.getByRole("button", { name: "Desactivar cuenta" }).click();
  const dialogo = page.getByRole("alertdialog", { name: "¿Desactivar tu cuenta?" });
  await expect(dialogo.getByText("No se borra nada: tus recuerdos y fotos se quedan en tus grupos con tu nombre.")).toBeVisible();

  await dialogo.getByLabel("Escribe tu contraseña para confirmar").fill("noesesta123");
  await dialogo.getByRole("button", { name: "Desactivar" }).click();
  await expect(dialogo.getByText("Esa no es tu contraseña.")).toBeVisible();

  await dialogo.getByLabel("Escribe tu contraseña para confirmar").fill("silklink123");
  await dialogo.getByRole("button", { name: "Desactivar" }).click();
  await expect(page).toHaveURL(/\/cuenta-desactivada$/);

  await entrar(page, email, "silklink123");
  await expect(page).toHaveURL(/\/cuenta-desactivada$/);
});

test("capturas de Mi cuenta para comparar con los mockups", async ({ page }, info) => {
  await registrar(page, "Noa");
  await page.getByLabel("Nombre").fill("Noa & Vera");
  await page.getByText("Pareja", { exact: true }).click();
  await page.getByRole("button", { name: "Crear y obtener invitación" }).click();
  await expect(page).toHaveURL(/\/ajustes$/);
  await page.goto("/ajustes");
  await expect(page.getByRole("heading", { name: "Perfil" })).toBeVisible();
  const dir = process.env.CAPTURAS;
  test.skip(!dir, "solo con CAPTURAS=<carpeta>");
  if (info.project.name === "chromium") await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${dir}/mi-cuenta-${info.project.name}.png`, fullPage: true });
  await page.getByRole("button", { name: "Desactivar cuenta" }).click();
  await page.screenshot({ path: `${dir}/desactivar-${info.project.name}.png` });
});
