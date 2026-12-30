import type { Viewport } from "@xyflow/react";
import { formatMemoryDate } from "@/lib/fechas";
import type { Memory } from "./queries";

// Funciones puras del mapa (patrones §12). Nada de Math.random: rotación y color salen del id y del orden.

export function hash(str: string) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** −4..4 grados, siempre el mismo para un recuerdo (sistema-visual §7.13) */
export const nodeRotation = (id: string) => (hash(id) % 9) - 4;

/** index = orden por joined_at (0 = creador) */
export const memberColor = (index: number) => `var(--color-member-${(index % 8) + 1})`;

/** Con 3 o más hilos el recuerdo lleva el sticker de sol (solo decoración) */
export const STICKER_MIN_EDGES = 3;

/** Lista C2: por año descendente y, dentro del año, del más nuevo al más viejo */
export function groupByYear(memories: Memory[]): { year: string; memories: Memory[] }[] {
  const sorted = [...memories].sort((a, b) => b.happenedOn.localeCompare(a.happenedOn) || b.updatedAt - a.updatedAt);
  const years: { year: string; memories: Memory[] }[] = [];
  for (const m of sorted) {
    const year = m.happenedOn.slice(0, 4);
    const last = years[years.length - 1];
    if (last?.year === year) last.memories.push(m);
    else years.push({ year, memories: [m] });
  }
  return years;
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Buscador local de la lista: título y texto, sin distinguir mayúsculas ni tildes */
export function searchMemories(memories: Memory[], query: string): Memory[] {
  const q = plain(query.trim());
  if (!q) return memories;
  return memories.filter((m) => plain(m.title).includes(q) || plain(m.body).includes(q));
}

export const shortDate = (m: Pick<Memory, "happenedOn" | "happenedPrecision">) => formatMemoryDate(m.happenedOn, m.happenedPrecision, "short");

export const threadsLabel = (n: number) => (n === 1 ? "1 hilo" : `${n} hilos`);

// --- Ubicar un recuerdo nuevo (R-MR-10, patrones §12.2). Corre en el navegador: no gasta CPU del Worker. ---

const NODE = 156;
/** Distancia mínima entre centros: 1,5 veces el diámetro del nodo */
export const GAP = NODE * 1.5;

type Placed = { id: string; x: number; y: number; date: string };

const dayMs = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** El recuerdo activo con la fecha más cercana (el "ancla" del pie de C4). null si no hay recuerdos. */
export function nearestByDate<T extends { date: string }>(date: string, nodes: T[]): T | null {
  const target = dayMs(date);
  let best: T | null = null;
  for (const n of nodes) {
    if (!best || Math.abs(dayMs(n.date) - target) < Math.abs(dayMs(best.date) - target)) best = n;
  }
  return best;
}

/** Primera posición libre de una espiral alrededor del ancla. El primer recuerdo va en (0, 0). */
export function placeNewNode(date: string, nodes: Placed[]): { x: number; y: number } {
  const anchor = nearestByDate(date, nodes);
  if (!anchor) return { x: 0, y: 0 };
  for (let i = 0; i < 400; i++) {
    const angle = i * ((35 * Math.PI) / 180);
    const radius = GAP + Math.floor(i / 10) * 40;
    const p = { x: Math.round(anchor.x + radius * Math.cos(angle)), y: Math.round(anchor.y + radius * Math.sin(angle)) };
    if (nodes.every((n) => Math.hypot(n.x - p.x, n.y - p.y) >= GAP)) return p;
  }
  return { x: Math.round(anchor.x + GAP), y: Math.round(anchor.y + GAP) };
}

export const toPlaced = (memories: Memory[]): Placed[] => memories.map((m) => ({ id: m.id, x: m.posX, y: m.posY, date: m.happenedOn }));

/** "Viaje a *Pucón*": la última palabra destacada, solo en el detalle (sistema-visual §3) */
export function splitLastWord(title: string): [string, string] {
  const i = title.trimEnd().lastIndexOf(" ");
  return i < 0 ? ["", title] : [title.slice(0, i + 1), title.slice(i + 1)];
}

// --- Vista guardada por dispositivo (R-MR-12) ---

const viewportKey = (groupId: string) => `silklink:viewport:${groupId}`;

/** null si no hay nada guardado, está roto o localStorage no se puede usar: entonces se usa fitView */
export function loadViewport(groupId: string): Viewport | null {
  try {
    const raw = localStorage.getItem(viewportKey(groupId));
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object") return null;
    const { x, y, zoom } = v as Record<string, unknown>;
    if (typeof x !== "number" || typeof y !== "number" || typeof zoom !== "number") return null;
    if (![x, y, zoom].every(Number.isFinite) || zoom <= 0) return null;
    return { x, y, zoom };
  } catch {
    return null;
  }
}

export function saveViewport(groupId: string, { x, y, zoom }: Viewport) {
  try {
    localStorage.setItem(viewportKey(groupId), JSON.stringify({ x: Math.round(x), y: Math.round(y), zoom: Math.round(zoom * 1000) / 1000 }));
  } catch {
    // Modo privado o cuota llena: la próxima vez se usa fitView
  }
}
