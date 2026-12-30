// Destinatarios y outbox de notificaciones (R-PN-14..16). Los textos se arman en JS en la zona de cada
// destinatario (shared/textos-notificaciones.ts) y se insertan en el mismo batch que la escritura que los causa.
import type { NotificationKind } from "@shared/enums";
import type { TextoNotificacion } from "@shared/textos-notificaciones";

export type Destinatario = { userId: string; tz: string };
export type Contexto = { groupName: string; autor: string; destinatarios: Destinatario[] };

const PREF = { plan_created: "notify_plan_created", memory_activity: "notify_memory_activity" } as const;

/**
 * Los demás integrantes activos del grupo con la preferencia encendida (nunca quien hizo la acción ni cuentas
 * desactivadas, R-PN-16), el nombre del grupo y el de quien hizo la acción. Lo llaman funciones de data/ que ya
 * pasaron su guarda.
 */
export async function contextoNotificacion(db: D1Database, groupId: string, actorId: string, kind: keyof typeof PREF): Promise<Contexto> {
  const [grupo, dest] = await db.batch([
    db.prepare("SELECT g.name AS groupName, (SELECT display_name FROM profiles WHERE id = ?2) AS autor FROM groups g WHERE g.id = ?1").bind(groupId, actorId),
    db
      .prepare(
        `SELECT m.user_id AS userId, p.timezone AS tz FROM group_members m
         JOIN profiles p ON p.id = m.user_id AND p.deactivated_at IS NULL
         WHERE m.group_id = ?1 AND m.left_at IS NULL AND m.user_id <> ?2 AND p.${PREF[kind]} = 1`,
      )
      .bind(groupId, actorId),
  ]);
  const g = grupo?.results[0] as { groupName: string; autor: string | null } | undefined;
  return { groupName: g?.groupName ?? "", autor: g?.autor ?? "Alguien", destinatarios: (dest?.results ?? []) as Destinatario[] };
}

/**
 * INSERT de una notificación en el outbox. `cuando`: condición SQL extra (con sus parámetros desde ?9) para que
 * la notificación solo exista si la escritura principal del batch ocurrió.
 */
export function insertOutbox(
  db: D1Database,
  userId: string,
  kind: NotificationKind,
  t: TextoNotificacion,
  now: number,
  cuando?: { sql: string; params: unknown[] },
  id: string = crypto.randomUUID(),
): D1PreparedStatement {
  const base = [id, userId, kind, t.title, t.body, t.url, t.tag, now];
  if (!cuando) {
    return db
      .prepare("INSERT INTO notification_outbox (id, user_id, kind, title, body, url, tag, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)")
      .bind(...base);
  }
  return db
    .prepare(`INSERT INTO notification_outbox (id, user_id, kind, title, body, url, tag, created_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE ${cuando.sql}`)
    .bind(...base, ...cuando.params);
}
