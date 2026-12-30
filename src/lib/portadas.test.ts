import { describe, expect, it, vi } from "vitest";
import { clavePortada, esPortada, MAX_PORTADAS, servirPortada } from "./portadas";

const R2 = "https://cuenta.r2.cloudflarestorage.com/silklink-staging";
const thumb = (n: number | string = 1, firma = "X-Amz-Signature=abc") =>
  new URL(`${R2}/groups/g1/memories/m1/f${n}_thumb.webp?X-Amz-Date=20261104T200000Z&${firma}`);

// Caché mínima en memoria con la parte de la API que usa servirPortada (orden de inserción, como la real)
function cacheFalsa() {
  const datos = new Map<string, Response>();
  const cache = {
    match: vi.fn(async (k: string) => datos.get(k)?.clone()),
    put: vi.fn(async (k: string, r: Response) => void datos.set(k, r)),
    keys: vi.fn(async () => [...datos.keys()].map((k) => new Request(k))),
    delete: vi.fn(async (r: Request) => datos.delete(r.url)),
  };
  return { cache: cache as unknown as Cache, datos };
}

const ok = (cuerpo = "img") => new Response(cuerpo, { status: 200, headers: { "content-type": "image/webp" } });

describe("esPortada", () => {
  it("acepta miniaturas de R2 (webp y jpg)", () => {
    expect(esPortada(thumb())).toBe(true);
    expect(esPortada(new URL(`${R2}/groups/g1/memories/m1/f1_thumb.jpg?x=1`))).toBe(true);
  });

  it("rechaza la foto grande, /api, otros hosts y http", () => {
    expect(esPortada(new URL(`${R2}/groups/g1/memories/m1/f1.webp?x=1`))).toBe(false);
    expect(esPortada(new URL("http://localhost:5173/api/dev/r2/groups/g1/memories/m1/f1_thumb.webp"))).toBe(false);
    expect(esPortada(new URL("https://otro.example.com/groups/g1/memories/m1/f1_thumb.webp"))).toBe(false);
    expect(esPortada(new URL("http://cuenta.r2.cloudflarestorage.com/groups/g1/memories/m1/f1_thumb.webp"))).toBe(false);
    expect(esPortada(new URL(`${R2}/users/u1/avatar_thumb.webp`))).toBe(false);
  });
});

describe("clavePortada", () => {
  it("quita la firma: dos URLs firmadas a distinta hora dan la misma clave", () => {
    expect(clavePortada(thumb(1, "X-Amz-Signature=aaa"))).toBe(clavePortada(thumb(1, "X-Amz-Signature=bbb")));
    expect(clavePortada(thumb())).toBe(`${R2}/groups/g1/memories/m1/f1_thumb.webp`);
  });
});

describe("servirPortada", () => {
  it("la primera vez va a la red y guarda; la segunda no toca la red", async () => {
    const { cache, datos } = cacheFalsa();
    const red = vi.fn(async () => ok("foto"));
    const a = await servirPortada(thumb(1, "X-Amz-Signature=aaa"), cache, red);
    const b = await servirPortada(thumb(1, "X-Amz-Signature=bbb"), cache, red);
    expect(red).toHaveBeenCalledTimes(1);
    expect(red).toHaveBeenCalledWith(thumb(1, "X-Amz-Signature=aaa").href);
    expect(await a.text()).toBe("foto");
    expect(await b.text()).toBe("foto");
    expect([...datos.keys()]).toEqual([clavePortada(thumb())]);
  });

  it("no guarda errores ni respuestas opacas", async () => {
    const { cache, datos } = cacheFalsa();
    const res = await servirPortada(thumb(), cache, async () => new Response("no", { status: 403 }));
    expect(res.status).toBe(403);
    const opaca = Object.defineProperty(ok(), "type", { value: "opaque" });
    await servirPortada(thumb(2), cache, async () => opaca);
    expect(datos.size).toBe(0);
  });

  it(`guarda como máximo ${MAX_PORTADAS} y borra las más antiguas`, async () => {
    const { cache, datos } = cacheFalsa();
    for (let i = 0; i < MAX_PORTADAS + 3; i++) await servirPortada(thumb(i), cache, async () => ok());
    expect(datos.size).toBe(MAX_PORTADAS);
    expect(datos.has(clavePortada(thumb(0)))).toBe(false);
    expect(datos.has(clavePortada(thumb(3)))).toBe(true);
    expect(datos.has(clavePortada(thumb(MAX_PORTADAS + 2)))).toBe(true);
  });
});
