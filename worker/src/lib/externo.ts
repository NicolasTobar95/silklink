// Llamadas a TMDB e IGDB (patrones §11): espera máxima, respuesta validada con Zod y errores traducidos.
// Un fallo de la API externa es external_unavailable (502): la SPA ofrece el alta manual (D3).
import type { ImageOption } from "@shared/api";
import type { MediaType } from "@shared/enums";
import type { z } from "zod";
import { AppError } from "./errors";

const TIMEOUT_MS = 8_000;

/** Lo que guarda la importación en catalog_items (R-CA-05) */
export type ImportedItem = {
  source: "tmdb" | "igdb";
  externalId: string;
  mediaType: MediaType;
  title: string;
  originalTitle: string | null;
  year: number | null;
  genres: string[];
  overview: string | null;
  globalRating5: number | null;
  imageUrl: string | null;
  imageOptions: ImageOption[];
  /** Solo los campos útiles: D1 limita el tamaño de la fila */
  rawSnapshot: Record<string, unknown>;
};

/** Hasta 12 opciones de imagen (R-CA-05) */
export const MAX_IMAGE_OPTIONS = 12;
/** Notas globales con menos votos no se guardan (patrones §11) */
export const MIN_VOTES = 10;

export const yearOf = (date: string | null | undefined) => {
  const year = Number(date?.slice(0, 4));
  return Number.isInteger(year) && year >= 1870 && year <= 2100 ? year : null;
};

export const textOrNull = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);

const SEARCH_TTL_S = 24 * 60 * 60;

/**
 * Caché de búsquedas de 24 h con la Cache API (patrones §11). En *.workers.dev no guarda nada y cada búsqueda
 * llama a la API (T-56); en local y con dominio propio sí funciona.
 */
export async function cachedSearch<T>(ctx: Pick<ExecutionContext, "waitUntil">, tipo: MediaType, q: string, run: () => Promise<T>): Promise<T> {
  const key = new Request(`https://cache.silklink.internal/catalogo/${tipo}/${encodeURIComponent(q.trim().toLowerCase())}`);
  const cache = caches.default;
  const hit = await cache.match(key);
  if (hit) return hit.json<T>();
  const data = await run();
  ctx.waitUntil(cache.put(key, Response.json(data, { headers: { "cache-control": `public, max-age=${SEARCH_TTL_S}` } })));
  return data;
}

type Fetcher = (request: Request) => Promise<Response>;
let simulado: Fetcher | null = null;

/**
 * Solo en desarrollo, sin claves de TMDB ni de Twitch o con EXTERNO_SIMULADO=1 (el E2E, T-65): TMDB e IGDB
 * responden con las respuestas grabadas de las pruebas (tests/fixtures/catalogo.ts), para probar el agregar sin
 * cuentas externas (T-59). En staging y producción ENVIRONMENT es otro y siempre se llama a las APIs reales.
 */
export async function prepararExterno(env: Env): Promise<void> {
  if (simulado || env.ENVIRONMENT !== "development") return;
  const conClaves = Boolean(env.TMDB_API_TOKEN || env.TWITCH_CLIENT_ID);
  // Se puede sobrescribir desde el proceso (CLOUDFLARE_INCLUDE_PROCESS_ENV): el tipo generado solo conoce ""
  if (conClaves && String(env.EXTERNO_SIMULADO ?? "") !== "1") return;
  const { respuestaExterna } = await import("../../../tests/fixtures/catalogo");
  simulado = async (request) => (await respuestaExterna(request)) ?? fetch(request);
}

/** fetch con espera máxima; la respuesta se valida con el esquema. Devuelve también el estado HTTP. */
export async function fetchJson<T>(url: string, init: RequestInit, schema: z.ZodType<T>): Promise<{ status: number; data: T | null }> {
  let res: Response;
  try {
    const request = new Request(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    res = await (simulado ?? fetch)(request);
  } catch {
    throw new AppError("external_unavailable");
  }
  if (!res.ok) return { status: res.status, data: null };
  const parsed = schema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new AppError("external_unavailable");
  return { status: res.status, data: parsed.data };
}
