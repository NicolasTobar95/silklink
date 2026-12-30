import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { GroupItemsResponse, ImportResponse, ItemDetailResponse } from "@shared/api";
import type { ItemStatus, MediaType } from "@shared/enums";
import { customToRating, isValidRating } from "@shared/notas";
import type { CoverUploadInput, CoverUploadResponse, ImportInput, RateInput } from "@shared/schemas/catalogo";
import { toast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { avisarError } from "@/lib/avisos";
import { toUserMessage } from "@/lib/errors";
import { qk } from "@/lib/query";
import { empezarCambio, itemDeEtiqueta, refrescarItem, refrescarPorCatalogo, terminarCambio } from "./refrescar";

// Escrituras de la lista del grupo (spec 03 "Rutas HTTP"). Optimistas sobre la caché del tipo abierto y se
// revierten si fallan (R-PL-24); después se vuelve a pedir solo el item que cambió (T-100: la lista entera cuesta
// miles de filas del cupo diario de D1).

const base = (g: string) => `/api/g/${encodeURIComponent(g)}/catalogo` as const;
const allCatalog = (g: string) => ["group", g, "catalog"] as const;

type Snapshot = { previous: GroupItemsResponse | undefined };

/** Antes de un cambio optimista: guarda la lista y avisa que hay un cambio en curso (T-100) */
async function snapshot(qc: QueryClient, groupId: string, tipo: MediaType): Promise<Snapshot> {
  empezarCambio(groupId);
  await qc.cancelQueries({ queryKey: qk.catalog(groupId, tipo) });
  return { previous: qc.getQueryData<GroupItemsResponse>(qk.catalog(groupId, tipo)) };
}

function edit(qc: QueryClient, groupId: string, tipo: MediaType, fn: (items: GroupItemsResponse["items"]) => GroupItemsResponse["items"]) {
  qc.setQueryData<GroupItemsResponse>(qk.catalog(groupId, tipo), (data) => (data ? { items: fn(data.items) } : data));
}

/** Cambiar el estado en el grupo (R-CA-15, R-CA-16): sube al principio de su sección (orden por actualización) */
export function useSetItemStatus(groupId: string, tipo: MediaType) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ItemStatus }) => api(`${base(groupId)}/${id}`, { method: "PATCH", body: { status } }),
    onMutate: async ({ id, status }) => {
      const ctx = await snapshot(qc, groupId, tipo);
      const now = Date.now();
      edit(qc, groupId, tipo, (items) => {
        const item = items.find((i) => i.id === id);
        // T-97: al terminar se guarda la fecha; al salir de terminado se borra
        const doneAt = status !== "done" ? null : item?.status === "done" ? item.doneAt : now;
        return item ? [{ ...item, status, doneAt, updatedAt: now }, ...items.filter((i) => i.id !== id)] : items;
      });
      return ctx;
    },
    onError: (error, vars, ctx) => {
      if (ctx) qc.setQueryData(qk.catalog(groupId, tipo), ctx.previous);
      avisarError(error, () => m.mutate(vars));
    },
    onSettled: (_d, _e, { id }) => {
      terminarCambio(qc, groupId);
      void refrescarItem(qc, groupId, id);
    },
  });
  return m;
}

/** Quitar de la lista = borrado suave (R-CA-15): va a la papelera y se puede deshacer desde el toast */
export function useRemoveGroupItem(groupId: string, tipo: MediaType) {
  const qc = useQueryClient();
  const restore = useMutation({
    mutationFn: (id: string) => api(`${base(groupId)}/${id}`, { method: "PATCH", body: { deleted: false } }),
    onError: (error) => toast(toUserMessage(error)),
    onSettled: (_d, _e, id) => refrescarItem(qc, groupId, id),
  });
  const m = useMutation({
    mutationFn: (id: string) => api(`${base(groupId)}/${id}`, { method: "PATCH", body: { deleted: true } }),
    onMutate: async (id) => {
      const ctx = await snapshot(qc, groupId, tipo);
      edit(qc, groupId, tipo, (items) => items.filter((i) => i.id !== id));
      return ctx;
    },
    onSuccess: (_data, id) => toast("Quitado de la lista", { action: { label: "Deshacer", onClick: () => restore.mutate(id) } }),
    onError: (error, vars, ctx) => {
      if (ctx) qc.setQueryData(qk.catalog(groupId, tipo), ctx.previous);
      avisarError(error, () => m.mutate(vars));
    },
    onSettled: (_d, _e, id) => {
      terminarCambio(qc, groupId);
      void refrescarItem(qc, groupId, id);
    },
  });
  return m;
}

