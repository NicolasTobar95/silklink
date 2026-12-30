// Notas (spec 03 R-CA-19..30, patrones §5.3). Una fila por persona e item en user_ratings y una por temporada en
// user_season_ratings; siempre user_id = actor.userId. Las notas de otros solo salen de groupItemsWithRatings
// (spec 00 §5), que nunca lee las temporadas.
import { customToRating, isValidCustom, isValidRating } from "@shared/notas";
import { AppError } from "../lib/errors";
import type { Actor } from "../types";
import { requireActiveUser } from "./guards";

// Grupos a avisar (rating_changed): activos del usuario cuya lista activa contiene el item
const GROUPS_WITH_ITEM = `
  SELECT DISTINCT gi.group_id FROM group_items gi
  JOIN group_members m ON m.group_id = gi.group_id AND m.user_id = ?1 AND m.left_at IS NULL
  JOIN groups g ON g.id = gi.group_id AND g.archived_at IS NULL
  WHERE gi.catalog_item_id = ?2 AND gi.deleted_at IS NULL`;

// ?1 usuario · ?2 item: hay alguna temporada activa
const HAS_SEASONS = `EXISTS (SELECT 1 FROM user_season_ratings s WHERE s.user_id = ?1 AND s.catalog_item_id = ?2 AND s.deleted_at IS NULL)`;

// R-CA-28: promedio de las temporadas activas redondeado a 0,5 (round de SQLite redondea x,5 hacia arriba)
const SEASON_AVG = `(SELECT round(avg(s.rating) * 2) / 2.0 FROM user_season_ratings s
                      WHERE s.user_id = ?1 AND s.catalog_item_id = ?2 AND s.deleted_at IS NULL)`;

// R-CA-20: asegura el item en la biblioteca (sin estado si es nuevo; si estaba quitado lo restaura sin tocar su
// estado ni sus notas), si se cumple `cond`. ?1 usuario · ?2 item · ?3 ahora
const ensureLibrary = (cond: string) => `
  INSERT INTO user_items (user_id, catalog_item_id, created_at, updated_at)
  SELECT ?1, ci.id, ?3, ?3 FROM catalog_items ci WHERE ci.id = ?2 AND ${cond}
  ON CONFLICT (user_id, catalog_item_id) DO UPDATE SET deleted_at = NULL, updated_at = excluded.updated_at`;

const groupIds = (rows: unknown[] | undefined) => (rows ?? []).map((r) => (r as { group_id: string }).group_id);

/** Estrellas (`rating`) o nota fuera de escala (`custom`, R-CA-27) */
export type RateValue = { rating: number } | { custom: number };

/** Lo que se guarda: la nota acotada y, si no es una nota normal, el número especial */
function toStored(value: RateValue): { rating: number; custom: number | null } {
  if ("rating" in value) {
    if (!isValidRating(value.rating)) throw new AppError("invalid_rating");
    return { rating: value.rating, custom: null };
  }
  if (!isValidCustom(value.custom)) throw new AppError("invalid_rating");
  // Un número que ya es una nota normal (4,5) se guarda como estrellas
  if (isValidRating(value.custom)) return { rating: value.custom, custom: null };
  return { rating: customToRating(value.custom), custom: value.custom };
}

/**
 * R-CA-20/27: guarda la nota y asegura el item en la biblioteca. Nunca toca group_items. Con temporadas activas
 * la nota es su promedio y no se pone a mano (R-CA-29). Devuelve los grupos a avisar.
 */
export async function rateItem(env: Env, actor: Actor, catalogItemId: string, value: RateValue, now = Date.now()): Promise<string[]> {
  const { rating, custom } = toStored(value);
  const db = env.DB;
  await requireActiveUser(db, actor);
  const [seasons, rated, , groups] = await db.batch([
    db.prepare(`SELECT ${HAS_SEASONS} AS has`).bind(actor.userId, catalogItemId),
    db
      .prepare(
        `INSERT INTO user_ratings (user_id, catalog_item_id, rating, rating_custom, rated_at, updated_at)
         SELECT ?1, ci.id, ?3, ?5, ?4, ?4 FROM catalog_items ci WHERE ci.id = ?2 AND NOT ${HAS_SEASONS}
         ON CONFLICT (user_id, catalog_item_id) DO UPDATE SET
           rating = excluded.rating, rating_custom = excluded.rating_custom, deleted_at = NULL, updated_at = excluded.updated_at`,
      )
      .bind(actor.userId, catalogItemId, rating, now, custom),
    db.prepare(ensureLibrary(`NOT ${HAS_SEASONS}`)).bind(actor.userId, catalogItemId, now),
    db.prepare(GROUPS_WITH_ITEM).bind(actor.userId, catalogItemId),
  ]);
  if ((seasons?.results[0] as { has: number } | undefined)?.has) throw new AppError("rating_from_seasons");
  // Sin fila: el item del catálogo no existe
  if ((rated?.meta.changes ?? 0) === 0) throw new AppError("not_found");
  return groupIds(groups?.results);
}

