import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { MapResponse } from "@shared/api";
import type { DatePrecision, MediaType } from "@shared/enums";
import { normalizarFecha } from "@shared/schemas/mapa";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { avisarError } from "@/lib/avisos";
import { toUserMessage } from "@/lib/errors";
import { qk } from "@/lib/query";
import { withKnownThumbs } from "./fotos";

// Escrituras del mapa (spec 02 "Rutas HTTP"). Optimistas sobre la caché de qk.map y se revierten si fallan
// (R-PL-24). Después de guardar se vuelve a pedir el mapa: la base es la verdad (ids, vínculos, updated_at).

/** Vínculo en el formulario: existente (con id) o nuevo */
export type DraftLink =
  | { id?: string; kind: "item"; groupItemId: string; title: string; mediaType: MediaType; removed?: boolean }
  | { id?: string; kind: "place"; text: string };

export type MemoryDraft = {
  title: string;
  body: string;
  happenedOn: string;
  happenedPrecision: DatePrecision;
  links: DraftLink[];
};

const base = (g: string) => `/api/g/${encodeURIComponent(g)}` as const;

type Snapshot = { previous: MapResponse | undefined };

async function snapshot(qc: QueryClient, groupId: string): Promise<Snapshot> {
  await qc.cancelQueries({ queryKey: qk.map(groupId) });
  return { previous: qc.getQueryData<MapResponse>(qk.map(groupId)) };
}

function edit(qc: QueryClient, groupId: string, fn: (map: MapResponse) => MapResponse) {
  qc.setQueryData<MapResponse>(qk.map(groupId), (map) => (map ? fn(map) : map));
}

function rollback(qc: QueryClient, groupId: string, error: unknown, ctx: Snapshot | undefined, notify = true, reintentar?: () => void) {
  if (ctx) qc.setQueryData(qk.map(groupId), ctx.previous);
  if (notify) avisarError(error, reintentar);
}

const sameLink = (a: DraftLink, b: DraftLink) =>
  a.kind === "item" ? b.kind === "item" && a.groupItemId === b.groupItemId : b.kind === "place" && a.text.trim() === b.text.trim();

/** Crea los vínculos nuevos y quita (borrado suave) los que ya no están. Uno por request: son pocos. */
async function syncLinks(groupId: string, memoryId: string, before: DraftLink[], after: DraftLink[]) {
  for (const link of before) {
    if (link.id && !after.some((l) => sameLink(l, link))) {
      await api(`${base(groupId)}/vinculos/${link.id}`, { method: "PATCH", body: { deleted: true } });
    }
  }
  for (const link of after) {
    if (before.some((l) => sameLink(l, link))) continue;
    const body = link.kind === "item" ? { groupItemId: link.groupItemId } : { placeText: link.text.trim() };
    await api(`${base(groupId)}/recuerdos/${memoryId}/vinculos`, { method: "POST", body });
  }
}

const fields = (d: MemoryDraft) => ({
  title: d.title.trim(),
  body: d.body,
  happenedOn: normalizarFecha(d.happenedOn, d.happenedPrecision),
  happenedPrecision: d.happenedPrecision,
});

/** Nuevo recuerdo en (x, y) con sus vínculos. Devuelve el id real. */
export function useCreateMemory(groupId: string, userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ draft, x, y }: { draft: MemoryDraft; x: number; y: number; tempId: string }) => {
      const { id } = await api<{ id: string }>(`${base(groupId)}/recuerdos`, { method: "POST", body: { ...fields(draft), posX: x, posY: y } });
      // Si un vínculo falla, el recuerdo ya existe: se avisa y el mapa se recarga igual
      await syncLinks(groupId, id, [], draft.links).catch((error: unknown) => toast(toUserMessage(error)));
      return id;
    },
    onMutate: async ({ draft, x, y, tempId }) => {
      const ctx = await snapshot(qc, groupId);
      const now = Date.now();
      edit(qc, groupId, (map) => ({
        ...map,
        memories: [...map.memories, { id: tempId, ...fields(draft), posX: x, posY: y, createdBy: userId, updatedBy: userId, createdAt: now, updatedAt: now }],
      }));
      return ctx;
    },
    onError: (error, _vars, ctx) => rollback(qc, groupId, error, ctx),
    onSuccess: (id, { tempId }) => edit(qc, groupId, (map) => ({ ...map, memories: map.memories.map((m) => (m.id === tempId ? { ...m, id } : m)) })),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.map(groupId) }),
  });
}

