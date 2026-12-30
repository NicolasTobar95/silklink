// Papelera del grupo (spec 02 R-MR-26, spec 00 §5): la única lectura que pide explícitamente lo borrado.
// Siempre requireMember y group_id en cada rama. Restaurar usa los PATCH {deleted: false} de cada tabla.
import type { TrashResponse } from "@shared/api";
import type { MediaType } from "@shared/enums";
import type { TrashTipo } from "@shared/schemas/mapa";
import { PHOTO_TTL_S, catalogImageUrl, signGet } from "../lib/r2";
import type { Actor } from "../types";
import { requireMember } from "./guards";

export const TRASH_LIMIT = 200;

type Row = {
  type: TrashResponse["items"][number]["type"];
  id: string;
  title: string;
  other: string | null;
  media_type: MediaType | null;
  image: string | null;
  deleted_at: number;
  deleted_by: string | null;
  deleted_by_name: string | null;
  blocked: number;
};

export async function getTrash(env: Env, actor: Actor, groupId: string, tipo: TrashTipo | null = null, now = Date.now()): Promise<TrashResponse> {
  const db = env.DB;
  await requireMember(db, actor, groupId);
  const { results } = await db
    .prepare(
      `SELECT t.*, p.display_name AS deleted_by_name FROM (
         SELECT 'memory' AS type, m.id, m.title, NULL AS other, NULL AS media_type, NULL AS image,
                m.deleted_at, m.deleted_by, 0 AS blocked
           FROM memories m WHERE m.group_id = ?1 AND m.deleted_at IS NOT NULL AND (?2 IS NULL OR ?2 = 'recuerdos')
         UNION ALL
         SELECT 'photo', ph.id, m.title, NULL, NULL, ph.r2_thumb_key,
                ph.deleted_at, ph.deleted_by, m.deleted_at IS NOT NULL
           FROM memory_photos ph JOIN memories m ON m.id = ph.memory_id AND m.group_id = ?1
          WHERE ph.group_id = ?1 AND ph.deleted_at IS NOT NULL AND (?2 IS NULL OR ?2 = 'fotos')
         UNION ALL
         SELECT 'edge', e.id, ma.title, mb.title, NULL, NULL,
                e.deleted_at, e.deleted_by, (ma.deleted_at IS NOT NULL OR mb.deleted_at IS NOT NULL)
           FROM memory_edges e
           JOIN memories ma ON ma.id = e.memory_a AND ma.group_id = ?1
           JOIN memories mb ON mb.id = e.memory_b AND mb.group_id = ?1
          WHERE e.group_id = ?1 AND e.deleted_at IS NOT NULL AND (?2 IS NULL OR ?2 = 'hilos')
         UNION ALL
         SELECT 'item', gi.id, ci.title, NULL, ci.media_type, COALESCE(gi.custom_image_url, ci.image_url),
                gi.deleted_at, gi.deleted_by, 0
           FROM group_items gi JOIN catalog_items ci ON ci.id = gi.catalog_item_id
          WHERE gi.group_id = ?1 AND gi.deleted_at IS NOT NULL AND (?2 IS NULL OR ?2 = 'catalogo')
         UNION ALL
         SELECT 'plan', pl.id, pl.title, NULL, NULL, NULL, pl.deleted_at, pl.deleted_by, 0
           FROM plans pl WHERE pl.group_id = ?1 AND pl.deleted_at IS NOT NULL AND (?2 IS NULL OR ?2 = 'planes')
       ) t
       LEFT JOIN profiles p ON p.id = t.deleted_by
       ORDER BY t.deleted_at DESC, t.id
       LIMIT ${TRASH_LIMIT}`,
    )
    .bind(groupId, tipo)
    .all<Row>();

  const items = await Promise.all(
    results.map(async (r) => ({
      type: r.type,
      id: r.id,
      title: r.title,
      other: r.other,
      mediaType: r.media_type,
      thumbUrl: r.type === "photo" && r.image ? await signGet(env, r.image, PHOTO_TTL_S, now) : await catalogImageUrl(env, r.type === "item" ? r.image : null, now),
      deletedAt: r.deleted_at,
      deletedBy: r.deleted_by && r.deleted_by_name ? { userId: r.deleted_by, displayName: r.deleted_by_name } : null,
      blocked: r.blocked === 1,
    })),
  );
  return { items };
}
