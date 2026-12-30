// Perfiles (spec 00 §3.2). Se crean desde el hook de registro de Better Auth (antes handle_new_user).
import type { MeResponse } from "@shared/api";
import { isValidTimeZone } from "@shared/fechas";
import type { UpdateProfileInput } from "@shared/schemas/perfil";
import type { Actor } from "../types";
import { AppError } from "../lib/errors";
import { signGet } from "../lib/r2";
import { requireActiveUser } from "./guards";

type NewUser = { id: string; name: string; timezone?: unknown };

/** Crea el perfil del usuario recién registrado (R-CG-01, R-CG-02). Idempotente. */
export async function createProfile(db: D1Database, user: NewUser, now = Date.now()): Promise<void> {
  const name = user.name.trim().slice(0, 40) || "Sin nombre";
  const timezone = typeof user.timezone === "string" && isValidTimeZone(user.timezone) ? user.timezone : "UTC";
  await db
    .prepare(
      `INSERT INTO profiles (id, display_name, timezone, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?4)
       ON CONFLICT (id) DO NOTHING`,
    )
    .bind(user.id, name, timezone, now)
    .run();
}

/** Lo usa el hook de creación de sesión para bloquear cuentas desactivadas (R-CG-27) */
export async function isDeactivated(db: D1Database, userId: string): Promise<boolean> {
  const row = await db.prepare("SELECT deactivated_at FROM profiles WHERE id = ?1").bind(userId).first<{ deactivated_at: number | null }>();
  return row?.deactivated_at != null;
}

/** GET /api/me: perfil propio y grupos activos, el de actividad más reciente primero (R-CG-12) */
export async function getMe(env: Env, actor: Actor): Promise<MeResponse> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const [profile, groups] = await db.batch([
    db
      .prepare(
        `SELECT display_name AS displayName, avatar_key AS avatarKey, timezone, last_group_id AS lastGroupId,
                notify_plan_reminders AS notifyPlanReminders, notify_plan_created AS notifyPlanCreated,
                notify_memory_activity AS notifyMemoryActivity
         FROM profiles WHERE id = ?1`,
      )
      .bind(actor.userId),
    db
      .prepare(
        `SELECT g.id, g.name, g.kind, m.role,
                max(g.updated_at, m.joined_at, coalesce((SELECT max(a.created_at) FROM activity_log a WHERE a.group_id = g.id), 0)) AS lastActivityAt
         FROM group_members m JOIN groups g ON g.id = m.group_id AND g.archived_at IS NULL
         WHERE m.user_id = ?1 AND m.left_at IS NULL
         ORDER BY lastActivityAt DESC, g.id`,
      )
      .bind(actor.userId),
  ]);
  type Flags = "notifyPlanReminders" | "notifyPlanCreated" | "notifyMemoryActivity";
  type Row = Omit<MeResponse["profile"], Flags | "avatarUrl"> & Record<Flags, number> & { avatarKey: string | null };
  const row = profile?.results[0] as Row | undefined;
  if (!row) throw new AppError("account_deactivated");
  const { avatarKey, ...p } = row;
  return {
    user: { id: actor.userId, email: actor.email },
    profile: {
      ...p,
      avatarUrl: avatarKey ? await signGet(env, avatarKey) : null,
      notifyPlanReminders: p.notifyPlanReminders === 1,
      notifyPlanCreated: p.notifyPlanCreated === 1,
      notifyMemoryActivity: p.notifyMemoryActivity === 1,
    },
    groups: (groups?.results ?? []) as MeResponse["groups"],
  };
}

/** R-CG-12: último grupo elegido. Solo se guarda si es integrante activo de ese grupo. */
export async function setLastGroup(env: Env, actor: Actor, groupId: string | null, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const res = await db
    .prepare(
      `UPDATE profiles SET last_group_id = ?2, updated_at = ?3
       WHERE id = ?1 AND (?2 IS NULL OR EXISTS (
         SELECT 1 FROM group_members m JOIN groups g ON g.id = m.group_id AND g.archived_at IS NULL
         WHERE m.group_id = ?2 AND m.user_id = ?1 AND m.left_at IS NULL))`,
    )
    .bind(actor.userId, groupId, now)
    .run();
  if (res.meta.changes === 0) throw new AppError("not_member");
}

// Grupos activos de la persona (para avisar a cada GroupRoom)
const ACTIVE_GROUPS = `
  SELECT g.id FROM group_members m JOIN groups g ON g.id = m.group_id AND g.archived_at IS NULL
  WHERE m.user_id = ?1 AND m.left_at IS NULL`;

const COLUMNS = {
  displayName: "display_name",
  timezone: "timezone",
  avatarKey: "avatar_key",
  notifyPlanReminders: "notify_plan_reminders",
  notifyPlanCreated: "notify_plan_created",
  notifyMemoryActivity: "notify_memory_activity",
} as const;

