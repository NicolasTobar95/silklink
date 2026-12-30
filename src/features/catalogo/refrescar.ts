import type { QueryClient } from "@tanstack/react-query";
import type { GroupItemsResponse } from "@shared/api";
import { api } from "@/lib/api";

// T-100: cada lectura de la lista entera cuesta miles de filas del cupo diario de D1 (plan gratis). Cuando cambia
// un item (lo cambié yo o avisa el socket) se pide solo ese item y se reemplaza en las listas ya cargadas del
// grupo. Si algo falla, se vuelve a lo de antes: pedir la lista entera.
//
// Mientras hay cambios míos en curso en un grupo (optimistas), lo que llega del servidor puede ser más viejo que
// lo que ya se ve: esos refrescos esperan en una cola y se hacen cuando terminan todos (como antes hacía
// cancelQueries con la lista entera).

const catalogKey = (g: string) => ["group", g, "catalog"] as const;
type Item = GroupItemsResponse["items"][number];

type Estado = { enCurso: number; version: number; cola: Set<string> };
const estados = new Map<string, Estado>();
function estado(groupId: string): Estado {
  let e = estados.get(groupId);
  if (!e) {
    e = { enCurso: 0, version: 0, cola: new Set() };
    estados.set(groupId, e);
  }
  return e;
}

/** Lo llama una mutación optimista del grupo antes de tocar la caché */
export function empezarCambio(groupId: string): void {
  const e = estado(groupId);
  e.enCurso++;
  e.version++;
}

/** Lo llama al terminar (bien o mal); si ya no queda ninguno, hace los refrescos que esperaban */
export function terminarCambio(qc: QueryClient, groupId: string): void {
  const e = estado(groupId);
  e.enCurso = Math.max(0, e.enCurso - 1);
  if (e.enCurso > 0) return;
  const ids = [...e.cola];
  e.cola.clear();
  for (const id of ids) void refrescarItem(qc, groupId, id);
}

/** Pone (o quita, si `nuevo` es null) el item en una lista ordenada por actualización, la más reciente primero */
function reemplazar(items: Item[], id: string, nuevo: Item | null): Item[] {
  const resto = items.filter((i) => i.id !== id);
  if (!nuevo) return resto;
  const at = resto.findIndex((i) => i.updatedAt < nuevo.updatedAt);
  return at === -1 ? [...resto, nuevo] : [...resto.slice(0, at), nuevo, ...resto.slice(at)];
}

/** Vuelve a pedir un item de la lista del grupo y lo pone en cada lista cargada (la de su tipo y "todos") */
export async function refrescarItem(qc: QueryClient, groupId: string, groupItemId: string): Promise<void> {
  const listas = qc.getQueriesData<GroupItemsResponse>({ queryKey: catalogKey(groupId) });
  // Sin listas cargadas no hay nada que poner al día: la próxima vez que se abra se pide entera
  if (!listas.some(([, data]) => data)) return;
  const e = estado(groupId);
  if (e.enCurso > 0) {
    e.cola.add(groupItemId);
    return;
  }
  const version = e.version;
  let nuevo: Item | null;
  try {
    const { items } = await api<GroupItemsResponse>(`/api/g/${encodeURIComponent(groupId)}/catalogo?groupItemId=${encodeURIComponent(groupItemId)}`);
    nuevo = items[0] ?? null;
  } catch {
    void qc.invalidateQueries({ queryKey: catalogKey(groupId) });
    return;
  }
  // Hubo un cambio mío mientras tanto: esta respuesta puede ser vieja; se vuelve a pedir cuando corresponda
  if (e.enCurso > 0) {
    e.cola.add(groupItemId);
    return;
  }
  if (e.version !== version) {
    void refrescarItem(qc, groupId, groupItemId);
    return;
  }
  for (const [key, data] of qc.getQueriesData<GroupItemsResponse>({ queryKey: catalogKey(groupId) })) {
    if (!data) continue;
    // La clave es ["group", g, "catalog", tipo | "all"]
    const tipo = key[3];
    const entra = nuevo && (tipo === "all" || tipo === nuevo.item.mediaType) ? nuevo : null;
    qc.setQueryData<GroupItemsResponse>(key, { items: reemplazar(data.items, groupItemId, entra) });
  }
}

/**
 * Cambió algo del item del catálogo (una nota): se refrescan sus filas en las listas cargadas, de un grupo o de
 * todos (mi nota se ve en todos mis grupos).
 */
export function refrescarPorCatalogo(qc: QueryClient, catalogItemId: string, groupId?: string): void {
  const filas = new Map<string, Set<string>>();
  for (const [key, data] of qc.getQueriesData<GroupItemsResponse>({ predicate: (q) => q.queryKey[0] === "group" && q.queryKey[2] === "catalog" })) {
    const g = key[1];
    if (typeof g !== "string" || (groupId && g !== groupId)) continue;
    for (const i of data?.items ?? []) {
      if (i.item.id !== catalogItemId) continue;
      const ids = filas.get(g) ?? new Set<string>();
      ids.add(i.id);
      filas.set(g, ids);
    }
  }
  for (const [g, ids] of filas) for (const id of ids) void refrescarItem(qc, g, id);
}

/** El item de una etiqueta, buscándolo en las listas cargadas del grupo */
export function itemDeEtiqueta(qc: QueryClient, groupId: string, tagId: string): string | null {
  for (const [, data] of qc.getQueriesData<GroupItemsResponse>({ queryKey: catalogKey(groupId) }))
    for (const i of data?.items ?? []) if (i.tags.some((t) => t.id === tagId)) return i.id;
  return null;
}
