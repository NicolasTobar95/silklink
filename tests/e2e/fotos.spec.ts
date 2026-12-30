import { expect, test } from "@playwright/test";

// Fase 2, tarea 2.10: compresión de fotos y portadas con el canvas real del navegador (jsdom no tiene
// createImageBitmap ni canvas). Corre en Chromium y en WebKit: Safari no codifica WebP y cae a JPEG (T-39).
// Los módulos se piden al servidor de Vite; las e2e no tienen los alias "@/", por eso los tipos van a mano.

type Fotos = {
  prepararFoto: (f: File) => Promise<{ full: Blob; thumb: Blob; width: number; height: number; contentType: string }>;
};
type Portada = { prepararPortada: (f: File) => Promise<Blob> };

test("prepararFoto: lado mayor 2048 y miniatura de 400, en WebP o JPEG", async ({ page }) => {
  await page.goto("/entrar");
  const r = await page.evaluate(async () => {
    const ruta = "/src/features/mapa/fotos.ts";
    const { prepararFoto } = (await import(ruta)) as Fotos;
    const c = document.createElement("canvas");
    c.width = 4000;
    c.height = 3000;
    const x = c.getContext("2d");
    if (!x) throw new Error("sin canvas");
    x.fillStyle = "#2F6BB5";
    x.fillRect(0, 0, 4000, 3000);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error("sin png");
    const foto = await prepararFoto(new File([blob], "foto.png", { type: "image/png" }));
    const thumb = await createImageBitmap(foto.thumb);
    return { width: foto.width, height: foto.height, contentType: foto.contentType, full: foto.full.type, thumb: [thumb.width, thumb.height] };
  });
  expect([r.width, r.height]).toEqual([2048, 1536]);
  expect(r.thumb).toEqual([400, 300]);
  expect(["image/webp", "image/jpeg"]).toContain(r.contentType);
  expect(r.full).toBe(r.contentType);
});

test("prepararFoto: una imagen chica no se agranda y algo que no es imagen falla", async ({ page }) => {
  await page.goto("/entrar");
  const r = await page.evaluate(async () => {
    const ruta = "/src/features/mapa/fotos.ts";
    const { prepararFoto } = (await import(ruta)) as Fotos;
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 500;
    c.getContext("2d")?.fillRect(0, 0, 300, 500);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error("sin png");
    const chica = await prepararFoto(new File([blob], "chica.png", { type: "image/png" }));
    const mala = await prepararFoto(new File(["hola"], "nota.png", { type: "image/png" })).then(
      () => "ok",
      (e: unknown) => (e instanceof Error ? e.message : "?"),
    );
    return { size: [chica.width, chica.height], mala };
  });
  expect(r.size).toEqual([300, 500]);
  expect(r.mala).toBe("no_se_pudo_leer");
});

test("prepararPortada: recorte 2:3 a 600×900", async ({ page }) => {
  await page.goto("/entrar");
  const size = await page.evaluate(async () => {
    const ruta = "/src/features/catalogo/portada.ts";
    const { prepararPortada } = (await import(ruta)) as Portada;
    const c = document.createElement("canvas");
    c.width = 1600;
    c.height = 900;
    c.getContext("2d")?.fillRect(0, 0, 1600, 900);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error("sin png");
    const bmp = await createImageBitmap(await prepararPortada(new File([blob], "p.png", { type: "image/png" })));
    return [bmp.width, bmp.height];
  });
  expect(size).toEqual([600, 900]);
});
