import type { GroupItemsResponse, ItemDetailResponse, LibraryResponse, SearchResponse } from "@shared/api";
import type { MediaType } from "@shared/enums";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";

export type GroupItem = GroupItemsResponse["items"][number];

/** Lista activa del grupo filtrada por tipo (R-CA-17), la más reciente primero */
export const groupListQuery = (groupId: string, tipo: MediaType) => ({
  queryKey: qk.catalog(groupId, tipo),
  queryFn: () => api<GroupItemsResponse>(`/api/g/${encodeURIComponent(groupId)}/catalogo?tipo=${tipo}`),
});

/** Búsqueda en TMDB/IGDB (R-CA-01..03). El texto llega ya recortado y con 2 letras o más. */
export const searchQuery = (tipo: MediaType, q: string) => ({
  queryKey: qk.search(tipo, q),
  queryFn: () => api<SearchResponse>(`/api/catalogo/buscar?tipo=${tipo}&q=${encodeURIComponent(q)}`),
  // El Worker la guarda 24 h; aquí basta con no repetirla mientras el diálogo está abierto
  staleTime: 10 * 60_000,
});

/** Mi biblioteca privada de un tipo (R-CA-12) */
export const libraryQuery = (tipo: MediaType) => ({
  queryKey: qk.library(tipo),
  queryFn: () => api<LibraryResponse>(`/api/biblioteca?tipo=${tipo}`),
});

/** Ficha del item (D2): datos del catálogo, lo mío y mis grupos donde está */
export const itemDetailQuery = (catalogItemId: string) => ({
  queryKey: qk.item(catalogItemId),
  queryFn: () => api<ItemDetailResponse>(`/api/catalogo/${encodeURIComponent(catalogItemId)}`),
});
