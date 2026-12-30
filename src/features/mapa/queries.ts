import { useQuery } from "@tanstack/react-query";
import type { GroupItemsResponse, MapResponse } from "@shared/api";
import { groupDetailQuery } from "@/features/grupos/queries";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";

export type Memory = MapResponse["memories"][number];
export type Edge = MapResponse["edges"][number];
export type Photo = MapResponse["photos"][number];
export type Link = MapResponse["links"][number];

export type MapData = {
  memories: Memory[];
  edges: Edge[];
  /** Fotos de cada recuerdo por posición: la primera es la portada (R-MR-16) */
  photosByMemory: Map<string, Photo[]>;
  linksByMemory: Map<string, Link[]>;
  /** Hilos de cada recuerdo (sticker con 3 o más, "{n} hilos" en la lista) */
  edgeCount: Map<string, number>;
};

function groupBy<T>(list: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of list) {
    const k = key(item);
    const bucket = out.get(k);
    if (bucket) bucket.push(item);
    else out.set(k, [item]);
  }
  return out;
}

export function toMapData(res: MapResponse): MapData {
  // Tras un borrado optimista quedan hilos hacia un recuerdo que ya no está: no se dibujan
  const ids = new Set(res.memories.map((m) => m.id));
  const edges = res.edges.filter((e) => ids.has(e.memoryA) && ids.has(e.memoryB));
  const edgeCount = new Map<string, number>();
  for (const e of edges) {
    edgeCount.set(e.memoryA, (edgeCount.get(e.memoryA) ?? 0) + 1);
    edgeCount.set(e.memoryB, (edgeCount.get(e.memoryB) ?? 0) + 1);
  }
  return {
    memories: res.memories,
    edges,
    photosByMemory: groupBy(res.photos, (p) => p.memoryId),
    linksByMemory: groupBy(res.links, (l) => l.memoryId),
    edgeCount,
  };
}

/** GET /api/g/:groupId/mapa (spec 02). En caché queda la respuesta tal cual; los índices se arman en select. */
export const mapQuery = (groupId: string) => ({
  queryKey: qk.map(groupId),
  queryFn: () => api<MapResponse>(`/api/g/${encodeURIComponent(groupId)}/mapa`),
});

export const useMapData = (groupId: string) => useQuery({ ...mapQuery(groupId), select: toMapData });

/** Integrantes con su índice por joined_at, para memberColor (patrones §12.1). La API ya los ordena así. */
export const useMembers = (groupId: string) =>
  useQuery({
    ...groupDetailQuery(groupId),
    select: (d) => new Map(d.members.map((m, index) => [m.userId, { ...m, index }])),
  });

/** Items activos de la lista del grupo, para vincular (R-MR-19). Solo se pide al abrir el buscador. */
export const groupItemsQuery = (groupId: string) => ({
  queryKey: qk.catalog(groupId),
  queryFn: () => api<GroupItemsResponse>(`/api/g/${encodeURIComponent(groupId)}/catalogo`),
});
