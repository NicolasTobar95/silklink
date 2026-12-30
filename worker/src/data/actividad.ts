// Actividad del grupo (spec 05 R-PL-22, pantallas.md F6). activity_log no tiene borrado: se lee entera, del grupo,
// paginada por cursor (`id < ?`, índice activity_by_group; nunca OFFSET, que en D1 cuenta filas leídas).
// El destino de cada fila sale en la misma consulta con subconsultas por clave primaria, siempre con group_id y
// deleted_at IS NULL: si el elemento ya no está activo, la fila se muestra sin enlace.
import type { ActivityResponse } from "@shared/api";
import type { ItemStatus, MediaType } from "@shared/enums";
import { ACTIVITY_PAGE } from "@shared/schemas/actividad";
import type { Actor } from "../types";
import { requireMember } from "./guards";

type Row = {
  id: number;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  entity_type: string;
  summary: string;
  created_at: number;
  target_id: string | null;
  media_type: MediaType | null;
};

const SQL = `
SELECT a.id, a.actor_id, p.display_name AS actor_name, a.action, a.entity_type, a.summary, a.created_at,
  CASE a.entity_type
    WHEN 'memory' THEN (SELECT m.id FROM memories m WHERE m.id = a.entity_id AND m.group_id = ?1 AND m.deleted_at IS NULL)
    WHEN 'edge' THEN (SELECT e.memory_a FROM memory_edges e
                        JOIN memories ma ON ma.id = e.memory_a AND ma.group_id = ?1 AND ma.deleted_at IS NULL
                        JOIN memories mb ON mb.id = e.memory_b AND mb.group_id = ?1 AND mb.deleted_at IS NULL
                       WHERE e.id = a.entity_id AND e.group_id = ?1 AND e.deleted_at IS NULL)
    WHEN 'group_item' THEN (SELECT gi.catalog_item_id FROM group_items gi WHERE gi.id = a.entity_id AND gi.group_id = ?1 AND gi.deleted_at IS NULL)
    WHEN 'plan' THEN (SELECT pl.id FROM plans pl WHERE pl.id = a.entity_id AND pl.group_id = ?1 AND pl.deleted_at IS NULL)
  END AS target_id,
  CASE WHEN a.entity_type = 'group_item' THEN
    (SELECT ci.media_type FROM group_items gi JOIN catalog_items ci ON ci.id = gi.catalog_item_id WHERE gi.id = a.entity_id AND gi.group_id = ?1)
  END AS media_type
FROM activity_log a
LEFT JOIN profiles p ON p.id = a.actor_id
WHERE a.group_id = ?1 AND (?2 IS NULL OR a.id < ?2)
ORDER BY a.id DESC
LIMIT ?3`;

const texto = (v: unknown) => (typeof v === "string" ? v : null);

export async function getActivity(
  env: Env,
  actor: Actor,
  groupId: string,
  { antes, limite = ACTIVITY_PAGE }: { antes?: number; limite?: number } = {},
): Promise<ActivityResponse> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  // Una fila de más para saber si hay otra página
  const { results } = await db.prepare(SQL).bind(groupId, antes ?? null, limite + 1).all<Row>();
  const page = results.slice(0, limite);
  return {
    items: page.map((r) => {
      let s: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(r.summary);
        if (parsed && typeof parsed === "object") s = parsed as Record<string, unknown>;
      } catch {
        // summary siempre es JSON válido (CHECK json_valid); si no, la fila sale sin objeto
      }
      // Hilos: {a, b}; el resto: {title}. Fotos: {n}. Estado del catálogo: {status}.
      const title = texto(s.title) ?? texto(s.a) ?? texto(s.name);
      return {
        id: r.id,
        action: r.action,
        entityType: r.entity_type,
        actor: r.actor_id && r.actor_name ? { userId: r.actor_id, displayName: r.actor_name } : null,
        title,
        other: texto(s.b),
        count: typeof s.n === "number" ? s.n : null,
        status: (texto(s.status) as ItemStatus | null) ?? null,
        mediaType: r.media_type,
        createdAt: r.created_at,
        linkable: r.target_id !== null,
        targetId: r.target_id,
      };
    }),
    next: results.length > limite ? (page[page.length - 1]?.id ?? null) : null,
  };
}
