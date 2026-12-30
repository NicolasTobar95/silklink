// Planes (spec 04, spec 00 §3.5). Todo con requireMember. Las escrituras van en un batch con su actividad,
// sus recordatorios (R-PN-08..10) y su outbox (R-PN-14). plan_reminders y notification_outbox nunca se devuelven
// a una ruta de usuario.
import type { PlanDto } from "@shared/api";
import type { MediaType, PlanStatus } from "@shared/enums";
import { localDate } from "@shared/fechas";
import type { ConvertPlanInput, CreatePlanInput, UpdatePlanInput } from "@shared/schemas/planes";
import { textoPlanNuevo, textoRecuerdoNuevo } from "@shared/textos-notificaciones";
import { AppError } from "../lib/errors";
import type { Actor } from "../types";
import { requireMember } from "./guards";
import { contextoNotificacion, insertOutbox } from "./notificaciones";

const ACTIVITY = "INSERT INTO activity_log (group_id, actor_id, action, entity_type, entity_id, summary, created_at)";

/** Las anticipaciones se guardan ordenadas de mayor a menor: así comparar el texto JSON detecta cambios reales */
const offsetsJson = (offsets: readonly number[]) => JSON.stringify([...offsets].sort((a, b) => b - a));

/**
 * Recordatorios de un plan (R-PN-08): integrantes activos × anticipaciones con hora futura. ?1 plan · ?2 ahora ·
 * ?3 cambió starts_at (0/1).
 *
 * La restricción única es (plan, integrante, anticipación). Si la fila ya existe:
 *   - no enviada (pendiente u omitida por un cambio anterior): se vuelve a programar con la hora nueva;
 *   - ya enviada: solo se vuelve a programar si cambió starts_at (es otro momento: merece otro aviso). Si no
 *     cambió, ese aviso ya llegó y no se repite.
 */
const REMINDERS_UPSERT = `
  INSERT INTO plan_reminders (id, plan_id, user_id, offset_minutes, remind_at)
  SELECT lower(hex(randomblob(16))), p.id, m.user_id, o.value, p.starts_at - o.value * 60000
  FROM plans p
  JOIN groups g ON g.id = p.group_id AND g.archived_at IS NULL
  JOIN group_members m ON m.group_id = p.group_id AND m.left_at IS NULL
  JOIN profiles pr ON pr.id = m.user_id AND pr.deactivated_at IS NULL,
  json_each(p.reminder_offsets) o
  WHERE p.id = ?1 AND p.status = 'scheduled' AND p.deleted_at IS NULL AND p.starts_at - o.value * 60000 > ?2
  ON CONFLICT (plan_id, user_id, offset_minutes) DO UPDATE SET
    remind_at = excluded.remind_at, claimed_at = NULL, sent_at = NULL, skipped_at = NULL
  WHERE plan_reminders.sent_at IS NULL OR ?3 = 1`;

/**
 * Recordatorios de los planes futuros del grupo para quien acaba de unirse (R-PN-11). `grupo`, `usuario` y `ahora`
 * son expresiones SQL (parámetros o subconsultas) del batch que lo usa. Si volvió después de salir, sus filas
 * omitidas se reprograman; las ya enviadas no.
 */
export const newMemberReminders = (grupo: string, usuario: string, ahora: string) => `
  INSERT INTO plan_reminders (id, plan_id, user_id, offset_minutes, remind_at)
  SELECT lower(hex(randomblob(16))), p.id, ${usuario}, o.value, p.starts_at - o.value * 60000
  FROM plans p, json_each(p.reminder_offsets) o
  WHERE p.group_id = (${grupo}) AND p.status = 'scheduled' AND p.deleted_at IS NULL AND p.starts_at - o.value * 60000 > ${ahora}
  ON CONFLICT (plan_id, user_id, offset_minutes) DO UPDATE SET
    remind_at = excluded.remind_at, claimed_at = NULL, skipped_at = NULL
  WHERE plan_reminders.sent_at IS NULL`;

