// Búsqueda e importación desde TMDB e IGDB (Fase 3, tarea 3.2; R-CA-01..05, T-04). Las APIs externas se
// simulan interceptando fetch con las respuestas grabadas de tests/fixtures/catalogo.ts (T-65): nunca se llama
// a las reales. Los casos que la grabación no trae (sin año, sin póster, pocos votos, artes) se arman en cada
// prueba como variantes de una respuesta grabada.
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { igdb, respuestaExterna, tmdb } from "../../../tests/fixtures/catalogo";
import { call, crearGrupo, crearUsuario } from "../helpers";

type Result = { source: string; externalId: string; mediaType: string; title: string; originalTitle: string | null; year: number | null; posterUrl: string | null };
type Imported = { catalogItemId: string; imageOptions: { url: string; kind: string }[] };

const uid = () => crypto.randomUUID().slice(0, 8);
const usuario = () => crearUsuario(`ext.${uid()}@silklink.test`);

const realFetch = globalThis.fetch;
/** URLs externas pedidas en la prueba; `extra` responde antes que las respuestas simuladas */
let pedidas: string[] = [];
let extra: ((req: Request) => Response | null) | null = null;

beforeEach(() => {
  pedidas = [];
  extra = null;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const req = new Request(input, init);
    const host = new URL(req.url).hostname;
    if (!["api.themoviedb.org", "api.igdb.com", "id.twitch.tv"].includes(host)) return realFetch(input, init);
    pedidas.push(`${req.method} ${req.url}`);
    return extra?.(req.clone()) ?? (await respuestaExterna(req)) ?? new Response(null, { status: 599 });
  });
});
afterEach(() => vi.restoreAllMocks());

const buscar = (cookie: string, tipo: string, q: string) => call(`/api/catalogo/buscar?tipo=${tipo}&q=${encodeURIComponent(q)}`, { cookie });
const importar = (cookie: string, body: unknown) => call("/api/catalogo/importar", { body, cookie });
const fila = (id: string) => env.DB.prepare("SELECT * FROM catalog_items WHERE id = ?1").bind(id).first<Record<string, unknown>>();

