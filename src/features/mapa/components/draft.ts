import type { DatePrecision } from "@shared/enums";
import type { DraftLink, MemoryDraft } from "../mutations";
import type { Link, Memory } from "../queries";

// Paso entre lo que trae el mapa y lo que edita el formulario C4

export function toDraftLink(l: Link): DraftLink {
  if (l.groupItemId && l.item) {
    return { id: l.id, kind: "item", groupItemId: l.groupItemId, title: l.item.title, mediaType: l.item.mediaType, removed: l.item.removed };
  }
  return { id: l.id, kind: "place", text: l.placeText ?? "" };
}

export const memoryToDraft = (m: Memory, links: Link[]): MemoryDraft => ({
  title: m.title,
  body: m.body,
  happenedOn: m.happenedOn,
  happenedPrecision: m.happenedPrecision,
  links: links.map(toDraftLink),
});

export const emptyDraft = (today: string, precision: DatePrecision = "day"): MemoryDraft => ({
  title: "",
  body: "",
  happenedOn: today,
  happenedPrecision: precision,
  links: [],
});
