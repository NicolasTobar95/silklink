// TMDB (spec 03 R-CA-02..05, patrones §11): pelis en /search/movie; series y anime en /search/tv, donde anime
// son los resultados con el género Animación (16) y series el resto (D-09). Textos en es-ES.
import type { CatalogSearchResult, ImageOption } from "@shared/api";
import type { MediaType } from "@shared/enums";
import { tmdbTo5 } from "@shared/notas";
import { z } from "zod";
import { AppError } from "./errors";
import { fetchJson, MAX_IMAGE_OPTIONS, MIN_VOTES, textOrNull, yearOf, type ImportedItem } from "./externo";

const BASE = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";
export const ANIMATION_GENRE = 16;
const MAX_RESULTS = 20;

const path = z.string().nullable().optional();

const movieResult = z.object({
  id: z.number(),
  title: z.string(),
  original_title: z.string().optional(),
  release_date: z.string().optional(),
  poster_path: path,
});
const tvResult = z.object({
  id: z.number(),
  name: z.string(),
  original_name: z.string().optional(),
  first_air_date: z.string().optional(),
  poster_path: path,
  genre_ids: z.array(z.number()).default([]),
});
const searchOf = <T extends z.ZodType>(result: T) => z.object({ results: z.array(result) });

const detail = z.object({
  id: z.number(),
  title: z.string().optional(),
  name: z.string().optional(),
  original_title: z.string().optional(),
  original_name: z.string().optional(),
  release_date: z.string().optional(),
  first_air_date: z.string().optional(),
  genres: z.array(z.object({ name: z.string() })).default([]),
  overview: z.string().nullable().optional(),
  vote_average: z.number().default(0),
  vote_count: z.number().default(0),
  poster_path: path,
});
const images = z.object({ posters: z.array(z.object({ file_path: z.string() })).default([]) });

const imageUrl = (p: string | null | undefined, size: "w185" | "w500") => (p ? `${IMG}/${size}${p}` : null);
/** El título original solo si es distinto (R-CA-03: "si existe") */
const original = (title: string, orig: string | undefined) => (orig && orig !== title ? orig : null);

async function get<T>(env: Env, url: string, schema: z.ZodType<T>): Promise<T> {
  const { status, data } = await fetchJson(url, { headers: { Authorization: `Bearer ${env.TMDB_API_TOKEN}`, accept: "application/json" } }, schema);
  if (status === 429) throw new AppError("rate_limited");
  if (status === 404) throw new AppError("not_found");
  if (!data) throw new AppError("external_unavailable");
  return data;
}

export async function searchTmdb(env: Env, mediaType: Exclude<MediaType, "game">, q: string): Promise<CatalogSearchResult[]> {
  const query = encodeURIComponent(q);
  if (mediaType === "movie") {
    const { results } = await get(env, `${BASE}/search/movie?query=${query}&language=es-ES&include_adult=false`, searchOf(movieResult));
    return results.slice(0, MAX_RESULTS).map((r) => ({
      source: "tmdb",
      externalId: String(r.id),
      mediaType,
      title: r.title,
      originalTitle: original(r.title, r.original_title),
      year: yearOf(r.release_date),
      posterUrl: imageUrl(r.poster_path, "w185"),
    }));
  }
  const { results } = await get(env, `${BASE}/search/tv?query=${query}&language=es-ES&include_adult=false`, searchOf(tvResult));
  const anime = mediaType === "anime";
  return results
    .filter((r) => r.genre_ids.includes(ANIMATION_GENRE) === anime)
    .slice(0, MAX_RESULTS)
    .map((r) => ({
      source: "tmdb",
      externalId: String(r.id),
      mediaType,
      title: r.name,
      originalTitle: original(r.name, r.original_name),
      year: yearOf(r.first_air_date),
      posterUrl: imageUrl(r.poster_path, "w185"),
    }));
}

/** Detalle e imágenes de un resultado (R-CA-04, R-CA-05). Pósters 2:3: el por defecto primero. */
export async function fetchTmdbItem(env: Env, mediaType: Exclude<MediaType, "game">, externalId: string): Promise<ImportedItem> {
  const kind = mediaType === "movie" ? "movie" : "tv";
  const [d, imgs] = await Promise.all([
    get(env, `${BASE}/${kind}/${externalId}?language=es-ES`, detail),
    get(env, `${BASE}/${kind}/${externalId}/images?include_image_language=es,en,null`, images),
  ]);
  const title = (d.title ?? d.name ?? "").trim().slice(0, 300) || "Sin título";
  const poster = imageUrl(d.poster_path, "w500");
  const options: ImageOption[] = [];
  for (const p of [d.poster_path, ...imgs.posters.map((i) => i.file_path)]) {
    const url = imageUrl(p, "w500");
    if (url && !options.some((o) => o.url === url)) options.push({ url, kind: "poster" });
  }
  return {
    source: "tmdb",
    externalId,
    mediaType,
    title,
    originalTitle: original(title, d.original_title ?? d.original_name),
    year: yearOf(d.release_date ?? d.first_air_date),
    genres: d.genres.map((g) => g.name),
    overview: textOrNull(d.overview),
    globalRating5: d.vote_count >= MIN_VOTES ? tmdbTo5(d.vote_average) : null,
    imageUrl: poster,
    imageOptions: options.slice(0, MAX_IMAGE_OPTIONS),
    rawSnapshot: { id: d.id, kind, vote_average: d.vote_average, vote_count: d.vote_count, release_date: d.release_date ?? d.first_air_date ?? null },
  };
}
