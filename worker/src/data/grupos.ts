// Grupos (spec 01 R-CG-09..13). Cada función empieza con su guarda y escribe en un solo batch.
import type { CreateGroupInput } from "@shared/schemas/grupos";
import type { GroupDetail } from "@shared/api";
import { AppError } from "../lib/errors";
import { signGet } from "../lib/r2";
import type { Actor } from "../types";
import { requireActiveUser, requireMember, requireOwner } from "./guards";

/** R-CG-09: el creador queda como owner y el grupo pasa a ser su último grupo */
export async function createGroup(env: Env, actor: Actor, input: CreateGroupInput, now = Date.now()): Promise<string> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const id = crypto.randomUUID();
  await db.batch([
    db
      .prepare("INSERT INTO groups (id, name, kind, created_by, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)")
      .bind(id, input.name, input.kind, actor.userId, now),
    db.prepare("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?1, ?2, 'owner', ?3)").bind(id, actor.userId, now),
    db.prepare("UPDATE profiles SET last_group_id = ?1, updated_at = ?3 WHERE id = ?2").bind(id, actor.userId, now),
  ]);
  return id;
}

/** Grupo con sus integrantes activos (los que salieron no aparecen; los desactivados sí, con su etiqueta R-CG-28) */
export async function getGroup(env: Env, actor: Actor, groupId: string): Promise<GroupDetail> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const [group, members] = await db.batch([
    db.prepare("SELECT id, name, kind, created_at AS createdAt FROM groups WHERE id = ?1 AND archived_at IS NULL").bind(groupId),
    db
      .prepare(
        `SELECT m.user_id AS userId, p.display_name AS displayName, p.avatar_key AS avatarKey, m.role, m.joined_at AS joinedAt,
                p.deactivated_at IS NOT NULL AS deactivated
         FROM group_members m JOIN profiles p ON p.id = m.user_id
         WHERE m.group_id = ?1 AND m.left_at IS NULL
         ORDER BY m.joined_at, m.user_id`,
      )
      .bind(groupId),
  ]);
  const row = group?.results[0] as GroupDetail["group"] | undefined;
  // Se archivó entre la guarda y la lectura
  if (!row) throw new AppError("not_member");
  type Row = Omit<GroupDetail["members"][number], "deactivated" | "avatarUrl"> & { deactivated: number; avatarKey: string | null };
  const list = (members?.results ?? []) as Row[];
  return {
    group: row,
    // Comparten este grupo: sus avatares son visibles (R-CG-08). Las cuentas desactivadas se muestran sin foto.
    members: await Promise.all(
      list.map(async ({ avatarKey, ...m }) => ({
        ...m,
        deactivated: m.deactivated === 1,
        avatarUrl: avatarKey && m.deactivated !== 1 ? await signGet(env, avatarKey) : null,
      })),
    ),
  };
}

/** R-CG-11: cualquier integrante renombra */
export async function renameGroup(env: Env, actor: Actor, groupId: string, name: string, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  await db.batch([
    db.prepare("UPDATE groups SET name = ?2, updated_at = ?3 WHERE id = ?1 AND archived_at IS NULL").bind(groupId, name, now),
    db
      .prepare(
        `INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, summary, created_at)
         VALUES (?1, ?2, 'group.renamed', 'group', ?1, json_object('name', ?3), ?4)`,
      )
      .bind(groupId, actor.userId, name, now),
  ]);
}

/** R-CG-13: solo el owner. Los datos se conservan; el grupo desaparece para todos. */
export async function archiveGroup(env: Env, actor: Actor, groupId: string, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireOwner(db, actor, groupId);
  await db.batch([
    db.prepare("UPDATE groups SET archived_at = ?2 WHERE id = ?1 AND archived_at IS NULL").bind(groupId, now),
    db
      .prepare(
        `INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, created_at)
         VALUES (?1, ?2, 'group.archived', 'group', ?1, ?3)`,
      )
      .bind(groupId, actor.userId, now),
    db.prepare("UPDATE profiles SET last_group_id = NULL, updated_at = ?2 WHERE last_group_id = ?1").bind(groupId, now),
  ]);
}
