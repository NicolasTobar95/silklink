// Push y outbox (spec 04 R-PN-12..22, spec 05 §5). Dos tipos de funciones:
//   - del usuario (suscribirse, desuscribirse, probar): reciben el Actor y empiezan con requireActiveUser;
//   - del sistema (tick y /internal/push/:id): sin Actor, nunca se llaman desde una ruta de usuario (matriz: SIS).
// Reciben env (no db) para que los servicios no toquen env.DB (DB-T10).
import type { NotificationKind } from "@shared/enums";
import type { PushSubscribeInput } from "@shared/schemas/planes";
import { textoPrueba, textoRecordatorio } from "@shared/textos-notificaciones";
import type { Actor } from "../types";
import { requireActiveUser } from "./guards";
import { insertOutbox } from "./notificaciones";

/** Un reclamo de más de 10 minutos se considera abandonado (el tick murió a la mitad) */
const RECLAMO_VENCIDO = 10 * 60_000;
/** R-PN-21: tras 5 intentos fallidos la notificación queda con last_error y no se reintenta */
export const MAX_INTENTOS = 5;

// ---------- Usuario ----------

/**
 * POST /api/push/suscribir. Upsert por endpoint: si el mismo navegador cambia de persona (cerró sesión y entró
 * otra), la suscripción pasa a la nueva y se reactiva.
 */
export async function subscribe(env: Env, actor: Actor, input: PushSubscribeInput, userAgent: string | null, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  await db
    .prepare(
      `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, user_agent, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT (endpoint) DO UPDATE SET
         user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
         user_agent = excluded.user_agent, disabled_at = NULL`,
    )
    .bind(crypto.randomUUID(), actor.userId, input.endpoint, input.keys.p256dh, input.keys.auth, userAgent?.slice(0, 300) ?? null, now)
    .run();
}

/** POST /api/push/desuscribir: solo la suscripción propia de ese endpoint */
export async function unsubscribe(env: Env, actor: Actor, endpoint: string, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  await db
    .prepare("UPDATE push_subscriptions SET disabled_at = ?3 WHERE endpoint = ?1 AND user_id = ?2 AND disabled_at IS NULL")
    .bind(endpoint, actor.userId, now)
    .run();
}

/** POST /api/push/estado: si este dispositivo (endpoint) sigue activo para quien pregunta */
export async function subscriptionActive(env: Env, actor: Actor, endpoint: string): Promise<boolean> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const row = await db
    .prepare("SELECT 1 AS ok FROM push_subscriptions WHERE endpoint = ?1 AND user_id = ?2 AND disabled_at IS NULL")
    .bind(endpoint, actor.userId)
    .first();
  return row !== null;
}

/** POST /api/push/probar: encola "Las notificaciones funcionan" para quien lo pide. Devuelve el id a enviar. */
export async function enqueueTest(env: Env, actor: Actor, now = Date.now()): Promise<string> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const id = crypto.randomUUID();
  await insertOutbox(db, actor.userId, "plan_reminder", textoPrueba(), now, undefined, id).run();
  return id;
}

// ---------- Sistema (tick) ----------

type Vencido = {
  id: string;
  plan_id: string;
  user_id: string;
  group_id: string;
  group_name: string;
  title: string;
  starts_at: number;
  plan_ok: number;
  member_ok: number;
  notify: number;
  timezone: string;
};

/**
 * claimDueReminders (spec 04 contratos, R-PN-12, R-PN-16, R-PL-10). Devuelve cuántas notificaciones encoló.
 *   1. Reclama los vencidos con UPDATE … RETURNING (atómico: dos ticks en paralelo no reclaman la misma fila).
 *   2. Lee plan, grupo y destinatario de esos ids y decide en JS: omitir o armar el texto en SU zona horaria.
 *   3. Un batch de tres sentencias (JSON con json_each): outbox, sent_at y skipped_at.
 */
/**
 * Tope de recordatorios por tick (T-77): con 500 vencidos el tick midió 42 ms de CPU en staging; con 100 queda
 * cerca de los 10 ms del plan gratis. Los que sobran salen en el tick siguiente (5 minutos después).
 */
export const RECORDATORIOS_POR_TICK = 100;