/**
 * Etiquetas del grupo (R-CA-31..33). Optimistas sobre todas las listas del grupo abiertas (la etiqueta nueva lleva
 * un id provisorio hasta que vuelve la lista); si fallan se revierte y se avisa.
 */
export function useAddTag(groupId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: ({ groupItemId, label }: { groupItemId: string; label: string }) =>
      api(`${base(groupId)}/${encodeURIComponent(groupItemId)}/etiquetas`, { method: "POST", body: { label } }),
    onMutate: async ({ groupItemId, label }) => {
      empezarCambio(groupId);
      await qc.cancelQueries({ queryKey: allCatalog(groupId) });
      const previous = qc.getQueriesData<GroupItemsResponse>({ queryKey: allCatalog(groupId) });
      qc.setQueriesData<GroupItemsResponse>({ queryKey: allCatalog(groupId) }, (data) =>
        data
          ? {
              items: data.items.map((i) =>
                i.id !== groupItemId || i.tags.some((t) => t.label.toLowerCase() === label.toLowerCase())
                  ? i
                  : { ...i, tags: [...i.tags, { id: `nueva-${label}`, label }] },
              ),
            }
          : data,
      );
      return { previous };
    },
    onError: (error, vars, ctx) => {
      for (const [key, data] of ctx?.previous ?? []) qc.setQueryData(key, data);
      avisarError(error, () => m.mutate(vars));
    },
    onSettled: (_d, _e, { groupItemId }) => {
      terminarCambio(qc, groupId);
      void refrescarItem(qc, groupId, groupItemId);
    },
  });
  return m;
}

export function useRemoveTag(groupId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (tagId: string) => api(`/api/g/${encodeURIComponent(groupId)}/etiquetas/${encodeURIComponent(tagId)}`, { method: "PATCH", body: { deleted: true } }),
    onMutate: async (tagId) => {
      empezarCambio(groupId);
      await qc.cancelQueries({ queryKey: allCatalog(groupId) });
      const previous = qc.getQueriesData<GroupItemsResponse>({ queryKey: allCatalog(groupId) });
      // Se busca antes de quitarla: después hay que volver a pedir ese item
      const groupItemId = itemDeEtiqueta(qc, groupId, tagId);
      qc.setQueriesData<GroupItemsResponse>({ queryKey: allCatalog(groupId) }, (data) =>
        data ? { items: data.items.map((i) => ({ ...i, tags: i.tags.filter((t) => t.id !== tagId) })) } : data,
      );
      return { previous, groupItemId };
    },
    onError: (error, vars, ctx) => {
      for (const [key, data] of ctx?.previous ?? []) qc.setQueryData(key, data);
      avisarError(error, () => m.mutate(vars));
    },
    onSettled: (_d, _e, _v, ctx) => {
      terminarCambio(qc, groupId);
      void (ctx?.groupItemId ? refrescarItem(qc, groupId, ctx.groupItemId) : qc.invalidateQueries({ queryKey: allCatalog(groupId) }));
    },
  });
  return m;
}

/** Promedio de las notas (las de la caché ya son solo de integrantes activos), con un decimal como el Worker */
export function promedio(ratings: { rating: number }[]): number | null {
  if (!ratings.length) return null;
  return Math.round((ratings.reduce((a, r) => a + r.rating, 0) / ratings.length) * 10) / 10;
}

/**
 * Evaluar desde la tarjeta (R-CA-19..22): mi nota es una sola y se ve en todos mis grupos. Optimista sobre la
 * lista abierta (mi chip y "Juntos"); al terminar se vuelven a pedir ese item, la biblioteca y la ficha.
 * `rating: null` = quitar la nota.
 */