/** Editar campos y vínculos. Solo manda los campos que cambiaron. */
export function useUpdateMemory(groupId: string, userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, draft, before }: { id: string; draft: MemoryDraft; before: MemoryDraft }) => {
      const now = fields(draft);
      const old = fields(before);
      const body: Record<string, string> = {};
      if (now.title !== old.title) body.title = now.title;
      if (now.body !== old.body) body.body = now.body;
      if (now.happenedOn !== old.happenedOn || now.happenedPrecision !== old.happenedPrecision) {
        body.happenedOn = now.happenedOn;
        body.happenedPrecision = now.happenedPrecision;
      }
      if (Object.keys(body).length > 0) await api(`${base(groupId)}/recuerdos/${id}`, { method: "PATCH", body });
      await syncLinks(groupId, id, before.links, draft.links);
    },
    onMutate: async ({ id, draft }) => {
      const ctx = await snapshot(qc, groupId);
      edit(qc, groupId, (map) => ({
        ...map,
        memories: map.memories.map((m) => (m.id === id ? { ...m, ...fields(draft), updatedBy: userId, updatedAt: Date.now() } : m)),
      }));
      return ctx;
    },
    onError: (error, _vars, ctx) => rollback(qc, groupId, error, ctx),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.map(groupId) }),
  });
}

/** R-MR-11: una sola escritura al soltar el nodo */
export function useMoveMemory(groupId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: ({ id, x, y }: { id: string; x: number; y: number }) =>
      api(`${base(groupId)}/recuerdos/${id}`, { method: "PATCH", body: { posX: x, posY: y } }),
    onMutate: async ({ id, x, y }) => {
      const ctx = await snapshot(qc, groupId);
      edit(qc, groupId, (map) => ({ ...map, memories: map.memories.map((m) => (m.id === id ? { ...m, posX: x, posY: y } : m)) }));
      return ctx;
    },
    onError: (error, vars, ctx) => rollback(qc, groupId, error, ctx, true, () => m.mutate(vars)),
  });
  return m;
}

/**
 * R-MR-05: enviar a la papelera. Conexiones, fotos y vínculos no se tocan en la base; dejan de verse porque
 * el recuerdo no está (la lectura del mapa los filtra).
 */
export function useDeleteMemory(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`${base(groupId)}/recuerdos/${id}`, { method: "PATCH", body: { deleted: true } }),
    onMutate: async (id) => {
      const ctx = await snapshot(qc, groupId);
      edit(qc, groupId, (map) => ({ ...map, memories: map.memories.filter((m) => m.id !== id) }));
      return ctx;
    },
    // El diálogo de confirmación muestra el error: sin toast
    onError: (error, _id, ctx) => rollback(qc, groupId, error, ctx, false),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.map(groupId) }),
  });
}

/** Restaurar un recuerdo que otra persona envió a la papelera mientras estaba abierto (C3) */
export function useRestoreMemory(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`${base(groupId)}/recuerdos/${id}`, { method: "PATCH", body: { deleted: false } }),
    onError: (error) => toast(toUserMessage(error)),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.map(groupId) }),
  });
}

/**
 * Conectar dos recuerdos (R-MR-06, R-MR-07). El servicio normaliza el par y restaura un hilo cortado; si ya
 * estaban conectados devuelve el mismo id y no cambia nada visible (AC-MR-03).
 */