export type ProfileFields = Omit<UpdateProfileInput, "lastGroupId">;

/**
 * R-CG-07 y avisos: actualiza solo los campos recibidos (ya validados con Zod). La clave del avatar ya se
 * comprobó en el servicio (que es suya y que existe en R2); devuelve los grupos activos para avisarles.
 */
export async function updateProfile(env: Env, actor: Actor, fields: ProfileFields, now = Date.now()): Promise<string[]> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const entries = (Object.keys(COLUMNS) as (keyof ProfileFields)[]).flatMap((k) => (fields[k] === undefined ? [] : [[COLUMNS[k], fields[k]] as const]));
  if (entries.length === 0) return [];
  const sets = entries.map(([col], i) => `${col} = ?${i + 3}`).join(", ");
  const values = entries.map(([, v]) => (typeof v === "boolean" ? Number(v) : v));
  const [, groups] = await db.batch([
    db.prepare(`UPDATE profiles SET ${sets}, updated_at = ?2 WHERE id = ?1 AND deactivated_at IS NULL`).bind(actor.userId, now, ...values),
    db.prepare(ACTIVE_GROUPS).bind(actor.userId),
  ]);
  return (groups?.results ?? []).map((r) => String((r as { id: string }).id));
}

/** Guarda para lo que no toca la base pero exige una cuenta activa (firmar una subida, R-PL-14) */
export async function assertActiveUser(env: Env, actor: Actor): Promise<void> {
  await requireActiveUser(env.DB, actor);
}

// Integrante activo con cuenta activa (la de quien se desactiva ya no cuenta: el batch la marca primero)
const ACTIVE_OTHER = (alias: string) => `
  SELECT 1 FROM group_members o JOIN profiles p ON p.id = o.user_id AND p.deactivated_at IS NULL
  WHERE o.group_id = ${alias}.group_id AND o.left_at IS NULL`;

/**
 * R-CG-27 pasos 1 y 5 en un solo batch (el 4, push, llega en la Fase 4). No marca left_at: su contenido
 * sigue en los grupos y deja de contar como integrante activo por deactivated_at (R-CG-28, errores comunes 15).
 * Devuelve los grupos donde estaba, para cerrar sus sockets.
 */
export async function deactivateAccount(env: Env, actor: Actor, now = Date.now()): Promise<string[]> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const u = actor.userId;
  const mine = "group_id IN (SELECT group_id FROM group_members WHERE user_id = ?1 AND left_at IS NULL)";
  const [groups] = await db.batch([
    db.prepare(ACTIVE_GROUPS).bind(u),
    db.prepare("UPDATE profiles SET deactivated_at = ?2, updated_at = ?2 WHERE id = ?1 AND deactivated_at IS NULL").bind(u, now),
    // Traspaso como en leaveGroup (R-CG-23): primero deja de ser owner (índice one_active_owner)…
    db
      .prepare(
        `UPDATE group_members SET role = 'member'
         WHERE user_id = ?1 AND role = 'owner' AND left_at IS NULL AND EXISTS (${ACTIVE_OTHER("group_members")})`,
      )
      .bind(u),
    // …y el rol pasa al integrante activo más antiguo de cada grupo que quedó sin owner
    db
      .prepare(
        `UPDATE group_members SET role = 'owner'
         WHERE left_at IS NULL AND ${mine}
           AND user_id = (SELECT o.user_id FROM group_members o JOIN profiles p ON p.id = o.user_id AND p.deactivated_at IS NULL
                          WHERE o.group_id = group_members.group_id AND o.left_at IS NULL
                          ORDER BY o.joined_at, o.user_id LIMIT 1)
           AND NOT EXISTS (SELECT 1 FROM group_members w WHERE w.group_id = group_members.group_id AND w.role = 'owner' AND w.left_at IS NULL)`,
      )
      .bind(u),
    // Donde no queda nadie activo, el grupo se archiva
    db
      .prepare(
        `UPDATE groups SET archived_at = ?2, updated_at = ?2
         WHERE archived_at IS NULL AND id IN (SELECT group_id FROM group_members WHERE user_id = ?1 AND left_at IS NULL)
           AND NOT EXISTS (SELECT 1 FROM group_members o JOIN profiles p ON p.id = o.user_id AND p.deactivated_at IS NULL
                           WHERE o.group_id = groups.id AND o.left_at IS NULL)`,
      )
      .bind(u, now),
    // Sus dispositivos dejan de recibir notificaciones (R-CG-27 paso 4)
    db.prepare("UPDATE push_subscriptions SET disabled_at = ?2 WHERE user_id = ?1 AND disabled_at IS NULL").bind(u, now),
  ]);
  return (groups?.results ?? []).map((r) => String((r as { id: string }).id));
}
