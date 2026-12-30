// Notas de 0,5 a 5 en pasos de 0,5 (D-08, patrones §9). La SPA y el Worker validan igual.
export const RATING_MIN = 0.5;
export const RATING_MAX = 5;
export const RATING_STEP = 0.5;

export const isValidRating = (v: number) => Number.isFinite(v) && v >= RATING_MIN && v <= RATING_MAX && Number.isInteger(v * 2);

/** T-92: la nota fuera de escala es cualquier número de −1000 a 1000 con hasta un decimal (10, 100, −10, 4,9) */
export const CUSTOM_MIN = -1000;
export const CUSTOM_MAX = 1000;
export const isValidCustom = (v: number) => Number.isFinite(v) && v >= CUSTOM_MIN && v <= CUSTOM_MAX && Math.abs(v * 10 - Math.round(v * 10)) < 1e-6;

/** Valor que cuenta en promedios y filtros: acotado a 0,5–5 y redondeado a 0,5 (10 → 5, −10 → 0,5, 4,9 → 5) */
export const customToRating = (v: number) => Math.min(RATING_MAX, Math.max(RATING_MIN, Math.round(v * 2) / 2));

/** T-94: temporadas de 1 a 200 */
export const SEASON_MAX = 200;

/** 4.5 → "4,5"; 4 → "4" */
export const formatRating = (v: number) => v.toLocaleString("es-CL", { maximumFractionDigits: 1 });

export const roundTo1 = (v: number) => Math.round(v * 10) / 10;

/** Normalización de notas globales (R-CA-05): TMDB 0–10 y IGDB 0–100 a estrellas 0–5 con un decimal */
export const tmdbTo5 = (voteAverage: number) => roundTo1(voteAverage / 2);
export const igdbTo5 = (totalRating: number) => roundTo1(totalRating / 20);

/** Para dibujar 5 estrellas */
export function starStates(v: number): Array<"full" | "half" | "empty"> {
  return [1, 2, 3, 4, 5].map((i) => (v >= i ? "full" : v >= i - 0.5 ? "half" : "empty"));
}

/** Valor a partir de un toque: x relativo dentro de la estrella i (1..5); la mitad izquierda es media estrella */
export const ratingFromTap = (i: number, xRatio: number) => (xRatio < 0.5 ? i - 0.5 : i);