/** R-CA-22: quitar la nota es borrado suave, también de sus temporadas (R-CA-29); no toca la biblioteca. */
export async function unrateItem(env: Env, actor: Actor, catalogItemId: string, now = Date.now()): Promise<string[]> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const [removed, , groups] = await db.batch([
    db
      .prepare("UPDATE user_ratings SET deleted_at = ?3, updated_at = ?3 WHERE user_id = ?1 AND catalog_item_id = ?2 AND deleted_at IS NULL")
      .bind(actor.userId, catalogItemId, now),
    db
      .prepare("UPDATE user_season_ratings SET deleted_at = ?3, updated_at = ?3 WHERE user_id = ?1 AND catalog_item_id = ?2 AND deleted_at IS NULL")
      .bind(actor.userId, catalogItemId, now),
    db.prepare(GROUPS_WITH_ITEM).bind(actor.userId, catalogItemId),
  ]);
  return (removed?.meta.changes ?? 0) > 0 ? groupIds(groups?.results) : [];
}

// ?1 usuario · ?2 item · ?3 ahora: la nota del item pasa a ser el promedio de las temporadas activas (si hay)
const RATING_FROM_SEASONS = `
  INSERT INTO user_ratings (user_id, catalog_item_id, rating, rating_custom, rated_at, updated_at)
  SELECT ?1, ?2, ${SEASON_AVG}, NULL, ?3, ?3 WHERE ${HAS_SEASONS}
  ON CONFLICT (user_id, catalog_item_id) DO UPDATE SET
    rating = excluded.rating, rating_custom = NULL, deleted_at = NULL, updated_at = excluded.updated_at`;

/** R-CA-28: nota de una temporada de una serie o un anime; la nota del item pasa a ser el promedio. */
export async function rateSeason(env: Env, actor: Actor, catalogItemId: string, season: number, rating: number, now = Date.now()): Promise<string[]> {
  if (!isValidRating(rating)) throw new AppError("invalid_rating");
  const db = env.DB;
  await requireActiveUser(db, actor);
  const [item, , , , groups] = await db.batch([
    db.prepare("SELECT media_type FROM catalog_items WHERE id = ?1").bind(catalogItemId),
    db
      .prepare(
        `INSERT INTO user_season_ratings (user_id, catalog_item_id, season, rating, rated_at, updated_at)
         SELECT ?1, ci.id, ?3, ?4, ?5, ?5 FROM catalog_items ci WHERE ci.id = ?2 AND ci.media_type IN ('series', 'anime')
         ON CONFLICT (user_id, catalog_item_id, season) DO UPDATE SET
           rating = excluded.rating, deleted_at = NULL, updated_at = excluded.updated_at`,
      )
      .bind(actor.userId, catalogItemId, season, rating, now),
    db.prepare(RATING_FROM_SEASONS).bind(actor.userId, catalogItemId, now),
    db.prepare(ensureLibrary(HAS_SEASONS)).bind(actor.userId, catalogItemId, now),
    db.prepare(GROUPS_WITH_ITEM).bind(actor.userId, catalogItemId),
  ]);
  const type = (item?.results[0] as { media_type: string } | undefined)?.media_type;
  if (type === undefined) throw new AppError("not_found");
  if (type !== "series" && type !== "anime") throw new AppError("seasons_not_allowed");
  return groupIds(groups?.results);
}

/** R-CA-30: quitar una temporada recalcula el promedio; sin temporadas, la nota queda como estaba. */
export async function unrateSeason(env: Env, actor: Actor, catalogItemId: string, season: number, now = Date.now()): Promise<string[]> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const [removed, , groups] = await db.batch([
    db
      .prepare(
        "UPDATE user_season_ratings SET deleted_at = ?4, updated_at = ?4 WHERE user_id = ?1 AND catalog_item_id = ?2 AND season = ?3 AND deleted_at IS NULL",
      )
      .bind(actor.userId, catalogItemId, season, now),
    db.prepare(RATING_FROM_SEASONS).bind(actor.userId, catalogItemId, now),
    db.prepare(GROUPS_WITH_ITEM).bind(actor.userId, catalogItemId),
  ]);
  return (removed?.meta.changes ?? 0) > 0 ? groupIds(groups?.results) : [];
}
