// Invitaciones (spec 01 R-CG-14..21). El canje usa la marca de operación de patrones §5.2.
import { GROUP_CAPACITY, type GroupKind } from "@shared/enums";
import { INVITE_CODE_RE, normalizeInviteCode, type CreateInviteInput } from "@shared/schemas/grupos";
import { AppError } from "../lib/errors";
import type { Actor } from "../types";
import { requireActiveUser, requireMember } from "./guards";
import { newMemberReminders } from "./planes";

const DAY = 24 * 60 * 60 * 1000;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type InviteStatus = "valid" | "expired" | "revoked" | "used_up" | "full" | "archived" | "not_found";
export type InvitePreview =
  | { status: InviteStatus }
  | {
      status: InviteStatus;
      groupId: string;
      groupName: string;
      groupKind: GroupKind;
      inviterName: string;
      memberCount: number;
      expiresAt: number;
      alreadyMember: boolean;
    };

// Integrantes activos con cuenta activa (cuentan para el cupo, D-01)
const ACTIVE_COUNT = `
  SELECT count(*) FROM group_members m JOIN profiles p ON p.id = m.user_id AND p.deactivated_at IS NULL
  WHERE m.group_id = group_invites.group_id AND m.left_at IS NULL`;
const CAPACITY = `SELECT CASE g.kind WHEN 'pareja' THEN ${GROUP_CAPACITY.pareja} ELSE ${GROUP_CAPACITY.grupo} END
  FROM groups g WHERE g.id = group_invites.group_id`;

/** 8 caracteres sin sesgo: el alfabeto tiene 32 símbolos, así que byte % 32 reparte parejo (256 = 8 × 32) */
function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => ALPHABET[b % 32]).join("");
}