type PlanRow = {
  id: string;
  title: string;
  starts_at: number;
  group_item_id: string | null;
  item_title: string | null;
  item_media_type: MediaType | null;
  item_image_url: string | null;
  item_removed: number | null;
  notes: string | null;
  reminder_offsets: string;
  status: PlanStatus;
  memory_id: string | null;
  memory_active: number;
  created_by: string | null;
  creator_tz: string | null;
  created_at: number;
  updated_at: number;
};

const SELECT_PLANS = `
  SELECT p.id, p.title, p.starts_at, p.group_item_id, ci.title AS item_title, ci.media_type AS item_media_type,
         COALESCE(gi.custom_image_url, ci.image_url) AS item_image_url, (gi.deleted_at IS NOT NULL) AS item_removed,
         p.notes, p.reminder_offsets, p.status, p.memory_id,
         (mem.id IS NOT NULL AND mem.deleted_at IS NULL) AS memory_active,
         p.created_by, cr.timezone AS creator_tz, p.created_at, p.updated_at
  FROM plans p
  LEFT JOIN profiles cr ON cr.id = p.created_by
  LEFT JOIN group_items gi ON gi.id = p.group_item_id
  LEFT JOIN catalog_items ci ON ci.id = gi.catalog_item_id
  LEFT JOIN memories mem ON mem.id = p.memory_id`;

function toDto(r: PlanRow): PlanDto {
  return {
    id: r.id,
    title: r.title,
    startsAt: r.starts_at,
    groupItemId: r.group_item_id,
    item: r.group_item_id && r.item_title && r.item_media_type
      ? { title: r.item_title, mediaType: r.item_media_type, imageUrl: r.item_image_url, removed: r.item_removed === 1 }
      : null,
    notes: r.notes,
    reminderOffsets: JSON.parse(r.reminder_offsets) as number[],
    status: r.status,
    memoryId: r.memory_id,
    memoryActive: r.memory_active === 1,
    createdBy: r.created_by,
    creatorTimezone: r.creator_tz,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** GET /api/g/:groupId/planes: los activos del grupo, por fecha (máx. 500) */
export async function listPlans(env: Env, actor: Actor, groupId: string): Promise<PlanDto[]> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const { results } = await db
    .prepare(`${SELECT_PLANS} WHERE p.group_id = ?1 AND p.deleted_at IS NULL ORDER BY p.starts_at LIMIT 500`)
    .bind(groupId)
    .all<PlanRow>();
  return results.map(toDto);
}

/** GET /api/g/:groupId/planes/:planId */
export async function getPlan(env: Env, actor: Actor, groupId: string, planId: string): Promise<PlanDto> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const row = await db.prepare(`${SELECT_PLANS} WHERE p.id = ?1 AND p.group_id = ?2 AND p.deleted_at IS NULL`).bind(planId, groupId).first<PlanRow>();
  if (!row) throw new AppError("not_found");
  return toDto(row);
}

/** savePlan, alta (R-PN-01..03, R-PN-08, R-PN-14): plan + actividad + recordatorios + outbox "nuevo plan" */
export async function createPlan(env: Env, actor: Actor, groupId: string, input: CreatePlanInput, now = Date.now()): Promise<string> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const id = crypto.randomUUID();
  const ctx = await contextoNotificacion(db, groupId, actor.userId, "plan_created");
  const outbox = ctx.destinatarios.map((d) =>
    insertOutbox(db, d.userId, "plan_created", textoPlanNuevo({ groupId, groupName: ctx.groupName, planId: id, title: input.title, startsAt: input.startsAt, autor: ctx.autor }, now, d.tz), now),
  );
  await db.batch([
    db
      .prepare(
        `INSERT INTO plans (id, group_id, title, starts_at, group_item_id, notes, reminder_offsets, created_by, updated_by, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?9, ?9)`,
      )
      .bind(id, groupId, input.title, input.startsAt, input.groupItemId ?? null, input.notes || null, offsetsJson(input.reminderOffsets), actor.userId, now),
    db.prepare(`${ACTIVITY} VALUES (?1, ?2, 'plan.created', 'plan', ?3, json_object('title', ?4), ?5)`).bind(groupId, actor.userId, id, input.title, now),
    db.prepare(REMINDERS_UPSERT).bind(id, now, 0),
    ...outbox,
  ]);
  return id;
}

