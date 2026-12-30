// Integrantes (spec 01 R-CG-23..25). Las condiciones van en SQL dentro del batch, no en JS (patrones §5.2).
import type { SocketMember } from "@shared/realtime";
import { AppError } from "../lib/errors";
import type { Actor } from "../types";
import { requireMember, requireOwner, type Role } from "./guards";

// Integrante activo con cuenta activa, el más antiguo primero (empate: menor user_id)
const OLDEST_ACTIVE = `
  SELECT m.user_id FROM group_members m JOIN profiles p ON p.id = m.user_id AND p.deactivated_at IS NULL
  WHERE m.group_id = ?1 AND m.left_at IS NULL
  ORDER BY m.joined_at, m.user_id LIMIT 1`;

/** Para el middleware memberOf de las rutas /api/g/:groupId/* (patrones §6.3) */
export function checkMember(env: Env, actor: Actor, groupId: string): Promise<Role> {
  return requireMember(env.DB, actor, groupId);
}

/** Datos que viajan con el socket del grupo (R-PL-18): nombre y color por orden de ingreso (sistema visual §7.7) */
export async function memberMeta(env: Env, actor: Actor, groupId: string): Promise<SocketMember> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const row = await db
    .prepare(
      `SELECT p.display_name AS displayName,
              (SELECT count(*) FROM group_members o
               WHERE o.group_id = m.group_id AND o.left_at IS NULL
                 AND (o.joined_at < m.joined_at OR (o.joined_at = m.joined_at AND o.user_id < m.user_id))) AS colorIndex
       FROM group_members m JOIN profiles p ON p.id = m.user_id
       WHERE m.group_id = ?1 AND m.user_id = ?2`,
    )
    .bind(groupId, actor.userId)
    .first<{ displayName: string; colorIndex: number }>();
  if (!row) throw new AppError("not_member");
  return { userId: actor.userId, ...row };
}

/**
 * R-CG-23: sale del grupo. Si era owner, el rol pasa al integrante activo más antiguo;
 * si no queda nadie, el grupo se archiva (archived: true).
 */
export async function leaveGroup(env: Env, actor: Actor, groupId: string, now = Date.now()): Promise<{ archived: boolean }> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const u = actor.userId;
  // El orden importa: el índice one_active_owner no admite dos owners ni por un instante
  const results = await db.batch([
    db.prepare("UPDATE group_members SET role = 'member' WHERE group_id = ?1 AND user_id = ?2 AND left_at IS NULL").bind(groupId, u),
    db.prepare("UPDATE group_members SET left_at = ?3 WHERE group_id = ?1 AND user_id = ?2 AND left_at IS NULL").bind(groupId, u, now),
    db
      .prepare(
        `UPDATE group_members SET role = 'owner'
         WHERE group_id = ?1 AND user_id = (${OLDEST_ACTIVE})
           AND NOT EXISTS (SELECT 1 FROM group_members WHERE group_id = ?1 AND role = 'owner' AND left_at IS NULL)`,
      )
      .bind(groupId),
    db
      .prepare(
        `UPDATE groups SET archived_at = ?2
         WHERE id = ?1 AND archived_at IS NULL AND NOT EXISTS (${OLDEST_ACTIVE})`,
      )
      .bind(groupId, now),
    db.prepare("UPDATE profiles SET last_group_id = NULL, updated_at = ?3 WHERE id = ?2 AND last_group_id = ?1").bind(groupId, u, now),
    db
      .prepare(
        `INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, created_at)
         VALUES (?1, ?2, 'member.left', 'member', ?2, ?3)`,
      )
      .bind(groupId, u, now),
  ]);
  return { archived: (results[3]?.meta.changes ?? 0) > 0 };
}

/** R-CG-24: el owner quita a otro integrante (salida forzada; no hay traspaso porque el quitado no es owner) */
export async function removeMember(env: Env, actor: Actor, groupId: string, userId: string, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireOwner(db, actor, groupId);
  if (userId === actor.userId) throw new AppError("invalid_input");
  // Marca de operación: left_at = now solo existe si la primera sentencia quitó a alguien
  const removed = "EXISTS (SELECT 1 FROM group_members WHERE group_id = ?1 AND user_id = ?2 AND left_at = ?3)";
  const results = await db.batch([
    db
      .prepare("UPDATE group_members SET left_at = ?3 WHERE group_id = ?1 AND user_id = ?2 AND left_at IS NULL AND role = 'member'")
      .bind(groupId, userId, now),
    db
      .prepare(`UPDATE profiles SET last_group_id = NULL, updated_at = ?3 WHERE id = ?2 AND last_group_id = ?1 AND ${removed}`)
      .bind(groupId, userId, now),
    db
      .prepare(
        `INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, created_at)
         SELECT ?1, ?4, 'member.removed', 'member', ?2, ?3 WHERE ${removed}`,
      )
      .bind(groupId, userId, now, actor.userId),
  ]);
  if ((results[0]?.meta.changes ?? 0) === 0) throw new AppError("not_found");
}