/** R-CG-14, R-CG-15. Devuelve el código. */
export async function createInvite(env: Env, actor: Actor, groupId: string, input: CreateInviteInput, now = Date.now()): Promise<string> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const info = await db
    .prepare(
      `SELECT g.kind AS kind, (SELECT count(*) FROM group_members m JOIN profiles p ON p.id = m.user_id AND p.deactivated_at IS NULL
                                WHERE m.group_id = g.id AND m.left_at IS NULL) AS active
       FROM groups g WHERE g.id = ?1`,
    )
    .bind(groupId)
    .first<{ kind: GroupKind; active: number }>();
  if (!info) throw new AppError("not_member");
  // Solo para avisar pronto: el cupo real se valida al aceptar, dentro del batch
  if (info.active >= GROUP_CAPACITY[info.kind]) throw new AppError("group_full");

  // En pareja no se elige nada: 1 uso y 7 días (R-CG-15)
  const pareja = info.kind === "pareja";
  const maxUses = pareja ? 1 : (input.maxUses ?? 10);
  const expiresAt = now + (pareja ? 7 : (input.expiresInDays ?? 7)) * DAY;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newCode();
    try {
      await db
        .prepare(
          `INSERT INTO group_invites (id, group_id, code, created_by, expires_at, max_uses, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
        )
        .bind(crypto.randomUUID(), groupId, code, actor.userId, expiresAt, maxUses, now)
        .run();
      return code;
    } catch (err) {
      // Choque con el índice único del código: probar otro
      if (!String(err).includes("UNIQUE")) throw err;
    }
  }
  throw new AppError("internal");
}

export type ActiveInvite = { id: string; code: string; uses: number; maxUses: number; expiresAt: number; createdAt: number };

/** R-CG-22: invitaciones vigentes del grupo (no revocadas, sin vencer y con usos), la más nueva primero */
export async function listActiveInvites(env: Env, actor: Actor, groupId: string, now = Date.now()): Promise<ActiveInvite[]> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const { results } = await db
    .prepare(
      `SELECT id, code, uses, max_uses AS maxUses, expires_at AS expiresAt, created_at AS createdAt
       FROM group_invites
       WHERE group_id = ?1 AND revoked_at IS NULL AND expires_at > ?2 AND uses < max_uses
       ORDER BY created_at DESC, id LIMIT 20`,
    )
    .bind(groupId, now)
    .all<ActiveInvite>();
  return results;
}

/** Revoca una invitación del grupo (cualquier integrante, D-02) */
export async function revokeInvite(env: Env, actor: Actor, groupId: string, inviteId: string, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const res = await db
    .prepare("UPDATE group_invites SET revoked_at = ?3 WHERE id = ?1 AND group_id = ?2 AND revoked_at IS NULL")
    .bind(inviteId, groupId, now)
    .run();
  if (res.meta.changes === 0) throw new AppError("not_found");
}

type InviteRow = {
  group_id: string;
  revoked_at: number | null;
  expires_at: number;
  uses: number;
  max_uses: number;
  kind: GroupKind;
  name: string;
  archived_at: number | null;
  active: number;
  inviter: string;
  member: number;
};

async function readInvite(db: D1Database, code: string, userId: string | null): Promise<InviteRow | null> {
  if (!INVITE_CODE_RE.test(code)) return null;
  return db
    .prepare(
      `SELECT i.group_id, i.revoked_at, i.expires_at, i.uses, i.max_uses, g.kind, g.name, g.archived_at,
              (${ACTIVE_COUNT.replaceAll("group_invites.group_id", "i.group_id")}) AS active,
              p.display_name AS inviter,
              EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = i.group_id AND m.user_id = ?2 AND m.left_at IS NULL) AS member
       FROM group_invites i
       JOIN groups g ON g.id = i.group_id
       JOIN profiles p ON p.id = i.created_by
       WHERE i.code = ?1`,
    )
    .bind(code, userId)
    .first<InviteRow>();
}

function statusOf(row: InviteRow | null, now: number): InviteStatus {
  if (!row) return "not_found";
  if (row.archived_at !== null) return "archived";
  if (row.revoked_at !== null) return "revoked";
  if (row.expires_at <= now) return "expired";
  if (row.uses >= row.max_uses) return "used_up";
  if (row.active >= GROUP_CAPACITY[row.kind]) return "full";
  return "valid";
}

/** R-CG-17: a anónimos solo el estado; con sesión, datos del grupo si es válida o si ya es integrante */
export async function invitePreview(env: Env, actor: Actor | null, rawCode: string, now = Date.now()): Promise<InvitePreview> {
  const db = env.DB;
  if (actor) await requireActiveUser(db, actor);
  const row = await readInvite(db, normalizeInviteCode(rawCode), actor?.userId ?? null);
  const status = statusOf(row, now);
  const alreadyMember = row?.member === 1 && row.archived_at === null;
  if (!actor || !row || (status !== "valid" && !alreadyMember)) return { status };
  return {
    status,
    groupId: row.group_id,
    groupName: row.name,
    groupKind: row.kind,
    inviterName: row.inviter,
    memberCount: row.active,
    expiresAt: row.expires_at,
    alreadyMember,
  };
}

/** R-CG-16..20: canje atómico. Devuelve el groupId (también si ya era integrante, sin consumir uso). */
export async function redeemInvite(env: Env, actor: Actor, rawCode: string, now = Date.now()): Promise<string> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const code = normalizeInviteCode(rawCode);
  const op = crypto.randomUUID();
  const u = actor.userId;

  const valid = `
    code = ?1 AND revoked_at IS NULL AND expires_at > ?2 AND uses < max_uses
    AND EXISTS (SELECT 1 FROM groups g WHERE g.id = group_invites.group_id AND g.archived_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM group_members m
                    WHERE m.group_id = group_invites.group_id AND m.user_id = ?3 AND m.left_at IS NULL)
    AND (${ACTIVE_COUNT}) < (${CAPACITY})`;
  const redeemed = "SELECT group_id FROM group_invites WHERE code = ?1 AND last_redeem_op = ?4";

  const results = await db.batch([
    db.prepare(`UPDATE group_invites SET uses = uses + 1, last_redeem_op = ?4 WHERE ${valid}`).bind(code, now, u, op),
    db
      .prepare(
        `INSERT INTO group_members (group_id, user_id, role, joined_at)
         SELECT group_id, ?3, 'member', ?2 FROM group_invites WHERE code = ?1 AND last_redeem_op = ?4
         ON CONFLICT (group_id, user_id) DO UPDATE SET left_at = NULL, role = 'member', joined_at = excluded.joined_at`,
      )
      .bind(code, now, u, op),
    db
      .prepare(`UPDATE profiles SET last_group_id = (${redeemed}), updated_at = ?2 WHERE id = ?3 AND EXISTS (${redeemed})`)
      .bind(code, now, u, op),
    db
      .prepare(
        `INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, created_at)
         SELECT group_id, ?3, 'member.joined', 'member', ?3, ?2 FROM group_invites WHERE code = ?1 AND last_redeem_op = ?4`,
      )
      .bind(code, now, u, op),
    // Recordatorios de los planes futuros del grupo (R-PN-11): solo si este canje ocurrió
    db.prepare(newMemberReminders(redeemed, "?3", "?2")).bind(code, now, u, op),
    db.prepare(redeemed).bind(code, now, u, op),
  ]);

  const groupId = (results[5]?.results[0] as { group_id: string } | undefined)?.group_id;
  if (groupId) return groupId;

  // No se canjeó: averiguar por qué. Es solo lectura, ya sin riesgo de carrera.
  const row = await readInvite(db, code, u);
  if (row && row.member === 1 && row.archived_at === null) return row.group_id; // R-CG-19
  const status = statusOf(row, now);
  if (status === "full" || status === "valid") throw new AppError("group_full");
  throw new AppError(`invite_invalid:${status}`);
}
