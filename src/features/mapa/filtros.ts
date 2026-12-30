import type { Link, Memory } from "./queries";

// Filtros del mapa (C7, R-MR-25, AC-MR-07). Viven en la URL para compartirlos y que sobrevivan a recargar:
// ?quien=uuid,uuid&desde=2024-01&hasta=2024-12&item=uuid&q=texto

export type Filtros = {
  /** Autores (created_by) */
  quien: string[];
  /** Mes "YYYY-MM", inclusive */
  desde: string | null;
  hasta: string | null;
  /** group_item_id vinculado */
  item: string | null;
  /** Texto en título y cuerpo */
  q: string;
};

export const SIN_FILTROS: Filtros = { quien: [], desde: null, hasta: null, item: null, q: "" };

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const mes = (v: string | null) => (v && MES.test(v) ? v : null);

export function leerFiltros(p: URLSearchParams): Filtros {
  return {
    quien: (p.get("quien") ?? "").split(",").filter(Boolean),
    desde: mes(p.get("desde")),
    hasta: mes(p.get("hasta")),
    item: p.get("item") || null,
    q: p.get("q") ?? "",
  };
}

/** Escribe los filtros en los parámetros (los vacíos se quitan); no toca los demás (?r=, ?vista=…) */
export function escribirFiltros(p: URLSearchParams, f: Filtros): URLSearchParams {
  const set = (k: string, v: string | null) => (v ? p.set(k, v) : p.delete(k));
  set("quien", f.quien.join(","));
  set("desde", f.desde);
  set("hasta", f.hasta);
  set("item", f.item);
  set("q", f.q);
  return p;
}

/** Hay algún filtro aparte del texto (el texto tiene su propio buscador) */
export const hayFiltros = (f: Filtros) => f.quien.length > 0 || f.desde !== null || f.hasta !== null || f.item !== null;
export const hayAlgo = (f: Filtros) => hayFiltros(f) || f.q.trim() !== "";

const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Meses que cubre la fecha del recuerdo: un mes, o el año entero si la precisión es año */
function mesesDe(m: Pick<Memory, "happenedOn" | "happenedPrecision">): [string, string] {
  const y = m.happenedOn.slice(0, 4);
  return m.happenedPrecision === "year" ? [`${y}-01`, `${y}-12`] : [m.happenedOn.slice(0, 7), m.happenedOn.slice(0, 7)];
}

export function matchesFilters(memory: Memory, links: readonly Link[], f: Filtros): boolean {
  if (f.quien.length > 0 && (memory.createdBy === null || !f.quien.includes(memory.createdBy))) return false;
  if (f.desde || f.hasta) {
    const [ini, fin] = mesesDe(memory);
    // Se cruza con el rango (un recuerdo de "2024" entra en "marzo de 2024")
    if (f.desde && fin < f.desde) return false;
    if (f.hasta && ini > f.hasta) return false;
  }
  if (f.item && !links.some((l) => l.groupItemId === f.item)) return false;
  const q = plain(f.q.trim());
  if (q && !plain(memory.title).includes(q) && !plain(memory.body).includes(q)) return false;
  return true;
}

/** Ids de los recuerdos que cumplen; null si no hay filtros (todos cumplen) */
export function cumplen(memories: readonly Memory[], linksByMemory: ReadonlyMap<string, Link[]>, f: Filtros): Set<string> | null {
  if (!hayAlgo(f)) return null;
  return new Set(memories.filter((m) => matchesFilters(m, linksByMemory.get(m.id) ?? [], f)).map((m) => m.id));
}

/** Items del grupo vinculados a algún recuerdo, para el buscador "Peli o juego" */
export function itemsVinculados(linksByMemory: ReadonlyMap<string, Link[]>): { id: string; title: string }[] {
  const out = new Map<string, string>();
  for (const links of linksByMemory.values()) {
    for (const l of links) if (l.groupItemId && l.item && !l.item.removed) out.set(l.groupItemId, l.item.title);
  }
  return [...out].map(([id, title]) => ({ id, title })).sort((a, b) => a.title.localeCompare(b.title, "es"));
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
const mesCorto = (v: string) => `${MESES[Number(v.slice(5, 7)) - 1] ?? ""} ${v.slice(0, 4)}`;

/** Texto del chip "Cuándo": "desde mar 2024", "hasta dic 2024", "mar 2024 – dic 2024" */
export function cuandoTexto(f: Pick<Filtros, "desde" | "hasta">): string | null {
  if (f.desde && f.hasta) return f.desde === f.hasta ? mesCorto(f.desde) : `${mesCorto(f.desde)} – ${mesCorto(f.hasta)}`;
  if (f.desde) return `desde ${mesCorto(f.desde)}`;
  if (f.hasta) return `hasta ${mesCorto(f.hasta)}`;
  return null;
}
