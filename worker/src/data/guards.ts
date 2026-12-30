// Guardas de acceso (spec 00 §4, patrones §5.1). Reemplazan RLS: toda función de data/ empieza con una.
import { AppError } from "../lib/errors";
import type { Actor } from "../types";

export type Role = "owner" | "member";

export async function requireActiveUser(db: D1Database, actor: Actor): Promise<void> {
  const row = await db.prepare("SELECT 1 AS ok FROM profiles WHERE id = ?1 AND deactivated_at IS NULL").bind(actor.userId).first();
  if (!row) throw new AppError("account_deactivated");
}

// Integrante activo = membresía sin left_at, grupo sin archivar y cuenta sin desactivar (glosario del spec).
// Una sola consulta cubre is_active_user + is_group_member.
const MEMBER_SQL = `
  SELECT m.role AS role FROM group_members m
  JOIN groups g   ON g.id = m.group_id AND g.archived_at IS NULL
  JOIN profiles p ON p.id = m.user_id  AND p.deactivated_at IS NULL
  WHERE m.group_id = ?1 AND m.user_id = ?2 AND m.left_at IS NULL`;

export async function requireMember(db: D1Database, actor: Actor, groupId: string): Promise<Role> {
  const row = await db.prepare(MEMBER_SQL).bind(groupId, actor.userId).first<{ role: Role }>();
  if (!row) throw new AppError("not_member");
  return row.role;
}

export async function requireOwner(db: D1Database, actor: Actor, groupId: string): Promise<void> {
  if ((await requireMember(db, actor, groupId)) !== "owner") throw new AppError("not_owner");
}

/** Ambos son integrantes activos de algún grupo común no archivado (perfiles visibles, R-CG-08) */
export async function sharesGroupWith(db: D1Database, actor: Actor, otherUserId: string): Promise<boolean> {
  if (otherUserId === actor.userId) return true;
  const row = await db
    .prepare(
      `SELECT 1 AS ok FROM group_members a
       JOIN group_members b ON b.group_id = a.group_id AND b.user_id = ?2 AND b.left_at IS NULL
       JOIN groups g ON g.id = a.group_id AND g.archived_at IS NULL
       JOIN profiles pa ON pa.id = a.user_id AND pa.deactivated_at IS NULL
       WHERE a.user_id = ?1 AND a.left_at IS NULL
       LIMIT 1`,
    )
    .bind(actor.userId, otherUserId)
    .first();
  return Boolean(row);
}
