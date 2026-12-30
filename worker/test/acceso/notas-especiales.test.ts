// Nota fuera de escala (T-92, R-CA-27) y notas por temporada (T-94, R-CA-28..30). Las notas por temporada son
// privadas como user_ratings: los demás integrantes solo ven la nota del item, que es su promedio.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { agregarIntegrante, call, crearGrupo, crearUsuario } from "../helpers";

type Nota = { userId: string; rating: number; custom: number | null };
type GroupItem = { item: { id: string }; ratings: Nota[]; groupAvg: number | null; myRating: number | null; myCustom: number | null };
type Detail = { mine: { rating: number | null; ratingCustom: number | null; seasons: { season: number; rating: number }[] } };
type LibraryItem = { catalogItemId: string; rating: number | null; ratingCustom: number | null };

const uid = () => crypto.randomUUID().slice(0, 8);
const usuario = (nombre: string) => crearUsuario(`${nombre}.ne.${uid()}@silklink.test`, nombre);

async function itemManual(cookie: string, mediaType: "movie" | "series" | "anime" = "movie", title = "Scary Movie") {
  const res = await call("/api/catalogo/manual", { body: { mediaType, title, year: 2000 }, cookie });
  expect(res.status).toBe(201);
  return (await res.json<{ catalogItemId: string }>()).catalogItemId;
}

async function pareja() {
  const ana = await usuario("ana");
  const beto = await usuario("beto");
  const g = await crearGrupo(ana.actor);
  await agregarIntegrante(g, beto.actor);
  return { ana, beto, g };
}

const agregar = (g: string, catalogItemId: string, cookie: string) => call(`/api/g/${g}/catalogo`, { body: { catalogItemId }, cookie });
const nota = (item: string, body: Record<string, unknown>, cookie: string) => call(`/api/notas/${item}`, { method: "PUT", body, cookie });
const temporada = (item: string, n: number, rating: number, cookie: string) =>
  call(`/api/notas/${item}/temporadas/${n}`, { method: "PUT", body: { rating }, cookie });
const quitarTemporada = (item: string, n: number, cookie: string) => call(`/api/notas/${item}/temporadas/${n}`, { method: "DELETE", cookie });

async function lista(g: string, cookie: string) {
  const res = await call(`/api/g/${g}/catalogo`, { cookie });
  expect(res.status).toBe(200);
  return (await res.json<{ items: GroupItem[] }>()).items;
}

async function ficha(item: string, cookie: string) {
  const res = await call(`/api/catalogo/${item}`, { cookie });
  expect(res.status).toBe(200);
  return res.json<Detail>();
}

const fila = (userId: string, item: string) =>
  env.DB.prepare("SELECT rating, rating_custom, deleted_at FROM user_ratings WHERE user_id = ?1 AND catalog_item_id = ?2")
    .bind(userId, item)
    .first<{ rating: number; rating_custom: number | null; deleted_at: number | null }>();

