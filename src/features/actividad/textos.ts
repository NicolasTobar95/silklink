import type { ActivityResponse } from "@shared/api";
import { statusLabel } from "@/features/catalogo/estados";

// Textos de la actividad (pantallas.md F6): "**{Nombre}** {acción} **{objeto}**". Una acción que no está en la
// lista (por ejemplo group_item.deleted o member.removed) no se muestra.

export type Actividad = ActivityResponse["items"][number];
export type Texto = { what: string; target: string | null };

const SIMPLE: Record<string, string> = {
  "memory.created": "agregó el recuerdo",
  "memory.updated": "editó el recuerdo",
  "memory.deleted": "borró el recuerdo",
  "memory.restored": "restauró el recuerdo",
  "group_item.created": "agregó a la lista",
  "plan.created": "propuso el plan",
  "plan.converted": "convirtió en recuerdo el plan",
};

export function textoActividad(a: Actividad): Texto | null {
  const simple = SIMPLE[a.action];
  if (simple) return { what: simple, target: a.title };
  switch (a.action) {
    case "edge.created":
      return { what: "conectó", target: a.title && a.other ? `${a.title} con ${a.other}` : a.title };
    case "photo.created": {
      const n = a.count ?? 1;
      return { what: n === 1 ? "agregó 1 foto a" : `agregó ${n} fotos a`, target: a.title };
    }
    case "group_item.status":
      if (!a.status || !a.mediaType) return null;
      return { what: `marcó como ${statusLabel(a.status, a.mediaType).toLowerCase()}`, target: a.title };
    case "member.joined":
      return { what: "se unió al grupo", target: null };
    case "member.left":
      return { what: "salió del grupo", target: null };
    default:
      if (import.meta.env.DEV) console.warn(`Actividad sin texto: ${a.action}`);
      return null;
  }
}

/** A dónde lleva tocar la fila (solo si el elemento sigue activo) */
export function destino(a: Actividad, groupId: string): string | null {
  if (!a.linkable || !a.targetId) return null;
  const id = encodeURIComponent(a.targetId);
  if (a.entityType === "memory" || a.entityType === "edge") return `/g/${groupId}/mapa?r=${id}`;
  if (a.entityType === "group_item") return `/item/${id}`;
  if (a.entityType === "plan") return `/g/${groupId}/planes/${id}`;
  return null;
}
