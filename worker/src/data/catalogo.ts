// Catálogo base (spec 03, spec 00 §5). catalog_items: lectura para cualquier sesión; alta manual aquí y
// la importación en la Fase 3. group_items: requireMember. user_items y user_ratings llegan con la
// biblioteca (Fase 3) y nunca se leen de otra persona: las notas ajenas solo salen de groupItemsWithRatings.
import type { ItemStatus, MediaType } from "@shared/enums";
import type { CatalogItemSummary, GroupItemsResponse, ImportResponse } from "@shared/api";
import type { AddGroupItemInput, ManualItemInput, UpdateGroupItemInput } from "@shared/schemas/catalogo";
import { z } from "zod";
import { AppError } from "../lib/errors";
import type { ImportedItem } from "../lib/externo";
import { catalogImageUrl, isAllowedItemImage, isOwnCoverKey } from "../lib/r2";
import type { Actor } from "../types";
import { requireActiveUser, requireMember } from "./guards";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Resultado de una escritura en la lista: qué avisar al GroupRoom (null = no cambió nada) */
export type GroupItemChange = { id: string; op: "insert" | "update" } | null;

/** R-CA-08: item manual. La imagen solo puede ser una portada propia covers/{yo}/… (no URLs arbitrarias). */
export async function createManualItem(env: Env, actor: Actor, input: ManualItemInput, now = Date.now()): Promise<string> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const image = input.imageUrl ?? null;
  if (image !== null && !isOwnCoverKey(image, actor.userId)) throw new AppError("invalid_input");
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO catalog_items (id, source, external_id, media_type, title, year, image_url, created_by, fetched_at)
       VALUES (?1, 'manual', ?2, ?3, ?4, ?5, ?6, ?7, ?8)`,
    )
    .bind(id, crypto.randomUUID(), input.mediaType, input.title, input.year ?? null, image, actor.userId, now)
    .run();
  return id;
}

/** Importaciones de menos de 30 días no vuelven a llamar a la API (R-CA-04) */
export const IMPORT_FRESH_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Clave externa guardada: en TMDB las pelis y las series numeran aparte (la peli 1399 no es la serie 1399),
 * así que se guarda "movie/1399" o "tv/1399"; en IGDB, el id tal cual (T-57).
 */
export const externalKey = (source: "tmdb" | "igdb", mediaType: MediaType, externalId: string) =>
  source === "tmdb" ? `${mediaType === "movie" ? "movie" : "tv"}/${externalId}` : externalId;

/** El id como lo usa la API (sin el prefijo movie/ o tv/ de TMDB, T-57): así la SPA marca "Ya está" (D3) */
export const publicExternalId = (source: string, key: string) => (source === "tmdb" ? key.slice(key.indexOf("/") + 1) : key);

export const imageOptionsSchema = z.array(z.object({ url: z.string(), kind: z.enum(["poster", "cover", "artwork", "screenshot"]) }));

/** Item ya importado hace menos de 30 días, o null si hay que pedirlo a la API */
export async function findFreshImport(
  env: Env,
  actor: Actor,
  source: "tmdb" | "igdb",
  key: string,
  now = Date.now(),
): Promise<ImportResponse | null> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const row = await db
    .prepare("SELECT id, image_options FROM catalog_items WHERE source = ?1 AND external_id = ?2 AND fetched_at > ?3")
    .bind(source, key, now - IMPORT_FRESH_MS)
    .first<{ id: string; image_options: string }>();
  return row ? { catalogItemId: row.id, imageOptions: imageOptionsSchema.parse(JSON.parse(row.image_options)) } : null;
}

/**
 * R-CA-04/05: upsert por (source, external_id) como proceso del sistema (created_by nulo). Al refrescar se
 * conserva el id y el tipo con que se importó la primera vez; lo demás se reemplaza.
 */
export async function upsertImportedItem(env: Env, actor: Actor, item: ImportedItem, now = Date.now()): Promise<ImportResponse> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const row = await db
    .prepare(
      `INSERT INTO catalog_items (id, source, external_id, media_type, title, original_title, year, genres, overview,
                                  global_rating_5, image_url, image_options, raw_snapshot, fetched_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
       ON CONFLICT (source, external_id) DO UPDATE SET
         title = excluded.title, original_title = excluded.original_title, year = excluded.year,
         genres = excluded.genres, overview = excluded.overview, global_rating_5 = excluded.global_rating_5,
         image_url = excluded.image_url, image_options = excluded.image_options,
         raw_snapshot = excluded.raw_snapshot, fetched_at = excluded.fetched_at
       RETURNING id`,
    )
    .bind(
      crypto.randomUUID(),
      item.source,
      externalKey(item.source, item.mediaType, item.externalId),
      item.mediaType,
      item.title,
      item.originalTitle,
      item.year,
      JSON.stringify(item.genres),
      item.overview,
      item.globalRating5,
      item.imageUrl,
      JSON.stringify(item.imageOptions),
      JSON.stringify(item.rawSnapshot),
      now,
    )
    .first<{ id: string }>();
  if (!row) throw new AppError("external_unavailable");
  return { catalogItemId: row.id, imageOptions: item.imageOptions };
}

// Título del item para el resumen de la actividad (pantallas.md F6), sin joins al mostrarla
const ITEM_OF = `FROM group_items gi JOIN catalog_items ci ON ci.id = gi.catalog_item_id`;

/**
 * R-CA-09: agrega a la lista o restaura con estado pendiente. Si ya estaba activo no cambia nada. Alta y
 * restauración marcan listed_at/listed_by (R-CA-26).
 * La actividad depende del estado anterior: va antes del upsert (restaurado) o busca el id nuevo (creado).
 */
export async function addGroupItem(env: Env, actor: Actor, groupId: string, input: AddGroupItemInput, now = Date.now()): Promise<{ id: string; change: GroupItemChange }> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const image = input.customImageUrl ?? null;
  if (image !== null && !isAllowedItemImage(image, actor.userId)) throw new AppError("invalid_input");
  const newId = crypto.randomUUID();
  const u = actor.userId;
  const [restored, , created, row] = await db.batch([
    db
      .prepare(
        `INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, summary, created_at)
         SELECT ?1, ?3, 'group_item.restored', 'group_item', gi.id, json_object('title', ci.title), ?4 ${ITEM_OF}
         WHERE gi.group_id = ?1 AND gi.catalog_item_id = ?2 AND gi.deleted_at IS NOT NULL`,
      )
      .bind(groupId, input.catalogItemId, u, now),
    db
      .prepare(
        `INSERT INTO group_items (id, group_id, catalog_item_id, status, custom_image_url, added_by, created_at, updated_at, updated_by, listed_at, listed_by)
         SELECT ?5, ?1, ci.id, 'pending', ?6, ?3, ?4, ?4, ?3, ?4, ?3 FROM catalog_items ci WHERE ci.id = ?2
         ON CONFLICT (group_id, catalog_item_id) DO UPDATE SET
           deleted_at = NULL, deleted_by = NULL, status = 'pending',
           listed_at = excluded.listed_at, listed_by = excluded.listed_by,
           custom_image_url = COALESCE(excluded.custom_image_url, group_items.custom_image_url),
           updated_at = excluded.updated_at, updated_by = excluded.updated_by
         WHERE group_items.deleted_at IS NOT NULL`,
      )
      .bind(groupId, input.catalogItemId, u, now, newId, image),
    db
      .prepare(
        `INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, summary, created_at)
         SELECT ?1, ?2, 'group_item.created', 'group_item', gi.id, json_object('title', ci.title), ?3 ${ITEM_OF} WHERE gi.id = ?4`,
      )
      .bind(groupId, u, now, newId),
    db.prepare("SELECT id FROM group_items WHERE group_id = ?1 AND catalog_item_id = ?2").bind(groupId, input.catalogItemId),
  ]);
  const id = (row?.results[0] as { id: string } | undefined)?.id;
  // Sin fila: el item del catálogo no existe
  if (!id) throw new AppError("not_found");
  if ((created?.meta.changes ?? 0) > 0) return { id, change: { id, op: "insert" } };
  if ((restored?.meta.changes ?? 0) > 0) return { id, change: { id, op: "update" } };
  return { id, change: null };
}

/**
 * R-CA-15: cambia estado o imagen, quita o restaura. Solo toca la fila si algo cambia (repetir el mismo
 * estado no la reordena ni registra actividad). El WHERE lleva group_id: un id de otro grupo no coincide.
 * T-97: al pasar a 'done' guarda done_at = ahora y al salir lo borra; `doneAt` lo cambia a mano, solo si el
 * item queda terminado (si no, no cambia nada). No puede ser futura (un día de margen por zonas horarias).
 */
export async function updateGroupItem(
  env: Env,
  actor: Actor,
  groupId: string,
  groupItemId: string,
  input: UpdateGroupItemInput,
  now = Date.now(),
): Promise<GroupItemChange> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  if (input.customImageUrl != null && !isAllowedItemImage(input.customImageUrl, actor.userId)) throw new AppError("invalid_input");
  const status = input.status ?? null;
  const setImage = input.customImageUrl === undefined ? 0 : 1;
  const image = input.customImageUrl ?? null;
  const del = input.deleted === undefined ? null : input.deleted ? 1 : 0;
  const doneAt = input.doneAt ?? null;
  if (doneAt !== null && doneAt > now + DAY_MS) throw new AppError("invalid_input");
  // La actividad lee el estado anterior: va antes del UPDATE. ?1 grupo · ?2 id · ?3 actor · ?4 ahora · ?5 extra
  const log = (action: string, summary: string, when: string, ...extra: string[]) =>
    db
      .prepare(
        `INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, summary, created_at)
         SELECT ?1, ?3, '${action}', 'group_item', gi.id, ${summary}, ?4 ${ITEM_OF} WHERE gi.id = ?2 AND gi.group_id = ?1 AND ${when}`,
      )
      .bind(groupId, groupItemId, actor.userId, now, ...extra);
  const logs = [
    ...(status ? [log("group_item.status", "json_object('title', ci.title, 'status', ?5)", "gi.status <> ?5", status)] : []),
    ...(del === 1 ? [log("group_item.deleted", "json_object('title', ci.title)", "gi.deleted_at IS NULL")] : []),
    ...(del === 0 ? [log("group_item.restored", "json_object('title', ci.title)", "gi.deleted_at IS NOT NULL")] : []),
  ];

  // UPDATE: ?5 estado · ?6 cambia imagen · ?7 imagen · ?8 borrar (1) / restaurar (0) · ?9 fecha de terminado
  const results = await db.batch([
    ...logs,
    db
      .prepare(
        `UPDATE group_items SET
           status = COALESCE(?5, status),
           custom_image_url = CASE WHEN ?6 = 1 THEN ?7 ELSE custom_image_url END,
           done_at = CASE
             WHEN ?9 IS NOT NULL AND COALESCE(?5, status) = 'done' THEN ?9
             WHEN ?5 IS NOT NULL AND ?5 <> status THEN CASE WHEN ?5 = 'done' THEN ?4 ELSE NULL END
             ELSE done_at END,
           deleted_by = CASE WHEN ?8 = 1 AND deleted_at IS NULL THEN ?3 WHEN ?8 = 0 THEN NULL ELSE deleted_by END,
           listed_at = CASE WHEN ?8 = 0 AND deleted_at IS NOT NULL THEN ?4 ELSE listed_at END,
           listed_by = CASE WHEN ?8 = 0 AND deleted_at IS NOT NULL THEN ?3 ELSE listed_by END,
           deleted_at = CASE WHEN ?8 = 1 THEN COALESCE(deleted_at, ?4) WHEN ?8 = 0 THEN NULL ELSE deleted_at END,
           updated_at = ?4, updated_by = ?3
         WHERE id = ?2 AND group_id = ?1
           AND ((?5 IS NOT NULL AND status <> ?5)
             OR (?6 = 1 AND custom_image_url IS NOT ?7)
             OR (?8 = 1 AND deleted_at IS NULL)
             OR (?8 = 0 AND deleted_at IS NOT NULL)
             OR (?9 IS NOT NULL AND COALESCE(?5, status) = 'done' AND done_at IS NOT ?9))`,
      )
      .bind(groupId, groupItemId, actor.userId, now, status, setImage, image, del, doneAt),
    db.prepare("SELECT 1 AS ok FROM group_items WHERE id = ?2 AND group_id = ?1").bind(groupId, groupItemId),
  ]);
  const [updated, exists] = results.slice(-2);
  if ((exists?.results.length ?? 0) === 0) throw new AppError("not_found");
  return (updated?.meta.changes ?? 0) > 0 ? { id: groupItemId, op: "update" } : null;
}

const ratingsSchema = z.array(z.object({ userId: z.string(), rating: z.number(), custom: z.number().nullable() }));
const genresSchema = z.array(z.string());
const tagsSchema = z.array(z.object({ id: z.string(), label: z.string() }));

/** Columnas del item del catálogo que muestran las listas (alias `ci`); se leen con toItemSummary */
export const ITEM_COLUMNS = "ci.id AS item_id, ci.source, ci.external_id, ci.media_type, ci.title, ci.year, ci.genres, ci.global_rating_5, ci.image_url";

export type ItemRow = {
  item_id: string;
  source: CatalogItemSummary["source"];
  external_id: string;
  media_type: MediaType;
  title: string;
  year: number | null;
  genres: string;
  global_rating_5: number | null;
  image_url: string | null;
};

/** El item como lo muestran las listas: géneros parseados y portada propia firmada (T-08) */
export async function toItemSummary(env: Env, r: ItemRow, now: number): Promise<CatalogItemSummary> {
  return {
    id: r.item_id,
    source: r.source,
    externalId: publicExternalId(r.source, r.external_id),
    mediaType: r.media_type,
    title: r.title,
    year: r.year,
    genres: genresSchema.parse(JSON.parse(r.genres)),
    globalRating5: r.global_rating_5,
    imageUrl: await catalogImageUrl(env, r.image_url, now),
  };
}

type GroupItemRow = ItemRow & {
  id: string;
  status: ItemStatus;
  done_at: number | null;
  updated_at: number;
  custom_image_url: string | null;
  ratings: string;
  my_rating: number | null;
  my_custom: number | null;
  added_by: string;
  tags: string;
};

/**
 * R-CA-26 (H1, T-66): la nota `ur` del integrante `m` se ve en la lista de `gi` si se puso (o se volvió a
 * guardar) desde que el item entró a la lista y desde que la persona entró al grupo, o si es de quien puso el
 * item en la lista (agregar es compartir). Así nadie sondea notas agregando y quitando un item.
 */
export const VISIBLE_RATING = `((ur.user_id = gi.listed_by AND gi.listed_at >= m.joined_at) OR ur.updated_at >= max(gi.listed_at, m.joined_at))`;

/**
 * groupItemsWithRatings (patrones §5.4, DB-T06): la lista activa del grupo con las notas de sus integrantes
 * activos. Solo items que están en la lista y notas visibles según R-CA-26: nunca deja ver notas de la
 * biblioteca privada de nadie. myRating es la nota del que pide, se vea o no en el grupo.
 */
export async function groupItemsWithRatings(
  env: Env,
  actor: Actor,
  groupId: string,
  filters: { mediaType?: MediaType; groupItemId?: string } = {},
): Promise<GroupItemsResponse> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  // T-100: pedir un solo item va directo por su id (antes recorría la lista entera del grupo). Ninguno de los dos
  // filtros se arma con datos del usuario: solo se elige cuál de los dos textos fijos va.
  const filtro = filters.groupItemId !== undefined ? "gi.id = ?3 AND gi.group_id = ?1" : "gi.group_id = ?1 AND (?2 IS NULL OR ci.media_type = ?2)";
  const { results } = await db
    .prepare(
      `WITH active_members AS MATERIALIZED (
         SELECT m.user_id, m.joined_at FROM group_members m
         JOIN profiles p ON p.id = m.user_id AND p.deactivated_at IS NULL
         WHERE m.group_id = ?1 AND m.left_at IS NULL
       )
       SELECT gi.id, gi.status, gi.done_at, gi.updated_at, gi.custom_image_url, COALESCE(gi.listed_by, gi.added_by) AS added_by,
              ${ITEM_COLUMNS},
              (SELECT json_group_array(json_object('userId', ur.user_id, 'rating', ur.rating, 'custom', ur.rating_custom))
                 FROM user_ratings ur JOIN active_members m ON m.user_id = ur.user_id
                WHERE ur.catalog_item_id = gi.catalog_item_id AND ur.deleted_at IS NULL AND ${VISIBLE_RATING}) AS ratings,
              mine.rating AS my_rating, mine.rating_custom AS my_custom,
              (SELECT json_group_array(json_object('id', t.id, 'label', t.label))
                 FROM (SELECT t.id, t.label FROM group_item_tags t
                        WHERE t.group_item_id = gi.id AND t.group_id = gi.group_id AND t.deleted_at IS NULL
                        ORDER BY t.created_at, t.id) t) AS tags
       FROM group_items gi
       JOIN catalog_items ci ON ci.id = gi.catalog_item_id
       LEFT JOIN user_ratings mine ON mine.user_id = ?4 AND mine.catalog_item_id = gi.catalog_item_id AND mine.deleted_at IS NULL
       WHERE ${filtro}
         AND gi.deleted_at IS NULL
       ORDER BY gi.updated_at DESC`,
    )
    .bind(groupId, filters.mediaType ?? null, filters.groupItemId ?? null, actor.userId)
    .all<GroupItemRow>();

  const now = Date.now();
  const items = await Promise.all(
    results.map(async (r) => {
      const ratings = ratingsSchema.parse(JSON.parse(r.ratings));
      return {
        id: r.id,
        status: r.status,
        doneAt: r.done_at,
        updatedAt: r.updated_at,
        customImageUrl: await catalogImageUrl(env, r.custom_image_url, now),
        item: await toItemSummary(env, r, now),
        ratings,
        // T-100: el promedio sale de las mismas notas visibles (antes una segunda subconsulta por item)
        groupAvg: promedio(ratings),
        myRating: r.my_rating,
        myCustom: r.my_custom,
        addedBy: r.added_by,
        tags: tagsSchema.parse(JSON.parse(r.tags)),
      };
    }),
  );
  return { items };
}

/** Promedio con un decimal, como round(avg(rating), 1) de SQLite; null sin notas */
export function promedio(ratings: { rating: number }[]): number | null {
  if (!ratings.length) return null;
  const avg = ratings.reduce((s, r) => s + r.rating, 0) / ratings.length;
  return Math.round(avg * 10) / 10;
}