describe("Nota fuera de escala (R-CA-27)", () => {
  it("guarda el número tal cual y su valor acotado a 0,5–5 para los promedios", async () => {
    const ana = await usuario("ana");
    const item = await itemManual(ana.cookie);
    for (const [custom, rating] of [
      [10, 5],
      [100, 5],
      [-10, 0.5],
      [0, 0.5],
      [4.9, 5],
      [3.2, 3],
    ] as const) {
      expect((await nota(item, { custom }, ana.cookie)).status).toBe(204);
      expect(await fila(ana.actor.userId, item)).toMatchObject({ rating, rating_custom: custom });
    }
  });

  it("un número que ya es una nota normal se guarda sin nota especial; uno inválido se rechaza", async () => {
    const ana = await usuario("ana");
    const item = await itemManual(ana.cookie);
    expect((await nota(item, { custom: 4.5 }, ana.cookie)).status).toBe(204);
    expect(await fila(ana.actor.userId, item)).toMatchObject({ rating: 4.5, rating_custom: null });
    for (const body of [{ custom: 4.33 }, { custom: 2000 }, { custom: -1001 }, { rating: 5, custom: 10 }, {}]) {
      const res = await nota(item, body, ana.cookie);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
  });

  it("volver a evaluar con estrellas borra la nota especial", async () => {
    const ana = await usuario("ana");
    const item = await itemManual(ana.cookie);
    await nota(item, { custom: 10 }, ana.cookie);
    expect((await nota(item, { rating: 3 }, ana.cookie)).status).toBe(204);
    expect(await fila(ana.actor.userId, item)).toMatchObject({ rating: 3, rating_custom: null });
  });

  it("el grupo ve el número especial y el promedio usa el valor acotado", async () => {
    const { ana, beto, g } = await pareja();
    const item = await itemManual(ana.cookie);
    expect((await agregar(g, item, ana.cookie)).status).toBe(201);
    await nota(item, { custom: 10 }, ana.cookie);
    await nota(item, { rating: 4 }, beto.cookie);
    const [visto] = await lista(g, beto.cookie);
    expect(visto?.ratings).toEqual(
      expect.arrayContaining([
        { userId: ana.actor.userId, rating: 5, custom: 10 },
        { userId: beto.actor.userId, rating: 4, custom: null },
      ]),
    );
    expect(visto?.groupAvg).toBe(4.5);
    const [mio] = await lista(g, ana.cookie);
    expect(mio).toMatchObject({ myRating: 5, myCustom: 10 });
    expect((await ficha(item, ana.cookie)).mine).toMatchObject({ rating: 5, ratingCustom: 10 });
    const bib = await call("/api/biblioteca", { cookie: ana.cookie });
    const items = (await bib.json<{ items: LibraryItem[] }>()).items;
    expect(items.find((i) => i.catalogItemId === item)).toMatchObject({ rating: 5, ratingCustom: 10 });
  });
});

describe("Notas por temporada (R-CA-28..30)", () => {
  it("la nota de la serie es el promedio de sus temporadas, redondeado a 0,5", async () => {
    const ana = await usuario("ana");
    const serie = await itemManual(ana.cookie, "series", "You");
    expect((await temporada(serie, 1, 4, ana.cookie)).status).toBe(204);
    expect(await fila(ana.actor.userId, serie)).toMatchObject({ rating: 4, deleted_at: null });
    await temporada(serie, 2, 5, ana.cookie);
    await temporada(serie, 3, 4, ana.cookie);
    // (4 + 5 + 4) / 3 = 4,33 → 4,5
    expect(await fila(ana.actor.userId, serie)).toMatchObject({ rating: 4.5, rating_custom: null });
    const { mine } = await ficha(serie, ana.cookie);
    expect(mine.seasons).toEqual([
      { season: 1, rating: 4 },
      { season: 2, rating: 5 },
      { season: 3, rating: 4 },
    ]);
    expect(mine.rating).toBe(4.5);
  });

  it("quitar una temporada recalcula; quitar la última deja la nota como estaba", async () => {
    const ana = await usuario("ana");
    const serie = await itemManual(ana.cookie, "anime", "Re:Zero");
    await temporada(serie, 1, 2, ana.cookie);
    await temporada(serie, 2, 4, ana.cookie);
    expect((await quitarTemporada(serie, 2, ana.cookie)).status).toBe(204);
    expect(await fila(ana.actor.userId, serie)).toMatchObject({ rating: 2 });
    await quitarTemporada(serie, 1, ana.cookie);
    expect(await fila(ana.actor.userId, serie)).toMatchObject({ rating: 2, deleted_at: null });
    expect((await ficha(serie, ana.cookie)).mine.seasons).toEqual([]);
    // Sin temporadas, la nota vuelve a ser editable
    expect((await nota(serie, { rating: 3.5 }, ana.cookie)).status).toBe(204);
  });

  it("con temporadas, la nota del item no se pone a mano; quitarla quita también las temporadas", async () => {
    const ana = await usuario("ana");
    const serie = await itemManual(ana.cookie, "series", "Dark");
    await temporada(serie, 1, 5, ana.cookie);
    for (const body of [{ rating: 3 }, { custom: 10 }]) {
      const res = await nota(serie, body, ana.cookie);
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: "rating_from_seasons" });
    }
    expect((await call(`/api/notas/${serie}`, { method: "DELETE", cookie: ana.cookie })).status).toBe(204);
    expect((await fila(ana.actor.userId, serie))?.deleted_at).not.toBeNull();
    expect((await ficha(serie, ana.cookie)).mine.seasons).toEqual([]);
  });

  it("solo series y anime tienen temporadas; temporada y nota se validan", async () => {
    const ana = await usuario("ana");
    const peli = await itemManual(ana.cookie, "movie");
    const res = await temporada(peli, 1, 4, ana.cookie);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "seasons_not_allowed" });
    const serie = await itemManual(ana.cookie, "series");
    expect((await temporada(serie, 0, 4, ana.cookie)).status).toBe(400);
    expect((await temporada(serie, 201, 4, ana.cookie)).status).toBe(400);
    expect(await (await temporada(serie, 1, 4.3, ana.cookie)).json()).toEqual({ error: "invalid_rating" });
    expect((await temporada(crypto.randomUUID(), 1, 4, ana.cookie)).status).toBe(404);
  });

  it("los demás integrantes solo ven la nota de la serie, nunca las temporadas", async () => {
    const { ana, beto, g } = await pareja();
    const serie = await itemManual(ana.cookie, "series", "Severance");
    await agregar(g, serie, ana.cookie);
    await temporada(serie, 1, 3, ana.cookie);
    await temporada(serie, 2, 5, ana.cookie);
    const [visto] = await lista(g, beto.cookie);
    expect(visto?.ratings).toEqual([{ userId: ana.actor.userId, rating: 4, custom: null }]);
    expect(JSON.stringify(visto)).not.toContain("season");
    expect((await ficha(serie, beto.cookie)).mine.seasons).toEqual([]);
    // Beto no puede tocar las temporadas de Ana: escribe siempre las suyas
    await temporada(serie, 1, 1, beto.cookie);
    expect((await ficha(serie, ana.cookie)).mine.seasons).toEqual([
      { season: 1, rating: 3 },
      { season: 2, rating: 5 },
    ]);
  });
});
