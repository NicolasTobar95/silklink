// IGDB (spec 03 R-CA-02..05, patrones §11): juegos con un token de Twitch (client_credentials). El token lo
// guarda data/tokens (lib no toca D1): quien llama pasa las funciones para leerlo y guardarlo.
import type { CatalogSearchResult, ImageOption } from "@shared/api";
import { igdbTo5 } from "@shared/notas";
import { z } from "zod";
import { AppError } from "./errors";
import { fetchJson, MAX_IMAGE_OPTIONS, MIN_VOTES, textOrNull, type ImportedItem } from "./externo";

const API = "https://api.igdb.com/v4/games";
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const IMG = "https://images.igdb.com/igdb/image/upload";
export const TOKEN_NAME = "twitch_igdb";
const MAX_RESULTS = 20;
/** Esperas ante 429 (patrones §11) */
const RETRY_MS = [500, 1_000, 2_000];

/**
 * game_type sin DLC, paquetes, mods, episodios ni actualizaciones (R-CA-02). Valores en T-56:
 * 0 juego principal, 4 expansión independiente, 8 remake, 9 remaster, 10 juego expandido, 11 port.
 */
export const GAME_TYPES = [0, 4, 8, 9, 10, 11] as const;

export type TokenStore = {
  get: () => Promise<string | null>;
  save: (value: string, expiresAt: number) => Promise<void>;
};

const tokenSchema = z.object({ access_token: z.string().min(1), expires_in: z.number().positive() });

const image = z.object({ image_id: z.string() });
const game = z.object({
  id: z.number(),
  name: z.string(),
  first_release_date: z.number().optional(),
  cover: image.optional(),
});
const gameDetail = game.extend({
  artworks: z.array(image).default([]),
  screenshots: z.array(image).default([]),
  genres: z.array(z.object({ name: z.string() })).default([]),
  summary: z.string().optional(),
  total_rating: z.number().optional(),
  total_rating_count: z.number().default(0),
});

const imageUrl = (id: string, size: "t_cover_big" | "t_screenshot_big") => `${IMG}/${size}/${id}.jpg`;
const yearOfUnix = (s: number | undefined) => {
  if (s === undefined) return null;
  const year = new Date(s * 1000).getUTCFullYear();
  return year >= 1870 && year <= 2100 ? year : null;
};
/** El texto de búsqueda va entre comillas en el cuerpo de Apicalypse: sin comillas ni barras */
const clean = (q: string) => q.replace(/["\\]/g, " ").trim();

/** `renovar`: IGDB rechazó el guardado (401: Twitch lo invalidó o se cambió el secreto) → se pide otro */
async function token(env: Env, store: TokenStore, now: number, renovar = false): Promise<string> {
  const cached = renovar ? null : await store.get();
  if (cached) return cached;
  const params = new URLSearchParams({ client_id: env.TWITCH_CLIENT_ID, client_secret: env.TWITCH_CLIENT_SECRET, grant_type: "client_credentials" });
  const { data } = await fetchJson(`${TOKEN_URL}?${params}`, { method: "POST" }, tokenSchema);
  if (!data) throw new AppError("external_unavailable");
  await store.save(data.access_token, now + data.expires_in * 1000);
  return data.access_token;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function query<T>(env: Env, store: TokenStore, body: string, schema: z.ZodType<T>, now: number): Promise<T> {
  const init = (t: string) => ({ method: "POST", headers: { "Client-ID": env.TWITCH_CLIENT_ID, Authorization: `Bearer ${t}`, accept: "application/json" }, body });
  let actual = await token(env, store, now);
  let renovado = false;
  for (let attempt = 0; ; attempt++) {
    const { status, data } = await fetchJson(API, init(actual), schema);
    if (data) return data;
    // Un solo reintento con token nuevo; no cuenta como intento de los 429
    if (status === 401 && !renovado) {
      renovado = true;
      actual = await token(env, store, now, true);
      attempt--;
      continue;
    }
    if (status !== 429) throw new AppError("external_unavailable");
    const delay = RETRY_MS[attempt];
    if (delay === undefined) throw new AppError("rate_limited");
    await wait(delay);
  }
}

export async function searchIgdb(env: Env, store: TokenStore, q: string, now = Date.now()): Promise<CatalogSearchResult[]> {
  const body = `search "${clean(q)}";
fields name, first_release_date, cover.image_id;
where version_parent = null & game_type = (${GAME_TYPES.join(",")});
limit ${MAX_RESULTS};`;
  const results = await query(env, store, body, z.array(game), now);
  return results.slice(0, MAX_RESULTS).map((g) => ({
    source: "igdb",
    externalId: String(g.id),
    mediaType: "game",
    title: g.name,
    originalTitle: null,
    year: yearOfUnix(g.first_release_date),
    posterUrl: g.cover ? imageUrl(g.cover.image_id, "t_cover_big") : null,
  }));
}

/** Detalle de un juego (R-CA-04, R-CA-05): la portada primero, después artes y capturas */
export async function fetchIgdbItem(env: Env, store: TokenStore, externalId: string, now = Date.now()): Promise<ImportedItem> {
  const body = `fields name, first_release_date, cover.image_id, artworks.image_id, screenshots.image_id, genres.name, summary, total_rating, total_rating_count;
where id = ${externalId};
limit 1;`;
  const [g] = await query(env, store, body, z.array(gameDetail), now);
  if (!g) throw new AppError("not_found");
  const options: ImageOption[] = [
    ...(g.cover ? [{ url: imageUrl(g.cover.image_id, "t_cover_big"), kind: "cover" as const }] : []),
    ...g.artworks.map((a) => ({ url: imageUrl(a.image_id, "t_screenshot_big"), kind: "artwork" as const })),
    ...g.screenshots.map((s) => ({ url: imageUrl(s.image_id, "t_screenshot_big"), kind: "screenshot" as const })),
  ];
  return {
    source: "igdb",
    externalId,
    mediaType: "game",
    title: g.name.trim().slice(0, 300) || "Sin título",
    originalTitle: null,
    year: yearOfUnix(g.first_release_date),
    genres: g.genres.map((x) => x.name),
    overview: textOrNull(g.summary),
    globalRating5: g.total_rating !== undefined && g.total_rating_count >= MIN_VOTES ? igdbTo5(g.total_rating) : null,
    imageUrl: options[0]?.url ?? null,
    imageOptions: options.slice(0, MAX_IMAGE_OPTIONS),
    rawSnapshot: { id: g.id, total_rating: g.total_rating ?? null, total_rating_count: g.total_rating_count, first_release_date: g.first_release_date ?? null },
  };
}