export function useRateItem(groupId: string, tipo: MediaType, userId: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: ({ catalogItemId, rating }: { catalogItemId: string; rating: number | null }) =>
      rating === null
        ? api(`/api/notas/${encodeURIComponent(catalogItemId)}`, { method: "DELETE" })
        : api(`/api/notas/${encodeURIComponent(catalogItemId)}`, { method: "PUT", body: { rating } }),
    onMutate: async ({ catalogItemId, rating }) => {
      const ctx = await snapshot(qc, groupId, tipo);
      edit(qc, groupId, tipo, (items) =>
        items.map((i) => {
          if (i.item.id !== catalogItemId) return i;
          const ratings = [...i.ratings.filter((r) => r.userId !== userId), ...(rating === null ? [] : [{ userId, rating, custom: null }])];
          // Guardarla (aunque sea igual) la muestra en el grupo (R-CA-26)
          return { ...i, ratings, groupAvg: promedio(ratings), myRating: rating, myCustom: null };
        }),
      );
      return ctx;
    },
    onError: (error, vars, ctx) => {
      if (ctx) qc.setQueryData(qk.catalog(groupId, tipo), ctx.previous);
      avisarError(error, () => m.mutate(vars));
    },
    onSettled: (_d, _e, { catalogItemId }) => {
      // Mi nota se ve en todos mis grupos: se refresca ese item en cada lista cargada
      terminarCambio(qc, groupId);
      refrescarPorCatalogo(qc, catalogItemId);
      void qc.invalidateQueries({ queryKey: ["library"] });
      void qc.invalidateQueries({ queryKey: qk.item(catalogItemId) });
    },
  });
  return m;
}

/** Dónde se agrega un item (R-CA-07): la lista de un grupo o mi biblioteca privada */
export type Destino = { kind: "group"; groupId: string } | { kind: "library" };

/** Valor del select "Agregar a": "g:{id}" o "biblioteca" */
export const destinoValue = (d: Destino) => (d.kind === "group" ? `g:${d.groupId}` : "biblioteca");
/** Opciones de "Agregar a": las listas de mis grupos y mi biblioteca */
export const destinoOptions = (groups: { id: string; name: string }[]) => [
  ...groups.map((g) => ({ value: `g:${g.id}`, label: `Lista de ${g.name}` })),
  { value: "biblioteca", label: "Mi biblioteca (privada)" },
];
export const destinoFrom = (v: string): Destino => (v.startsWith("g:") ? { kind: "group", groupId: v.slice(2) } : { kind: "library" });

/** Portada propia (R-CA-06, R-CA-08): se sube directo a R2 y se guarda su clave covers/… */
async function subirPortada(cover: Blob): Promise<string> {
  const contentType: CoverUploadInput["contentType"] = cover.type === "image/webp" ? "image/webp" : "image/jpeg";
  const { uploadUrl, key } = await api<CoverUploadResponse>("/api/subidas/portada", { method: "POST", body: { contentType, bytes: cover.size } });
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: cover });
  if (!put.ok) throw new Error("subida");
  return key;
}

/**
 * Agrega al destino (R-CA-07, R-CA-09). En un grupo, entra pendiente (o se restaura). En la biblioteca, entra
 * pendiente solo si no estaba: si ya está, no se le pisa el estado y solo cambia la imagen elegida.
 */
/** Lo que queda agregado: en un grupo, su fila de la lista (para vincularla a un recuerdo, tarea 3.8) */
export type Agregado = { groupItemId: string | null; title: string };

async function agregarA(destino: Destino, catalogItemId: string, customImageUrl: string | null, yaEnBiblioteca: boolean): Promise<string | null> {
  if (destino.kind === "group") {
    const body = { catalogItemId, ...(customImageUrl ? { customImageUrl } : {}) };
    const { groupItemId } = await api<{ groupItemId: string }>(base(destino.groupId), { method: "POST", body });
    return groupItemId;
  }
  const body = { ...(yaEnBiblioteca ? {} : { status: "pending" }), ...(customImageUrl ? { customImageUrl } : {}) };
  await api(`/api/biblioteca/${encodeURIComponent(catalogItemId)}`, { method: "PUT", body });
  return null;
}

