// Fotos de los recuerdos (spec 02 R-MR-13..18, spec 00 §5). Todo con requireMember y group_id en cada WHERE;
// solo se tocan fotos de recuerdos activos. El tope de 10 lo aplican los triggers de la base (too_many_photos).
import type { RegisterPhotosInput, SignPhotosInput, UpdatePhotoInput } from "@shared/schemas/mapa";
import { AppError } from "../lib/errors";
import { PHOTO_TTL_S, signGet } from "../lib/r2";
import type { Actor } from "../types";
import type { MapChange } from "./mapa";
import { requireMember } from "./guards";

const ACTIVITY = "INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, summary, created_at)";
const MEMORY_ACTIVE = "EXISTS (SELECT 1 FROM memories m WHERE m.id = p.memory_id AND m.group_id = ?1 AND m.deleted_at IS NULL)";

/** Antes de firmar una subida: integrante y recuerdo activo del grupo. Devuelve cuántas fotos activas tiene. */
export async function photoUploadTarget(env: Env, actor: Actor, groupId: string, memoryId: string): Promise<number> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const row = await db
    .prepare(
      `SELECT (SELECT count(*) FROM memory_photos WHERE memory_id = m.id AND deleted_at IS NULL) AS n
       FROM memories m WHERE m.id = ?2 AND m.group_id = ?1 AND m.deleted_at IS NULL`,
    )
    .bind(groupId, memoryId)
    .first<{ n: number }>();
  if (!row) throw new AppError("not_found");
  return row.n;
}

/**
 * Registrar fotos ya subidas a R2 (R-MR-15): al final de las activas, en el orden recibido, con una actividad
 * "agregó {n} fotos a". Todo o nada: si pasan de 10, el trigger aborta el batch completo.
 */
export async function registerPhotos(env: Env, actor: Actor, groupId: string, input: RegisterPhotosInput, now = Date.now()): Promise<string[]> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const ids = input.photos.map((p) => p.photoId);
  const inserts = input.photos.map((p) =>
    db
      .prepare(
        `INSERT INTO memory_photos (id, group_id, memory_id, r2_key, r2_thumb_key, width, height, bytes, position, uploaded_by, created_at)
         SELECT ?3, ?1, m.id, ?4, ?5, ?6, ?7, ?8,
                COALESCE((SELECT max(position) + 1 FROM memory_photos WHERE memory_id = m.id AND deleted_at IS NULL), 0), ?9, ?10
         FROM memories m WHERE m.id = ?2 AND m.group_id = ?1 AND m.deleted_at IS NULL`,
      )
      .bind(groupId, input.memoryId, p.photoId, p.key, p.thumbKey, p.width, p.height, p.bytes, actor.userId, now),
  );
  const results = await db.batch([
    ...inserts,
    db
      .prepare(`${ACTIVITY} SELECT ?1, ?3, 'photo.created', 'memory', m.id, json_object('title', m.title, 'n', CAST(?4 AS INTEGER)), ?5 FROM memories m WHERE m.id = ?2 AND m.group_id = ?1 AND m.deleted_at IS NULL`)
      .bind(groupId, input.memoryId, actor.userId, ids.length, now),
  ]);
  if (results.slice(0, ids.length).some((r) => (r.meta.changes ?? 0) === 0)) throw new AppError("not_found");
  return ids;
}

/**
 * Mover una foto a otra posición (0 = portada, R-MR-16) o borrarla/restaurarla (R-MR-18). Mover renumera las
 * activas del recuerdo 0..n en una sola sentencia. Restaurar con 10 activas: too_many_photos (trigger).
 */
export async function updatePhoto(env: Env, actor: Actor, groupId: string, id: string, input: UpdatePhotoInput, now = Date.now()): Promise<MapChange> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const exists = db.prepare(`SELECT p.deleted_at IS NOT NULL AS borrada FROM memory_photos p WHERE p.id = ?2 AND p.group_id = ?1 AND ${MEMORY_ACTIVE}`).bind(groupId, id);

  if (input.deleted !== undefined) {
    const del = input.deleted ? 1 : 0;
    const [updated, row] = await db.batch([
      db
        .prepare(
          `UPDATE memory_photos AS p SET
             deleted_by = CASE WHEN ?5 = 1 THEN ?3 ELSE NULL END,
             deleted_at = CASE WHEN ?5 = 1 THEN ?4 ELSE NULL END,
             -- Al restaurar vuelve al final
             position = CASE WHEN ?5 = 0 THEN COALESCE((SELECT max(o.position) + 1 FROM memory_photos o WHERE o.memory_id = p.memory_id AND o.deleted_at IS NULL), 0) ELSE position END
           WHERE p.id = ?2 AND p.group_id = ?1 AND (p.deleted_at IS NULL) = (?5 = 1) AND ${MEMORY_ACTIVE}`,
        )
        .bind(groupId, id, actor.userId, now, del),
      exists,
    ]);
    if ((row?.results.length ?? 0) === 0) throw new AppError("not_found");
    return (updated?.meta.changes ?? 0) > 0 ? { id, op: input.deleted ? "delete" : "update" } : null;
  }

  // Las demás activas, en su orden actual (0..n-2), dejan libre el lugar pedido; la movida va ahí (o al final)
  const [moved, row] = await db.batch([
    db
      .prepare(
        `WITH target AS (
           SELECT p.memory_id FROM memory_photos p WHERE p.id = ?2 AND p.group_id = ?1 AND p.deleted_at IS NULL AND ${MEMORY_ACTIVE}
         ), others AS (
           SELECT o.id, row_number() OVER (ORDER BY o.position, o.created_at, o.id) - 1 AS rk
           FROM memory_photos o JOIN target t ON o.memory_id = t.memory_id
           WHERE o.deleted_at IS NULL AND o.id <> ?2 AND o.group_id = ?1
         ), wanted AS (
           SELECT id, rk + (rk >= ?3) AS pos FROM others
           UNION ALL SELECT ?2, min(?3, (SELECT count(*) FROM others)) FROM target
         )
         UPDATE memory_photos SET position = wanted.pos FROM wanted
         WHERE memory_photos.id = wanted.id AND memory_photos.group_id = ?1 AND memory_photos.position IS NOT wanted.pos`,
      )
      .bind(groupId, id, input.position ?? 0),
    exists,
  ]);
  const state = row?.results[0] as { borrada: number } | undefined;
  if (!state || state.borrada) throw new AppError("not_found");
  return (moved?.meta.changes ?? 0) > 0 ? { id, op: "update" } : null;
}

/** POST /api/fotos/firmar (R-MR-17, AC-MR-08): solo fotos activas de recuerdos activos del grupo */
export async function signPhotos(env: Env, actor: Actor, input: SignPhotosInput, now = Date.now()): Promise<Record<string, string>> {
  const db = env.DB;
  await requireMember(db, actor, input.groupId);
  const { results } = await db
    .prepare(
      `SELECT p.id, p.r2_key, p.r2_thumb_key FROM memory_photos p
       WHERE p.group_id = ?1 AND p.deleted_at IS NULL AND ${MEMORY_ACTIVE} AND p.id IN (SELECT value FROM json_each(?2))`,
    )
    .bind(input.groupId, JSON.stringify(input.photoIds))
    .all<{ id: string; r2_key: string; r2_thumb_key: string }>();
  const out: Record<string, string> = {};
  for (const p of results) out[p.id] = await signGet(env, input.variant === "full" ? p.r2_key : p.r2_thumb_key, PHOTO_TTL_S, now);
  return out;
}