describe("GET /api/catalogo/buscar", () => {
  it("sin sesión → 401; q de 1 carácter o tipo inválido → 400", async () => {
    expect((await call("/api/catalogo/buscar?tipo=movie&q=superman")).status).toBe(401);
    const { cookie } = await usuario();
    expect((await buscar(cookie, "movie", "s")).status).toBe(400);
    expect((await buscar(cookie, "libro", "superman")).status).toBe(400);
    expect((await buscar(cookie, "movie", "x".repeat(101))).status).toBe(400);
    expect(pedidas).toEqual([]);
  });

  it("pelis: normaliza año, título original solo si es distinto y póster w185 (R-CA-03)", async () => {
    const { cookie } = await usuario();
    const res = await buscar(cookie, "movie", "superman pelis");
    expect(res.status).toBe(200);
    const results = await res.json<Result[]>();
    expect(results).toHaveLength(6);
    expect(results[1]).toEqual({
      source: "tmdb",
      externalId: "1924",
      mediaType: "movie",
      title: "Superman",
      originalTitle: null,
      year: 1978,
      posterUrl: "https://image.tmdb.org/t/p/w185/esDQ66ANmrYR87NxAoP5IpErqwa.jpg",
    });
    // Título en español distinto del original → se muestra el original; igual → null
    expect(results[2]).toMatchObject({ title: "Superman II. La aventura continúa", originalTitle: "Superman II" });
    expect(results[3]).toMatchObject({ title: "Superman Returns", originalTitle: null });
    expect(pedidas[0]).toContain("/search/movie?query=superman%20pelis&language=es-ES");
  });

  it("pelis sin fecha ni póster → año y póster null", async () => {
    const { cookie } = await usuario();
    const [primera] = tmdb.searchMovie.results;
    extra = (req) =>
      req.url.includes("/search/movie") ? Response.json({ ...tmdb.searchMovie, results: [{ ...primera, release_date: "", poster_path: null }] }) : null;
    const [r] = await (await buscar(cookie, "movie", "superman sin datos")).json<Result[]>();
    expect(r).toMatchObject({ externalId: "1061474", year: null, posterUrl: null });
  });

  it("anime = series de TMDB con el género Animación (16); series = el resto (D-09)", async () => {
    const { cookie } = await usuario();
    const anime = await (await buscar(cookie, "anime", "superman anime")).json<Result[]>();
    expect(anime.map((r) => r.externalId)).toEqual(["4303", "10223", "125928"]);
    expect(anime[0]).toMatchObject({ mediaType: "anime", title: "Superman: La serie animada", originalTitle: "Superman: The Animated Series", year: 1996 });
    const series = await (await buscar(cookie, "series", "superman series")).json<Result[]>();
    expect(series.map((r) => r.externalId)).toEqual(["95057", "12662", "4515"]);
    expect(pedidas.every((p) => p.includes("/search/tv?"))).toBe(true);
  });

  it("juegos: IGDB con token de Twitch guardado y reutilizado, sin DLC (R-CA-02)", async () => {
    const { cookie } = await usuario();
    const juegos = await (await buscar(cookie, "game", "superman juegos")).json<Result[]>();
    expect(juegos).toHaveLength(8);
    expect(juegos[0]).toEqual({
      source: "igdb",
      externalId: "3005",
      mediaType: "game",
      title: "Superman: The New Superman Adventures",
      originalTitle: null,
      year: 1999,
      posterUrl: "https://images.igdb.com/igdb/image/upload/t_cover_big/co2b3i.jpg",
    });
    // Sin fecha de lanzamiento (tal como viene de IGDB)
    expect(juegos[1]).toMatchObject({ externalId: "207162", year: null });
    await buscar(cookie, "game", "superman otra vez");
    expect(pedidas.filter((p) => p.includes("id.twitch.tv"))).toHaveLength(1);
    expect(pedidas.filter((p) => p.includes("api.igdb.com"))).toHaveLength(2);
    const token = await env.DB.prepare("SELECT value, expires_at FROM service_tokens WHERE name = 'twitch_igdb'").first<{ value: string; expires_at: number }>();
    expect(token?.value).toBe(igdb.token.access_token);
    expect(token?.expires_at ?? 0).toBeGreaterThan(Date.now() + 1_000_000_000);
  });

  it("token de Twitch guardado que IGDB rechaza (401) → pide otro, lo guarda y reintenta una vez", async () => {
    const { cookie } = await usuario();
    await env.DB.prepare("INSERT INTO service_tokens (name, value, expires_at) VALUES ('twitch_igdb', 'token-revocado', ?1) ON CONFLICT (name) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at")
      .bind(Date.now() + 1_000_000_000)
      .run();
    extra = (req) => (req.url.includes("api.igdb.com") && req.headers.get("authorization") === "Bearer token-revocado" ? new Response("Unauthorized", { status: 401 }) : null);
    const res = await buscar(cookie, "game", "superman token viejo");
    expect(res.status).toBe(200);
    expect(pedidas.filter((p) => p.includes("id.twitch.tv"))).toHaveLength(1);
    expect(pedidas.filter((p) => p.includes("api.igdb.com"))).toHaveLength(2);
    const guardado = await env.DB.prepare("SELECT value FROM service_tokens WHERE name = 'twitch_igdb'").first<{ value: string }>();
    expect(guardado?.value).toBe(igdb.token.access_token);

    // Si también rechaza el nuevo, no insiste más
    extra = (req) => (req.url.includes("api.igdb.com") ? new Response("Unauthorized", { status: 401 }) : null);
    pedidas = [];
    expect((await buscar(cookie, "game", "superman sin acceso")).status).toBe(502);
    expect(pedidas.filter((p) => p.includes("api.igdb.com"))).toHaveLength(2);
  });

  it("el cuerpo de IGDB filtra versiones y tipos de juego, y no deja pasar comillas", async () => {
    const { cookie } = await usuario();
    let body = "";
    extra = (req) => {
      if (req.url.includes("api.igdb.com")) void req.text().then((t) => (body = t));
      return null;
    };
    await buscar(cookie, "game", 'super"man\\ x');
    await vi.waitFor(() => expect(body).not.toBe(""));
    expect(body).toContain('search "super man  x";');
    expect(body).toContain("where version_parent = null & game_type = (0,4,8,9,10,11);");
  });

  it("búsqueda sin resultados → []; error de la API → 502 external_unavailable", async () => {
    const { cookie } = await usuario();
    expect(await (await buscar(cookie, "movie", "zzzz nada")).json()).toEqual([]);
    expect(await (await buscar(cookie, "game", "zzzz nada")).json()).toEqual([]);
    const falla = await buscar(cookie, "series", "falla tmdb");
    expect(falla.status).toBe(502);
    expect(await falla.json()).toEqual({ error: "external_unavailable" });
    expect((await buscar(cookie, "game", "falla igdb")).status).toBe(502);
  });

  it("la misma búsqueda se sirve de la caché (sin mayúsculas ni espacios de más)", async () => {
    const { cookie } = await usuario();
    await buscar(cookie, "movie", "Superman Caché");
    // La caché se escribe con waitUntil, después de responder
    const key = `https://cache.silklink.internal/catalogo/movie/${encodeURIComponent("superman caché")}`;
    await vi.waitFor(async () => expect(await caches.default.match(key)).toBeDefined());
    const res = await buscar(cookie, "movie", "  SUPERMAN caché ");
    expect((await res.json<Result[]>()).length).toBe(tmdb.searchMovie.results.length);
    expect(pedidas).toHaveLength(1);
  });

  it("más de 30 búsquedas por minuto → 429 rate_limited, aunque estén en caché (T-04)", async () => {
    const { cookie } = await usuario();
    for (let i = 0; i < 30; i++) expect((await buscar(cookie, "movie", "superman límite")).status).toBe(200);
    const res = await buscar(cookie, "movie", "superman límite");
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "rate_limited" });
  });

  it("IGDB 429: reintenta con espera y, si sigue, rate_limited", async () => {
    const { cookie } = await usuario();
    let fallos = 2;
    extra = (req) => (req.url.includes("api.igdb.com") && fallos-- > 0 ? new Response("Too Many Requests", { status: 429 }) : null);
    expect((await buscar(cookie, "game", "superman reintento")).status).toBe(200);
    expect(pedidas.filter((p) => p.includes("api.igdb.com"))).toHaveLength(3);

    extra = (req) => (req.url.includes("api.igdb.com") ? new Response("Too Many Requests", { status: 429 }) : null);
    const res = await buscar(cookie, "game", "superman sin cupo");
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "rate_limited" });
  });
});

