import { QueryCache, QueryClient } from "@tanstack/react-query";
import type { MediaType } from "@shared/enums";
import { ApiError } from "./errors";

// Claves de TanStack Query (patrones §7.2). Todo lo del grupo cuelga de ["group", g] para invalidarlo junto (R-PL-20).
export const qk = {
  salud: ["salud"] as const,
  me: ["me"] as const,
  group: (g: string) => ["group", g] as const,
  groupDetail: (g: string) => ["group", g, "detail"] as const,
  invites: (g: string) => ["group", g, "invites"] as const,
  map: (g: string) => ["group", g, "map"] as const,
  /** Lista del grupo; sin tipo, todos (buscador de vínculos del recuerdo, C4) */
  catalog: (g: string, t?: MediaType) => ["group", g, "catalog", t ?? "all"] as const,
  /** Papelera; sin tipo, todo (F5) */
  trash: (g: string, t?: string) => ["group", g, "trash", t ?? "all"] as const,
  activity: (g: string) => ["group", g, "activity"] as const,
  /** Búsqueda en TMDB/IGDB (D3): no es del grupo, el Worker la guarda 24 h */
  search: (t: MediaType, q: string) => ["catalog-search", t, q] as const,
  /** Mi biblioteca privada (D5); sin tipo, todo */
  library: (t?: MediaType) => ["library", t ?? "all"] as const,
  /** Ficha de un item (D2) */
  item: (id: string) => ["item", id] as const,
};

// No reintentar errores que no van a cambiar (sin sesión, sin permiso, datos inválidos)
const NO_RETRY = new Set([400, 401, 403, 404, 429]);

/**
 * AC-CG-08: si cualquier consulta de un grupo responde not_member, se vuelven a pedir los datos del grupo;
 * el layout de /g/:groupId ve el 403 y saca a la persona a /inicio con el aviso.
 */
export function onGroupAccessLost(error: unknown, key: readonly unknown[]) {
  if (!(error instanceof ApiError) || error.code !== "not_member" || key[0] !== "group" || typeof key[1] !== "string") return;
  if (key[2] !== "detail") void queryClient.invalidateQueries({ queryKey: qk.groupDetail(key[1]) });
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error, query) => onGroupAccessLost(error, query.queryKey) }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => !(error instanceof ApiError && NO_RETRY.has(error.status)) && count < 2,
      // Cada request cuenta en el cupo diario del plan gratis: no recargar al cambiar de pestaña.
      // Al volver a primer plano se invalida a mano solo el grupo activo (R-PL-20, Fase 1).
      refetchOnWindowFocus: false,
    },
  },
});
