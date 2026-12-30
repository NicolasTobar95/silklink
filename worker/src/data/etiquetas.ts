// Etiquetas del grupo en los items de la lista (T-93, R-CA-31..33, spec 00 §5). requireMember y group_id en
// todo WHERE: un id de otro grupo no coincide. Se leen con la lista (groupItemsWithRatings).
import { AppError } from "../lib/errors";
import type { Actor } from "../types";
import { requireMember } from "./guards";

/** Tope de etiquetas activas por item (R-CA-32) */
export const MAX_TAGS = 20;

/**
 * R-CA-31/32: agrega una etiqueta a un item activo de la lista. Si ya hay una activa igual (sin distinguir
 * mayúsculas) devuelve esa. `created` dice si hay que avisar al GroupRoom.
 */
export async function addTag(
  env: Env,
  actor: Actor,
  groupId: string,
  groupItemId: string,
  label: string,
  now = Date.now(),
): Promise<{ id: string; created: boolean }> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const newId = crypto.randomUUID();
  // ?1 grupo · ?2 item · ?3 etiqueta · ?4 actor · ?5 ahora · ?6 id nuevo · ?7 tope
  const [item, count, inserted, row] = await db.batch([
    db.prepare("SELECT 1 AS ok FROM group_items WHERE id = ?2 AND group_id = ?1 AND deleted_at IS NULL").bind(groupId, groupItemId),
    db
      .prepare("SELECT count(*) AS n FROM group_item_tags WHERE group_item_id = ?2 AND group_id = ?1 AND deleted_at IS NULL")
      .bind(groupId, groupItemId),
    db
      .prepare(
        `INSERT INTO group_item_tags (id, group_id, group_item_id, label, created_by, created_at, updated_at)
         SELECT ?6, gi.group_id, gi.id, ?3, ?4, ?5, ?5 FROM group_items gi
         WHERE gi.id = ?2 AND gi.group_id = ?1 AND gi.deleted_at IS NULL
           AND NOT EXISTS (SELECT 1 FROM group_item_tags t WHERE t.group_item_id = gi.id AND t.deleted_at IS NULL AND lower(t.label) = lower(?3))
           AND (SELECT count(*) FROM group_item_tags t WHERE t.group_item_id = gi.id AND t.deleted_at IS NULL) < ?7`,
      )
      .bind(groupId, groupItemId, label, actor.userId, now, newId, MAX_TAGS),
    db
      .prepare("SELECT id FROM group_item_tags WHERE group_item_id = ?2 AND group_id = ?1 AND deleted_at IS NULL AND lower(label) = lower(?3)")
      .bind(groupId, groupItemId, label),
  ]);
  if ((item?.results.length ?? 0) === 0) throw new AppError("not_found");
  const id = (row?.results[0] as { id: string } | undefined)?.id;
  if ((inserted?.meta.changes ?? 0) > 0) return { id: newId, created: true };
  if (id) return { id, created: false };
  // Ni la creó ni había una igual: el item ya tenía el tope
  if (((count?.results[0] as { n: number } | undefined)?.n ?? 0) >= MAX_TAGS) throw new AppError("too_many_tags");
  throw new AppError("not_found");
}

/** R-CA-31: quitar es borrado suave. Devuelve false si no había nada activo que quitar. */
/** Devuelve el item de la etiqueta si se quitó ahora (para avisar al grupo, T-100), o null si ya estaba quitada */
export async function removeTag(env: Env, actor: Actor, groupId: string, tagId: string, now = Date.now()): Promise<string | null> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const [updated, exists] = await db.batch([
    db
      .prepare("UPDATE group_item_tags SET deleted_at = ?4, deleted_by = ?3, updated_at = ?4 WHERE id = ?2 AND group_id = ?1 AND deleted_at IS NULL")
      .bind(groupId, tagId, actor.userId, now),
    db.prepare("SELECT group_item_id FROM group_item_tags WHERE id = ?2 AND group_id = ?1").bind(groupId, tagId),
  ]);
  const fila = exists?.results[0] as { group_item_id: string } | undefined;
  if (!fila) throw new AppError("not_found");
  return (updated?.meta.changes ?? 0) > 0 ? fila.group_item_id : null;
}