function invalidarDestino(qc: QueryClient, destino: Destino, groupItemId: string | null | undefined, catalogItemId?: string) {
  if (destino.kind === "library") void qc.invalidateQueries({ queryKey: ["library"] });
  else if (groupItemId) void refrescarItem(qc, destino.groupId, groupItemId);
  else void qc.invalidateQueries({ queryKey: allCatalog(destino.groupId) });
  if (catalogItemId) void qc.invalidateQueries({ queryKey: qk.item(catalogItemId) });
}

/** Paso 1 de D3: importa el resultado elegido (R-CA-04) y trae sus opciones de imagen */
export function useImportItem() {
  return useMutation({
    mutationFn: (input: ImportInput) => api<ImportResponse>("/api/catalogo/importar", { method: "POST", body: input }),
  });
}

export type AddDraft = {
  destino: Destino;
  catalogItemId: string;
  /** null = la imagen por defecto del catálogo */
  imageUrl: string | null;
  cover: Blob | null;
  yaEnBiblioteca: boolean;
};

/** Paso final de D3: sube la portada propia si hay y agrega al destino. No es optimista: el diálogo espera. */
export function useAddToDestino() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ destino, catalogItemId, imageUrl, cover, yaEnBiblioteca }: AddDraft) => {
      const custom = cover ? await subirPortada(cover) : imageUrl;
      return agregarA(destino, catalogItemId, custom, yaEnBiblioteca);
    },
    onSettled: (groupItemId, _e, { destino, catalogItemId }) => invalidarDestino(qc, destino, groupItemId, catalogItemId),
  });
}

export type ManualDraft = { mediaType: MediaType; title: string; year: number | null; cover: Blob | null; destino: Destino };

/**
 * D4 · Agregar a mano (R-CA-08, R-CA-09): sube la portada (si hay) directo a R2, crea el item manual y lo
 * agrega al destino. No es optimista: el formulario espera y muestra el error si algo falla.
 */
export function useAddManualItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ mediaType, title, year, cover, destino }: ManualDraft) => {
      const imageUrl = cover ? await subirPortada(cover) : null;
      const { catalogItemId } = await api<{ catalogItemId: string }>("/api/catalogo/manual", {
        method: "POST",
        body: { mediaType, title, year, imageUrl },
      });
      return agregarA(destino, catalogItemId, null, false);
    },
    onSettled: (groupItemId, _e, { destino }) => invalidarDestino(qc, destino, groupItemId),
  });
}

// --- Ficha del item (D2): todo lo mío, optimista sobre ["item", id] ---

type Detail = ItemDetailResponse;

/** Lo que cambia en una lista de grupo o en la biblioteca cuando cambio algo mío del item */
function invalidarTodoDelItem(qc: QueryClient, catalogItemId: string) {
  void qc.invalidateQueries({ queryKey: qk.item(catalogItemId) });
  void qc.invalidateQueries({ queryKey: ["library"] });
  refrescarPorCatalogo(qc, catalogItemId);
}

function useFichaMutation<V>(catalogItemId: string, run: (v: V) => Promise<unknown>, patch: (d: Detail, v: V) => Detail, ok?: string) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: run,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: qk.item(catalogItemId) });
      const previous = qc.getQueryData<Detail>(qk.item(catalogItemId));
      if (previous) qc.setQueryData(qk.item(catalogItemId), patch(previous, v));
      return { previous };
    },
    onSuccess: () => {
      if (ok) toast(ok);
    },
    onError: (error, v, ctx) => {
      if (ctx?.previous) qc.setQueryData(qk.item(catalogItemId), ctx.previous);
      avisarError(error, () => m.mutate(v));
    },
    onSettled: () => invalidarTodoDelItem(qc, catalogItemId),
  });
  return m;
}

const notaUrl = (id: string) => `/api/notas/${encodeURIComponent(id)}` as const;
const bibliotecaUrl = (id: string) => `/api/biblioteca/${encodeURIComponent(id)}` as const;

