// Caché de miniaturas de fotos en el service worker (T-89, idea del dueño).
//
// Las URLs de R2 van firmadas y la firma cambia cada hora (signGet en worker/src/lib/r2.ts): el navegador las veía
// como imágenes nuevas y volvía a bajar todas las portadas del mapa. Pero cada miniatura tiene una clave única que
// nunca se reescribe (groups/{g}/memories/{m}/{foto}_thumb.webp), así que se guarda por esa clave, sin la firma, y
// se sirve desde la caché para siempre. Solo miniaturas de R2: nunca /api ni /ws (R-PL-07) ni fotos grandes.
//
// Este módulo lo usan el service worker (servir) y la SPA (borrar al cerrar sesión): sin DOM ni WebWorker.

export const CACHE_PORTADAS = "silklink-portadas-v1";
/** Tope de miniaturas guardadas (~15–30 KB cada una): al pasarlo se borran las más antiguas */
export const MAX_PORTADAS = 500;

const R2_HOST = /\.r2\.cloudflarestorage\.com$/;
const MINIATURA = /\/groups\/[^/]+\/memories\/[^/]+\/[^/]+_thumb\.(?:webp|jpg)$/;

export const esPortada = (url: URL) => url.protocol === "https:" && R2_HOST.test(url.hostname) && MINIATURA.test(url.pathname);

/** La clave de la caché es la URL sin la firma (query string) */
export const clavePortada = (url: URL) => `${url.origin}${url.pathname}`;

/**
 * Primero la caché; si no está, la red. La petición a R2 va en modo CORS (el bucket lo permite para la app): una
 * respuesta "opaca" (no-cors, la que pide un <img>) Chrome la cuenta como varios MB de cuota y no se guarda.
 */
export async function servirPortada(url: URL, cache: Cache, red: (href: string) => Promise<Response>): Promise<Response> {
  const clave = clavePortada(url);
  const guardada = await cache.match(clave);
  if (guardada) return guardada;
  const res = await red(url.href);
  if (res.ok && res.type !== "opaque") {
    await cache.put(clave, res.clone());
    await recortar(cache);
  }
  return res;
}

async function recortar(cache: Cache) {
  const claves = await cache.keys();
  // cache.keys() devuelve en orden de inserción: las primeras son las más antiguas
  for (const req of claves.slice(0, Math.max(0, claves.length - MAX_PORTADAS))) await cache.delete(req);
}

/** Al cerrar sesión: en un computador compartido no deben quedar fotos privadas guardadas */
export async function borrarPortadas(): Promise<void> {
  if (typeof caches === "undefined") return;
  await caches.delete(CACHE_PORTADAS).catch(() => false);
}
