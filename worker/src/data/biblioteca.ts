// Biblioteca personal (spec 03 R-CA-11..14) y ficha del item (D2). Privada: toda consulta de user_items y
// user_ratings lleva user_id = actor.userId (DB-T05) y nada de aquí pasa por el GroupRoom.
import type { ItemStatus } from "@shared/enums";
import type { ItemDetailResponse, LibraryResponse } from "@shared/api";
import type { LibraryItemInput, LibraryQuery } from "@shared/schemas/catalogo";
import { AppError } from "../lib/errors";
import { catalogImageUrl, isAllowedItemImage } from "../lib/r2";
import type { Actor } from "../types";
import { imageOptionsSchema, ITEM_COLUMNS, toItemSummary, VISIBLE_RATING, type ItemRow } from "./catalogo";
import { requireActiveUser } from "./guards";

// Una lista de dos personas no llega a esto; es solo un tope para no pasar los 10 ms de CPU
const LIBRARY_LIMIT = 500;

type LibraryRow = ItemRow & { status: ItemStatus | null; custom_image_url: string | null; updated_at: number; rating: number | null; rating_custom: number | null };

/**
 * GET /api/biblioteca (R-CA-12): items activos con estado, nota activa o notas privadas. "Evaluados" = con
 * nota activa, tenga o no estado. Un item que se queda sin ninguno de los tres deja de verse sin borrarse.
 */
export async function listLibrary(env: Env, actor: Actor, query: LibraryQuery, now = Date.now()): Promise<LibraryResponse> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const { results } = await db
    .prepare(
      `SELECT ui.status, ui.custom_image_url, ui.updated_at, ur.rating, ur.rating_custom, ${ITEM_COLUMNS}
       FROM user_items ui
       JOIN catalog_items ci ON ci.id = ui.catalog_item_id
       LEFT JOIN user_ratings ur ON ur.user_id = ui.user_id AND ur.catalog_item_id = ui.catalog_item_id AND ur.deleted_at IS NULL
       WHERE ui.user_id = ?1 AND ui.deleted_at IS NULL
         AND (ui.status IS NOT NULL OR ur.rating IS NOT NULL OR ui.notes IS NOT NULL)
         AND (?2 IS NULL OR ci.media_type = ?2)
         AND (?3 IS NULL OR ui.status = ?3)
         AND (?4 = 0 OR ur.rating IS NOT NULL)
       ORDER BY ui.updated_at DESC
       LIMIT ${LIBRARY_LIMIT}`,
    )
    .bind(actor.userId, query.tipo ?? null, query.estado ?? null, query.evaluados ? 1 : 0)
    .all<LibraryRow>();
  const items = await Promise.all(
    results.map(async (r) => ({
      catalogItemId: r.item_id,
      status: r.status,
      rating: r.rating,
      ratingCustom: r.rating_custom,
      customImageUrl: await catalogImageUrl(env, r.custom_image_url, now),
      updatedAt: r.updated_at,
      item: await toItemSummary(env, r, now),
    })),
  );
  return { items };
}

/**
 * PUT /api/biblioteca/:catalogItemId: crea o restaura el item en mi biblioteca y cambia solo lo que viene
 * (estado, notas privadas, imagen). Notas vacías = sin notas. Un solo UPSERT; sin item del catálogo, not_found.
 */
export async function saveLibraryItem(env: Env, actor: Actor, catalogItemId: string, input: LibraryItemInput, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const image = input.customImageUrl ?? null;
  if (image !== null && !isAllowedItemImage(image, actor.userId)) throw new AppError("invalid_input");
  const notes = input.notes?.trim() ? input.notes : null;
  const has = (v: unknown) => (v === undefined ? 0 : 1);
  // ?3 estado · ?4 notas · ?5 imagen · ?6 ahora · ?7..?9 si viene cada campo
  const res = await db
    .prepare(
      `INSERT INTO user_items (user_id, catalog_item_id, status, notes, custom_image_url, created_at, updated_at)
       SELECT ?1, ci.id, ?3, ?4, ?5, ?6, ?6 FROM catalog_items ci WHERE ci.id = ?2
       ON CONFLICT (user_id, catalog_item_id) DO UPDATE SET
         deleted_at = NULL,
         status = CASE WHEN ?7 = 1 THEN excluded.status ELSE user_items.status END,
         notes = CASE WHEN ?8 = 1 THEN excluded.notes ELSE user_items.notes END,
         custom_image_url = CASE WHEN ?9 = 1 THEN excluded.custom_image_url ELSE user_items.custom_image_url END,
         updated_at = excluded.updated_at`,
    )
    .bind(actor.userId, catalogItemId, input.status ?? null, notes, image, now, has(input.status), has(input.notes), has(input.customImageUrl))
    .run();
  if (res.meta.changes === 0) throw new AppError("not_found");
}

