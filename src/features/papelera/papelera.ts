import { useMutation, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import type { TrashResponse } from "@shared/api";
import type { MediaType } from "@shared/enums";
import type { TrashTipo } from "@shared/schemas/mapa";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { toUserMessage } from "@/lib/errors";
import { formatInstant } from "@/lib/fechas";
import { qk } from "@/lib/query";

// Papelera del grupo (F5, R-MR-26): lectura, textos de cada fila y restaurar (PATCH {deleted: false} de cada tabla).

export type TrashItem = TrashResponse["items"][number];

export const FILTROS: { value: TrashTipo | null; label: string }[] = [
  { value: null, label: "Todo" },
  { value: "recuerdos", label: "Recuerdos" },
  { value: "fotos", label: "Fotos" },
  { value: "hilos", label: "Hilos" },
  { value: "catalogo", label: "Catálogo" },
  { value: "planes", label: "Planes" },
];

export const isTrashTipo = (v: string | null): v is TrashTipo => FILTROS.some((f) => f.value !== null && f.value === v);

export const trashQuery = (groupId: string, tipo: TrashTipo | null) => ({
  queryKey: qk.trash(groupId, tipo ?? undefined),
  queryFn: () => api<TrashResponse>(`/api/g/${encodeURIComponent(groupId)}/papelera${tipo ? `?tipo=${tipo}` : ""}`),
  // Lo que uno mismo borra en otra pantalla no siempre llega por el socket: al abrirla se vuelve a pedir
  staleTime: 0,
});

const TIPO_ITEM: Record<MediaType, { label: string; fem: boolean }> = {
  movie: { label: "Peli", fem: true },
  series: { label: "Serie", fem: true },
  anime: { label: "Anime", fem: false },
  game: { label: "Juego", fem: false },
};

/** "Recuerdo · Asado", "Foto de Pucón", "Hilo: Asado ↔ Playa", "Peli · Oppenheimer" (mockup PapeleraMovilB) */
export function trashTitle(t: TrashItem): string {
  if (t.type === "memory") return `Recuerdo · ${t.title}`;
  if (t.type === "photo") return `Foto de ${t.title}`;
  if (t.type === "edge") return `Hilo: ${t.title} ↔ ${t.other ?? ""}`;
  if (t.type === "plan") return `Plan · ${t.title}`;
  return `${t.mediaType ? TIPO_ITEM[t.mediaType].label : "Item"} · ${t.title}`;
}

/** Nombre del toast "{Título} volvió a su lugar." */
export function restoredName(t: TrashItem): string {
  if (t.type === "photo") return "La foto";
  if (t.type === "edge") return "El hilo";
  return t.title;
}

const SEMANA = 7 * 24 * 60 * 60 * 1000;

/** "Lo borró Ana · hace 2 días" / "La quitó Beto · 12 sep". El género sigue al tipo (foto, peli, serie: "La"). */
export function trashMeta(t: TrashItem, tz: string, now = Date.now()): string {
  const fem = t.type === "photo" || (t.type === "item" && t.mediaType !== null && TIPO_ITEM[t.mediaType].fem);
  const verbo = `${fem ? "La" : "Lo"} ${t.type === "item" ? "quitó" : "borró"}`;
  const cuando = now - t.deletedAt < SEMANA ? formatDistanceToNow(t.deletedAt, { addSuffix: true, locale: es }) : formatInstant(t.deletedAt, tz, "d MMM").replace(".", "");
  return t.deletedBy ? `${verbo} ${t.deletedBy.displayName} · ${cuando}` : `Se ${t.type === "item" ? "quitó" : "borró"} · ${cuando}`;
}

const PATH: Record<TrashItem["type"], string> = { memory: "recuerdos", photo: "fotos", edge: "conexiones", item: "catalogo", plan: "planes" };

export function useRestore(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (t: TrashItem) => api(`/api/g/${encodeURIComponent(groupId)}/${PATH[t.type]}/${t.id}`, { method: "PATCH", body: { deleted: false } }),
    onSuccess: (_data, t) => toast(`${restoredName(t)} volvió a su lugar.`),
    onError: (error) => toast(toUserMessage(error)),
    // Vuelve al mapa o a la lista: se pide de nuevo todo el grupo (papelera incluida)
    onSettled: () => qc.invalidateQueries({ queryKey: qk.group(groupId) }),
  });
}