/** Tu nota (R-CA-20..22): estrellas o fuera de escala (R-CA-27); `null` = quitar (también las temporadas) */
export const useRateFromFicha = (id: string) =>
  useFichaMutation<RateInput | null>(
    id,
    (v) => (v === null ? api(notaUrl(id), { method: "DELETE" }) : api(notaUrl(id), { method: "PUT", body: v })),
    (d, v) => {
      if (v === null) return { ...d, mine: { ...d.mine, rating: null, ratingCustom: null, seasons: [] } };
      const custom = "custom" in v && !isValidRating(v.custom) ? v.custom : null;
      const rating = "rating" in v ? v.rating : customToRating(v.custom);
      return { ...d, mine: { ...d.mine, rating, ratingCustom: custom, inLibrary: true } };
    },
  );

/** Mis notas por temporada (R-CA-28..30): `rating: null` = quitar la temporada. La nota del item la recalcula el Worker. */
export const useRateSeason = (id: string) =>
  useFichaMutation<{ season: number; rating: number | null }>(
    id,
    ({ season, rating }) => api(`${notaUrl(id)}/temporadas/${season}`, rating === null ? { method: "DELETE" } : { method: "PUT", body: { rating } }),
    (d, { season, rating }) => {
      const seasons = [...d.mine.seasons.filter((s) => s.season !== season), ...(rating === null ? [] : [{ season, rating }])].sort((a, b) => a.season - b.season);
      const avg = seasons.length ? Math.round((seasons.reduce((a, s) => a + s.rating, 0) / seasons.length) * 2) / 2 : d.mine.rating;
      return { ...d, mine: { ...d.mine, seasons, rating: avg, ratingCustom: seasons.length ? null : d.mine.ratingCustom, inLibrary: true } };
    },
  );

/** Estado en mi biblioteca (D2): tocar el activo lo desmarca (`null` = sin estado) */
export const useLibraryStatus = (id: string) =>
  useFichaMutation<ItemStatus | null>(
    id,
    (status) => api(bibliotecaUrl(id), { method: "PUT", body: { status } }),
    (d, status) => ({ ...d, mine: { ...d.mine, status, inLibrary: true } }),
  );

/** Notas privadas (D2): se guardan al salir del campo, con el toast "Guardado" */
export const useLibraryNotes = (id: string) =>
  useFichaMutation<string>(
    id,
    (notes) => api(bibliotecaUrl(id), { method: "PUT", body: { notes } }),
    (d, notes) => ({ ...d, mine: { ...d.mine, notes: notes.trim() ? notes : null, inLibrary: true } }),
    "Guardado",
  );

/** Quitar de mi biblioteca (R-CA-13): borrado suave; la nota se mantiene */
export const useRemoveFromLibrary = (id: string) =>
  useFichaMutation<undefined>(
    id,
    () => api(bibliotecaUrl(id), { method: "PATCH", body: { deleted: true } }),
    (d) => ({ ...d, mine: { ...d.mine, inLibrary: false, status: null, notes: null } }),
    "Quitado de tu biblioteca",
  );

/** Cambiar a mano la fecha de terminado de un item del grupo (T-97), desde la ficha */
export function useSetDoneAt(catalogItemId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, groupItemId, doneAt }: { groupId: string; groupItemId: string; doneAt: number }) =>
      api(`${base(groupId)}/${groupItemId}`, { method: "PATCH", body: { doneAt } }),
    onSuccess: () => toast("Fecha guardada"),
    onError: (error) => toast(toUserMessage(error)),
    onSettled: (_d, _e, { groupId, groupItemId }) => {
      void qc.invalidateQueries({ queryKey: qk.item(catalogItemId) });
      void refrescarItem(qc, groupId, groupItemId);
    },
  });
}

/** "Llevar a otro grupo" (R-CA-14): entra pendiente en la lista elegida */
export function useTakeToGroup(catalogItemId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (groupId: string) => api<{ groupItemId: string }>(base(groupId), { method: "POST", body: { catalogItemId } }),
    onSuccess: () => toast("Agregado a la lista"),
    onError: (error) => toast(toUserMessage(error)),
    onSettled: (data, _e, groupId) => {
      void qc.invalidateQueries({ queryKey: qk.item(catalogItemId) });
      void (data ? refrescarItem(qc, groupId, data.groupItemId) : qc.invalidateQueries({ queryKey: allCatalog(groupId) }));
    },
  });
}