export function useConnect(groupId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: ({ a, b, label }: { a: string; b: string; label?: string }) =>
      api<{ id: string }>(`${base(groupId)}/conexiones`, { method: "POST", body: label ? { a, b, label } : { a, b } }),
    onMutate: async ({ a, b, label }) => {
      const ctx = await snapshot(qc, groupId);
      const [memoryA, memoryB] = a < b ? [a, b] : [b, a];
      edit(qc, groupId, (map) =>
        map.edges.some((e) => e.memoryA === memoryA && e.memoryB === memoryB)
          ? map
          : { ...map, edges: [...map.edges, { id: `tmp-${crypto.randomUUID()}`, memoryA, memoryB, label: label ?? null }] },
      );
      return ctx;
    },
    onError: (error, vars, ctx) => rollback(qc, groupId, error, ctx, true, () => m.mutate(vars)),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.map(groupId) }),
  });
  return m;
}

/** Etiqueta (null la quita, R-MR-08) o cortar el hilo (borrado suave, R-MR-09) */
export function useUpdateEdge(groupId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: ({ id, ...body }: { id: string; label?: string | null; deleted?: true }) =>
      api(`${base(groupId)}/conexiones/${id}`, { method: "PATCH", body }),
    onMutate: async ({ id, label, deleted }) => {
      const ctx = await snapshot(qc, groupId);
      edit(qc, groupId, (map) => ({
        ...map,
        edges: deleted ? map.edges.filter((e) => e.id !== id) : map.edges.map((e) => (e.id === id && label !== undefined ? { ...e, label } : e)),
      }));
      return ctx;
    },
    onError: (error, vars, ctx) => rollback(qc, groupId, error, ctx, true, () => m.mutate(vars)),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.map(groupId) }),
  });
  return m;
}

/** Mover una foto (0 = portada, R-MR-16). Optimista: reordena las del recuerdo como lo hará el Worker. */
export function useMovePhoto(groupId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: ({ id, position }: { id: string; position: number }) => api(`${base(groupId)}/fotos/${id}`, { method: "PATCH", body: { position } }),
    onMutate: async ({ id, position }) => {
      const ctx = await snapshot(qc, groupId);
      edit(qc, groupId, (map) => {
        const moved = map.photos.find((p) => p.id === id);
        if (!moved) return map;
        const siblings = map.photos.filter((p) => p.memoryId === moved.memoryId && p.id !== id).sort((a, b) => a.position - b.position);
        siblings.splice(Math.min(position, siblings.length), 0, moved);
        const order = new Map(siblings.map((p, i) => [p.id, i]));
        const photos = map.photos.map((p) => (order.has(p.id) ? { ...p, position: order.get(p.id) ?? p.position } : p));
        return { ...map, photos: withKnownThumbs(qc, groupId, photos.sort((a, b) => (a.memoryId === b.memoryId ? a.position - b.position : 0))) };
      });
      return ctx;
    },
    onError: (error, vars, ctx) => rollback(qc, groupId, error, ctx, true, () => m.mutate(vars)),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.map(groupId) }),
  });
  return m;
}

/** R-MR-18: enviar una foto a la papelera (borrado suave; el objeto en R2 no se toca) */
export function useDeletePhoto(groupId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (id: string) => api(`${base(groupId)}/fotos/${id}`, { method: "PATCH", body: { deleted: true } }),
    onMutate: async (id) => {
      const ctx = await snapshot(qc, groupId);
      edit(qc, groupId, (map) => ({ ...map, photos: withKnownThumbs(qc, groupId, map.photos.filter((p) => p.id !== id)) }));
      return ctx;
    },
    onError: (error, id, ctx) => rollback(qc, groupId, error, ctx, true, () => m.mutate(id)),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.map(groupId) }),
  });
  return m;
}