/** Qué avisar al GroupRoom (null = no cambió nada) */
export type PlanChange = { id: string; op: "update" | "delete" } | null;

/**
 * savePlan, edición (R-PN-04, R-PN-09, R-PN-10): campos, estado, borrar o restaurar. Antes de guardar se omiten
 * los recordatorios no enviados si cambia algo que los afecta; después se generan los que correspondan.
 */
export async function updatePlan(env: Env, actor: Actor, groupId: string, planId: string, input: UpdatePlanInput, now = Date.now()): Promise<PlanChange> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const del = input.deleted === undefined ? null : input.deleted ? 1 : 0;
  // Solo para decidir si se repiten avisos ya enviados (REMINDERS_UPSERT); el resto se decide en SQL
  const actual = await db
    .prepare("SELECT starts_at FROM plans WHERE id = ?1 AND group_id = ?2 AND (deleted_at IS NULL OR ?3 IS NOT NULL)")
    .bind(planId, groupId, del)
    .first<{ starts_at: number }>();
  if (!actual) throw new AppError("not_found");
  const startsChanged = input.startsAt !== undefined && input.startsAt !== actual.starts_at ? 1 : 0;

  // ?1 grupo · ?2 plan · ?3 actor · ?4 ahora · ?5 título · ?6 inicio · ?7 cambia item · ?8 item · ?9 cambia notas ·
  // ?10 notas · ?11 anticipaciones · ?12 estado · ?13 borrar/restaurar
  const params = [
    groupId,
    planId,
    actor.userId,
    now,
    input.title ?? null,
    input.startsAt ?? null,
    input.groupItemId === undefined ? 0 : 1,
    input.groupItemId ?? null,
    input.notes === undefined ? 0 : 1,
    input.notes || null,
    input.reminderOffsets ? offsetsJson(input.reminderOffsets) : null,
    input.status ?? null,
    del,
  ];
  const row = "id = ?2 AND group_id = ?1 AND (deleted_at IS NULL OR ?13 IS NOT NULL)";
  const afectaRecordatorios = `(?6 IS NOT NULL AND starts_at IS NOT ?6) OR (?11 IS NOT NULL AND reminder_offsets IS NOT ?11)
    OR (?12 IS NOT NULL AND status IS NOT ?12) OR (?13 = 1 AND deleted_at IS NULL) OR (?13 = 0 AND deleted_at IS NOT NULL)`;
  const log = (action: string, when: string) =>
    db.prepare(`${ACTIVITY} SELECT ?1, ?3, '${action}', 'plan', id, json_object('title', title), ?4 FROM plans WHERE ${row} AND ${when}`).bind(...params);

  const results = await db.batch([
    log("plan.deleted", "?13 = 1 AND deleted_at IS NULL"),
    log("plan.restored", "?13 = 0 AND deleted_at IS NOT NULL"),
    db
      .prepare(
        `UPDATE plan_reminders SET skipped_at = ?4
         WHERE plan_id = ?2 AND sent_at IS NULL AND skipped_at IS NULL
           AND EXISTS (SELECT 1 FROM plans WHERE ${row} AND (${afectaRecordatorios}))`,
      )
      .bind(...params),
    db
      .prepare(
        `UPDATE plans SET
           title = COALESCE(?5, title), starts_at = COALESCE(?6, starts_at),
           group_item_id = CASE WHEN ?7 = 1 THEN ?8 ELSE group_item_id END,
           notes = CASE WHEN ?9 = 1 THEN ?10 ELSE notes END,
           reminder_offsets = COALESCE(?11, reminder_offsets), status = COALESCE(?12, status),
           deleted_by = CASE WHEN ?13 = 1 AND deleted_at IS NULL THEN ?3 WHEN ?13 = 0 THEN NULL ELSE deleted_by END,
           deleted_at = CASE WHEN ?13 = 1 THEN COALESCE(deleted_at, ?4) WHEN ?13 = 0 THEN NULL ELSE deleted_at END,
           updated_at = ?4, updated_by = ?3
         WHERE ${row}`,
      )
      .bind(...params),
    db.prepare(REMINDERS_UPSERT).bind(planId, now, startsChanged),
  ]);
  if ((results[3]?.meta.changes ?? 0) === 0) throw new AppError("not_found");
  return { id: planId, op: del === 1 ? "delete" : "update" };
}