export async function claimDueReminders(env: Env, { limit = RECORDATORIOS_POR_TICK, now = Date.now() } = {}): Promise<{ queued: number; skipped: number }> {
  const db = env.DB;
  const { results: claimed } = await db
    .prepare(
      `UPDATE plan_reminders SET claimed_at = ?1
       WHERE id IN (SELECT id FROM plan_reminders
                    WHERE remind_at <= ?1 AND sent_at IS NULL AND skipped_at IS NULL AND (claimed_at IS NULL OR claimed_at < ?2)
                    ORDER BY remind_at LIMIT ?3)
       RETURNING id`,
    )
    .bind(now, now - RECLAMO_VENCIDO, limit)
    .all<{ id: string }>();
  if (claimed.length === 0) return { queued: 0, skipped: 0 };

  const { results } = await db
    .prepare(
      `SELECT r.id, r.plan_id, r.user_id, p.group_id, g.name AS group_name, p.title, p.starts_at,
              (p.status = 'scheduled' AND p.deleted_at IS NULL AND g.archived_at IS NULL) AS plan_ok,
              (m.user_id IS NOT NULL AND pr.deactivated_at IS NULL) AS member_ok,
              pr.notify_plan_reminders AS notify, pr.timezone
       FROM plan_reminders r
       JOIN plans p ON p.id = r.plan_id
       JOIN groups g ON g.id = p.group_id
       JOIN profiles pr ON pr.id = r.user_id
       LEFT JOIN group_members m ON m.group_id = p.group_id AND m.user_id = r.user_id AND m.left_at IS NULL
       WHERE r.id IN (SELECT value FROM json_each(?1))`,
    )
    .bind(JSON.stringify(claimed.map((c) => c.id)))
    .all<Vencido>();

  const enviar: { id: string; user_id: string; title: string; body: string; url: string; tag: string | null }[] = [];
  const enviados: string[] = [];
  const omitidos: string[] = [];
  for (const r of results) {
    // El plan ya empezó (tick atrasado), se canceló o borró, el integrante salió o apagó los recordatorios
    if (r.starts_at <= now || r.plan_ok !== 1 || r.member_ok !== 1 || r.notify !== 1) {
      omitidos.push(r.id);
      continue;
    }
    const t = textoRecordatorio({ groupId: r.group_id, groupName: r.group_name, planId: r.plan_id, title: r.title, startsAt: r.starts_at }, now, r.timezone);
    enviar.push({ id: crypto.randomUUID(), user_id: r.user_id, ...t });
    enviados.push(r.id);
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO notification_outbox (id, user_id, kind, title, body, url, tag, created_at)
         SELECT json_extract(value, '$.id'), json_extract(value, '$.user_id'), 'plan_reminder', json_extract(value, '$.title'),
                json_extract(value, '$.body'), json_extract(value, '$.url'), json_extract(value, '$.tag'), ?2
         FROM json_each(?1)`,
      )
      .bind(JSON.stringify(enviar), now),
    db.prepare("UPDATE plan_reminders SET sent_at = ?2 WHERE id IN (SELECT value FROM json_each(?1)) AND sent_at IS NULL").bind(JSON.stringify(enviados), now),
    db.prepare("UPDATE plan_reminders SET skipped_at = ?2 WHERE id IN (SELECT value FROM json_each(?1)) AND sent_at IS NULL").bind(JSON.stringify(omitidos), now),
  ]);
  return { queued: enviar.length, skipped: omitidos.length };
}

/** claimOutbox (spec 04 contratos): reclama hasta `limit` notificaciones pendientes. 40 < 50 subrequests del plan gratis. */
export async function claimOutbox(env: Env, { limit = 40, now = Date.now() } = {}): Promise<string[]> {
  const { results } = await env.DB.prepare(
    `UPDATE notification_outbox SET claimed_at = ?1, attempts = attempts + 1
     WHERE id IN (SELECT id FROM notification_outbox
                  WHERE sent_at IS NULL AND attempts < ?4 AND (claimed_at IS NULL OR claimed_at < ?2)
                  ORDER BY created_at LIMIT ?3)
     RETURNING id`,
  )
    .bind(now, now - RECLAMO_VENCIDO, limit, MAX_INTENTOS)
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

export type OutboxRow = { id: string; user_id: string; kind: NotificationKind; title: string; body: string; url: string; tag: string | null };
export type SubscriptionRow = { id: string; endpoint: string; p256dh: string; auth: string };

/** Para /internal/push/:id: la notificación (si sigue pendiente) y las suscripciones activas de su destinatario */
export async function outboxForSend(env: Env, id: string): Promise<{ n: OutboxRow; subs: SubscriptionRow[] } | null> {
  const db = env.DB;
  const [n, subs] = await db.batch([
    db.prepare("SELECT id, user_id, kind, title, body, url, tag FROM notification_outbox WHERE id = ?1 AND sent_at IS NULL").bind(id),
    db
      .prepare(
        `SELECT s.id, s.endpoint, s.p256dh, s.auth FROM push_subscriptions s
         JOIN notification_outbox o ON o.user_id = s.user_id AND o.id = ?1
         JOIN profiles p ON p.id = s.user_id AND p.deactivated_at IS NULL
         WHERE s.disabled_at IS NULL ORDER BY s.created_at LIMIT 10`,
      )
      .bind(id),
  ]);
  const row = n?.results[0] as OutboxRow | undefined;
  if (!row) return null;
  return { n: row, subs: (subs?.results ?? []) as SubscriptionRow[] };
}

/**
 * Resultado del envío (R-PN-21): last_used_at de las que funcionaron, disabled_at de las que respondieron 404/410.
 * La notificación queda enviada si llegó a al menos una o si ya no queda ninguna suscripción activa (no tiene
 * sentido reintentar); si no, guarda el error y claimOutbox la reintenta hasta MAX_INTENTOS.
 */
export async function recordSendResult(
  env: Env,
  id: string,
  r: { sent: string[]; gone: string[]; failed: number; error: string | null },
  now = Date.now(),
): Promise<void> {
  const db = env.DB;
  const terminado = r.sent.length > 0 || r.failed === 0;
  await db.batch([
    db.prepare("UPDATE push_subscriptions SET last_used_at = ?2 WHERE id IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(r.sent), now),
    db.prepare("UPDATE push_subscriptions SET disabled_at = ?2 WHERE id IN (SELECT value FROM json_each(?1)) AND disabled_at IS NULL").bind(JSON.stringify(r.gone), now),
    terminado
      ? db.prepare("UPDATE notification_outbox SET sent_at = ?2, last_error = NULL WHERE id = ?1 AND sent_at IS NULL").bind(id, now)
      : db.prepare("UPDATE notification_outbox SET last_error = ?2 WHERE id = ?1 AND sent_at IS NULL").bind(id, (r.error ?? "error").slice(0, 500)),
  ]);
}

/**
 * Purga diaria (spec 05 §5 paso 6), una vez al día después de las 04:00 UTC: cron_runs de más de 90 días y
 * api_rate_limits de más de 1 día. Devuelve true si purgó (se anota en stats.purged del tick).
 */
export async function purgeIfDue(env: Env, now = Date.now()): Promise<boolean> {
  const db = env.DB;
  const DIA = 24 * 60 * 60_000;
  const hoy = now - (now % DIA);
  if (now - hoy < 4 * 60 * 60_000) return false;
  const ya = await db
    .prepare("SELECT 1 FROM cron_runs WHERE started_at >= ?1 AND json_extract(stats, '$.purged') = 1 LIMIT 1")
    .bind(hoy)
    .first();
  if (ya) return false;
  await db.batch([
    db.prepare("DELETE FROM cron_runs WHERE started_at < ?1").bind(now - 90 * DIA),
    db.prepare("DELETE FROM api_rate_limits WHERE bucket < ?1").bind(now - DIA),
  ]);
  return true;
}

/** GET /api/admin/estado (R-PL-12): la ruta ya comprobó ADMIN_EMAILS */
export async function adminStatus(env: Env) {
  const db = env.DB;
  const [outbox, size] = await db.batch([
    db.prepare(
      `SELECT sum(CASE WHEN sent_at IS NULL AND attempts < ?1 THEN 1 ELSE 0 END) AS pending,
              sum(CASE WHEN sent_at IS NULL AND attempts >= ?1 THEN 1 ELSE 0 END) AS failed
       FROM notification_outbox`,
    ).bind(MAX_INTENTOS),
    db.prepare("SELECT 1"),
  ]);
  const o = outbox?.results[0] as { pending: number | null; failed: number | null } | undefined;
  return { outbox: { pending: o?.pending ?? 0, failed: o?.failed ?? 0 }, dbBytes: size?.meta.size_after ?? null };
}