describe("POST /api/catalogo/importar", () => {
  it("valida: sesión, id numérico y fuente acorde al tipo", async () => {
    expect((await importar("", { source: "tmdb", externalId: "1924", mediaType: "movie" })).status).toBe(401);
    const { cookie } = await usuario();
    expect((await importar(cookie, { source: "tmdb", externalId: "abc", mediaType: "movie" })).status).toBe(400);
    expect((await importar(cookie, { source: "tmdb", externalId: "1234", mediaType: "game" })).status).toBe(400);
    expect((await importar(cookie, { source: "igdb", externalId: "1924", mediaType: "movie" })).status).toBe(400);
    expect((await importar(cookie, { source: "manual", externalId: "1", mediaType: "movie" })).status).toBe(400);
  });

  it("peli de TMDB: guarda el detalle y hasta 12 pósters, el por defecto primero (R-CA-04, R-CA-05)", async () => {
    const { cookie } = await usuario();
    const res = await importar(cookie, { source: "tmdb", externalId: "1924", mediaType: "movie" });
    expect(res.status).toBe(200);
    const { catalogItemId, imageOptions } = await res.json<Imported>();
    expect(imageOptions).toHaveLength(12);
    // El por defecto primero aunque TMDB lo traiga más abajo en /images, y sin repetirlo
    expect(imageOptions[0]).toEqual({ url: "https://image.tmdb.org/t/p/w500/esDQ66ANmrYR87NxAoP5IpErqwa.jpg", kind: "poster" });
    expect(new Set(imageOptions.map((o) => o.url)).size).toBe(12);
    const row = await fila(catalogItemId);
    expect(row).toMatchObject({
      source: "tmdb",
      external_id: "movie/1924",
      media_type: "movie",
      title: "Superman",
      original_title: null,
      year: 1978,
      genres: JSON.stringify(["Ciencia ficción", "Acción", "Aventura"]),
      global_rating_5: 3.6,
      image_url: "https://image.tmdb.org/t/p/w500/esDQ66ANmrYR87NxAoP5IpErqwa.jpg",
      created_by: null,
    });
    // Recortado: sin campos que no se usan (tagline, runtime…)
    expect(JSON.parse(String(row?.raw_snapshot))).toEqual({ id: 1924, kind: "movie", vote_average: 7.165, vote_count: 4488, release_date: "1978-12-14" });
    expect(pedidas.some((p) => p.includes("/movie/1924?language=es-ES"))).toBe(true);
    expect(pedidas.some((p) => p.includes("/movie/1924/images?include_image_language=es,en,null"))).toBe(true);
  });

  it("menos de 30 días: no vuelve a llamar a la API; más: refresca sin cambiar el id (R-CA-04)", async () => {
    const { cookie } = await usuario();
    const body = { source: "tmdb", externalId: "1924", mediaType: "movie" };
    const primero = await (await importar(cookie, body)).json<Imported>();
    pedidas = [];
    const segundo = await (await importar(cookie, body)).json<Imported>();
    expect(segundo).toEqual(primero);
    expect(pedidas).toEqual([]);

    const viejo = Date.now() - 31 * 24 * 60 * 60 * 1000;
    await env.DB.prepare("UPDATE catalog_items SET fetched_at = ?2, title = 'Viejo' WHERE id = ?1").bind(primero.catalogItemId, viejo).run();
    const tercero = await (await importar(cookie, body)).json<Imported>();
    expect(tercero.catalogItemId).toBe(primero.catalogItemId);
    expect(pedidas).toHaveLength(2);
    const row = await fila(primero.catalogItemId);
    expect(row).toMatchObject({ title: "Superman" });
    expect(Number(row?.fetched_at)).toBeGreaterThan(viejo);
  });

  it("la peli 1924 y la serie 1924 de TMDB no chocan (T-57); anime con pocos votos → sin nota global", async () => {
    const { cookie } = await usuario();
    // Variante de la grabación con pocos votos y sin sinopsis
    extra = (req) => (new URL(req.url).pathname === "/3/tv/4303" ? Response.json({ ...tmdb.tv4303, vote_count: 5, overview: "" }) : null);
    const anime = await (await importar(cookie, { source: "tmdb", externalId: "4303", mediaType: "anime" })).json<Imported>();
    expect(anime.imageOptions).toHaveLength(12);
    expect(anime.imageOptions[0]).toEqual({ url: "https://image.tmdb.org/t/p/w500/dL1W5AxwCtZ8kZhARPiyo1wwv5V.jpg", kind: "poster" });
    expect(await fila(anime.catalogItemId)).toMatchObject({
      external_id: "tv/4303",
      media_type: "anime",
      original_title: "Superman: The Animated Series",
      overview: null,
      global_rating_5: null,
    });
    const peli = await (await importar(cookie, { source: "tmdb", externalId: "1924", mediaType: "movie" })).json<Imported>();
    expect(peli.catalogItemId).not.toBe(anime.catalogItemId);
  });

  it("juego de IGDB: portada primero y luego capturas; nota total_rating / 20", async () => {
    const { cookie } = await usuario();
    const res = await importar(cookie, { source: "igdb", externalId: "3005", mediaType: "game" });
    expect(res.status).toBe(200);
    const { catalogItemId, imageOptions } = await res.json<Imported>();
    // Grabado: portada y 4 capturas, sin artes
    expect(imageOptions.map((o) => o.kind)).toEqual(["cover", "screenshot", "screenshot", "screenshot", "screenshot"]);
    expect(imageOptions[0]?.url).toBe("https://images.igdb.com/igdb/image/upload/t_cover_big/co2b3i.jpg");
    expect(await fila(catalogItemId)).toMatchObject({
      external_id: "3005",
      media_type: "game",
      year: 1999,
      genres: JSON.stringify(["Shooter", "Adventure"]),
      // 19,06 / 20 = 0,95 → 1 (un decimal)
      global_rating_5: 1,
      image_url: "https://images.igdb.com/igdb/image/upload/t_cover_big/co2b3i.jpg",
    });
  });

  it("juego con artes: portada, artes y capturas en ese orden, hasta 12", async () => {
    const { cookie } = await usuario();
    const [juego] = igdb.game3005;
    const img = (image_id: string, id: number) => ({ id, image_id });
    // Variante de la grabación con 2 artes y 12 capturas
    extra = (req) =>
      req.url.includes("api.igdb.com") && !req.url.includes("oauth2")
        ? Response.json([{ ...juego, id: 6182, artworks: [img("ar1", 1), img("ar2", 2)], screenshots: Array.from({ length: 12 }, (_, i) => img(`sc${i}`, 10 + i)) }])
        : null;
    // Otro id: 3005 ya quedó importado (y fresco) en la prueba anterior
    const { imageOptions } = await (await importar(cookie, { source: "igdb", externalId: "6182", mediaType: "game" })).json<Imported>();
    expect(imageOptions).toHaveLength(12);
    expect(imageOptions.slice(0, 4).map((o) => o.kind)).toEqual(["cover", "artwork", "artwork", "screenshot"]);
  });

  it("id que no existe en la API → 404 not_found sin crear filas", async () => {
    const { cookie } = await usuario();
    const antes = await env.DB.prepare("SELECT count(*) AS n FROM catalog_items").first<{ n: number }>();
    expect((await importar(cookie, { source: "tmdb", externalId: "999999", mediaType: "movie" })).status).toBe(404);
    expect((await importar(cookie, { source: "igdb", externalId: "999999", mediaType: "game" })).status).toBe(404);
    expect(await env.DB.prepare("SELECT count(*) AS n FROM catalog_items").first<{ n: number }>()).toEqual(antes);
  });

  it("las listas devuelven el id externo como la búsqueda (sin prefijo), para marcar \"Ya está\" (D3)", async () => {
    const { cookie, actor } = await usuario();
    const g = await crearGrupo(actor);
    const peli = await (await importar(cookie, { source: "tmdb", externalId: "1924", mediaType: "movie" })).json<Imported>();
    const juego = await (await importar(cookie, { source: "igdb", externalId: "3005", mediaType: "game" })).json<Imported>();
    for (const { catalogItemId } of [peli, juego]) {
      expect((await call(`/api/g/${g}/catalogo`, { body: { catalogItemId }, cookie })).status).toBe(201);
    }
    expect((await call(`/api/biblioteca/${peli.catalogItemId}`, { method: "PUT", body: { status: "pending" }, cookie })).status).toBe(204);
    type Lista = { items: { item: { source: string; externalId: string } }[] };
    const grupo = await (await call(`/api/g/${g}/catalogo`, { cookie })).json<Lista>();
    expect(grupo.items.map((i) => `${i.item.source}:${i.item.externalId}`).sort()).toEqual(["igdb:3005", "tmdb:1924"]);
    const biblioteca = await (await call("/api/biblioteca", { cookie })).json<Lista>();
    expect(biblioteca.items.map((i) => i.item.externalId)).toEqual(["1924"]);
  });
});