/**
 * convertPlanToMemory (R-PN-06, spec 04 "Contratos"). Marca de operación = el id del recuerdo nuevo: si ese
 * recuerdo no quedó creado, el plan ya estaba convertido (o no existe). happened_on = fecha local del plan en la
 * zona de quien convierte. Dos conversiones en paralelo: D1 ejecuta un batch a la vez y la segunda ya ve memory_id.
 */
export async function convertPlanToMemory(
  env: Env,
  actor: Actor,
  groupId: string,
  planId: string,
  pos: ConvertPlanInput,
  now = Date.now(),
): Promise<string> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const [planR, perfilR] = await db.batch([
    db.prepare("SELECT title, starts_at, memory_id FROM plans WHERE id = ?1 AND group_id = ?2 AND deleted_at IS NULL").bind(planId, groupId),
    db.prepare("SELECT timezone FROM profiles WHERE id = ?1").bind(actor.userId),
  ]);
  const plan = planR?.results[0] as { title: string; starts_at: number; memory_id: string | null } | undefined;
  if (!plan) throw new AppError("not_found");
  if (plan.memory_id) throw new AppError("already_converted");
  const tz = (perfilR?.results[0] as { timezone: string } | undefined)?.timezone ?? "UTC";

  const mid = crypto.randomUUID();
  const creado = "EXISTS (SELECT 1 FROM memories WHERE id = ?9)";
  const ctx = await contextoNotificacion(db, groupId, actor.userId, "memory_activity");
  const outbox = ctx.destinatarios.map((d) =>
    insertOutbox(db, d.userId, "memory_activity", textoRecuerdoNuevo({ groupId, groupName: ctx.groupName, memoryId: mid, title: plan.title, autor: ctx.autor }), now, {
      sql: creado,
      params: [mid],
    }),
  );
  const results = await db.batch([
    db
      .prepare(
        `INSERT INTO memories (id, group_id, title, body, happened_on, happened_precision, pos_x, pos_y, created_by, updated_by, created_at, updated_at)
         SELECT ?1, group_id, title, COALESCE(notes, ''), ?2, 'day', ?3, ?4, ?5, ?5, ?6, ?6
         FROM plans WHERE id = ?7 AND group_id = ?8 AND memory_id IS NULL AND deleted_at IS NULL`,
      )
      .bind(mid, localDate(plan.starts_at, tz), pos.posX, pos.posY, actor.userId, now, planId, groupId),
    db
      .prepare(
        `INSERT INTO memory_links (id, group_id, memory_id, group_item_id, created_by, created_at)
         SELECT ?1, group_id, ?2, group_item_id, ?3, ?4 FROM plans
         WHERE id = ?5 AND group_item_id IS NOT NULL AND EXISTS (SELECT 1 FROM memories WHERE id = ?2)`,
      )
      .bind(crypto.randomUUID(), mid, actor.userId, now, planId),
    db
      .prepare(
        `UPDATE plans SET status = 'done', memory_id = ?1, updated_at = ?2, updated_by = ?3
         WHERE id = ?4 AND group_id = ?5 AND memory_id IS NULL AND EXISTS (SELECT 1 FROM memories WHERE id = ?1)`,
      )
      .bind(mid, now, actor.userId, planId, groupId),
    db
      .prepare(
        `UPDATE plan_reminders SET skipped_at = ?1
         WHERE plan_id = ?2 AND sent_at IS NULL AND skipped_at IS NULL AND EXISTS (SELECT 1 FROM memories WHERE id = ?3)`,
      )
      .bind(now, planId, mid),
    db
      .prepare(`${ACTIVITY} SELECT ?1, ?2, 'plan.converted', 'plan', ?3, json_object('title', title), ?4 FROM memories WHERE id = ?5`)
      .bind(groupId, actor.userId, planId, now, mid),
    ...outbox,
    db.prepare("SELECT 1 AS ok FROM memories WHERE id = ?1").bind(mid),
  ]);
  if ((results[results.length - 1]?.results.length ?? 0) === 0) throw new AppError("already_converted");
  return mid;
}