/** PATCH /api/biblioteca/:catalogItemId (R-CA-13): quitar es borrado suave; la nota se mantiene */
export async function setLibraryDeleted(env: Env, actor: Actor, catalogItemId: string, deleted: boolean, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const res = await db
    .prepare(
      `UPDATE user_items SET deleted_at = CASE WHEN ?3 = 1 THEN COALESCE(deleted_at, ?4) ELSE NULL END, updated_at = ?4
       WHERE user_id = ?1 AND catalog_item_id = ?2`,
    )
    .bind(actor.userId, catalogItemId, deleted ? 1 : 0, now)
    .run();
  if (res.meta.changes === 0) throw new AppError("not_found");
}

type DetailItemRow = ItemRow & { original_title: string | null; overview: string | null; image_options: string };

/**
 * GET /api/catalogo/:catalogItemId (ficha D2). El item del catálogo lo puede leer cualquier sesión; lo mío
 * sale con user_id = actor; de mis grupos activos donde el item está en la lista, solo estado y promedio de
 * los integrantes activos (la misma regla que groupItemsWithRatings, R-CA-23, R-CA-24 y R-CA-26).
 */
export async function itemDetail(env: Env, actor: Actor, catalogItemId: string, now = Date.now()): Promise<ItemDetailResponse> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const [item, mine, rating, seasons, groups] = await db.batch([
    db.prepare(`SELECT ${ITEM_COLUMNS}, ci.original_title, ci.overview, ci.image_options FROM catalog_items ci WHERE ci.id = ?1`).bind(catalogItemId),
    db
      .prepare("SELECT status, notes, custom_image_url FROM user_items WHERE user_id = ?1 AND catalog_item_id = ?2 AND deleted_at IS NULL")
      .bind(actor.userId, catalogItemId),
    db.prepare("SELECT rating, rating_custom FROM user_ratings WHERE user_id = ?1 AND catalog_item_id = ?2 AND deleted_at IS NULL").bind(actor.userId, catalogItemId),
    db
      .prepare("SELECT season, rating FROM user_season_ratings WHERE user_id = ?1 AND catalog_item_id = ?2 AND deleted_at IS NULL ORDER BY season")
      .bind(actor.userId, catalogItemId),
    db
      .prepare(
        `SELECT gi.group_id, g.name AS group_name, gi.id, gi.status, gi.done_at,
                (SELECT round(avg(ur.rating), 1) FROM user_ratings ur
                   JOIN group_members m ON m.user_id = ur.user_id AND m.group_id = gi.group_id AND m.left_at IS NULL
                   JOIN profiles p ON p.id = m.user_id AND p.deactivated_at IS NULL
                  WHERE ur.catalog_item_id = gi.catalog_item_id AND ur.deleted_at IS NULL AND ${VISIBLE_RATING}) AS group_avg
         FROM group_items gi
         JOIN group_members me ON me.group_id = gi.group_id AND me.user_id = ?1 AND me.left_at IS NULL
         JOIN groups g ON g.id = gi.group_id AND g.archived_at IS NULL
         WHERE gi.catalog_item_id = ?2 AND gi.deleted_at IS NULL
         ORDER BY g.name`,
      )
      .bind(actor.userId, catalogItemId),
  ]);
  const row = item?.results[0] as DetailItemRow | undefined;
  if (!row) throw new AppError("not_found");
  const own = mine?.results[0] as { status: ItemStatus | null; notes: string | null; custom_image_url: string | null } | undefined;
  const rated = rating?.results[0] as { rating: number; rating_custom: number | null } | undefined;
  const groupRows = (groups?.results ?? []) as { group_id: string; group_name: string; id: string; status: ItemStatus; group_avg: number | null; done_at: number | null }[];
  return {
    item: {
      ...(await toItemSummary(env, row, now)),
      originalTitle: row.original_title,
      overview: row.overview,
      imageOptions: imageOptionsSchema.parse(JSON.parse(row.image_options)),
    },
    mine: {
      inLibrary: own !== undefined,
      status: own?.status ?? null,
      notes: own?.notes ?? null,
      rating: rated?.rating ?? null,
      ratingCustom: rated?.rating_custom ?? null,
      seasons: (seasons?.results ?? []) as { season: number; rating: number }[],
      customImageUrl: await catalogImageUrl(env, own?.custom_image_url ?? null, now),
    },
    groups: groupRows.map((g) => ({ groupId: g.group_id, groupName: g.group_name, groupItemId: g.id, status: g.status, groupAvg: g.group_avg, doneAt: g.done_at })),
  };
}
