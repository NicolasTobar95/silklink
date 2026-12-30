import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import type { ActivityResponse } from "@shared/api";
import { api } from "@/lib/api";
import { formatInstant, localDate, localTime } from "@/lib/fechas";
import { qk } from "@/lib/query";
import type { Actividad } from "./textos";

// Actividad del grupo (F6, R-PL-22): páginas de 100 con "Ver más" y agrupado por día en la zona del perfil.

const url = (groupId: string, q: string): `/api/${string}` => `/api/g/${encodeURIComponent(groupId)}/actividad${q}`;

export const activityQuery = (groupId: string) =>
  infiniteQueryOptions({
    queryKey: qk.activity(groupId),
    queryFn: ({ pageParam }) => api<ActivityResponse>(url(groupId, pageParam ? `?antes=${pageParam}` : "")),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.next,
  });

/** La columna de la papelera de escritorio: solo las últimas 20 */
export const recentActivityQuery = (groupId: string) =>
  queryOptions({ queryKey: [...qk.activity(groupId), "recientes"] as const, queryFn: () => api<ActivityResponse>(url(groupId, "?limite=20")) });

const DIA = 24 * 60 * 60 * 1000;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Hoy", "Ayer" o "Lunes 3 de noviembre" (con el año si no es el actual) */
export function etiquetaDia(ms: number, tz: string, now = Date.now()): string {
  const dia = localDate(ms, tz);
  if (dia === localDate(now, tz)) return "Hoy";
  if (dia === localDate(now - DIA, tz)) return "Ayer";
  const mismoAno = dia.slice(0, 4) === localDate(now, tz).slice(0, 4);
  return capital(formatInstant(ms, tz, mismoAno ? "EEEE d 'de' MMMM" : "EEEE d 'de' MMMM 'de' yyyy"));
}

/** Filas consecutivas del mismo día local, en el orden en que llegan (de la más nueva a la más vieja) */
export function porDia<T extends Pick<Actividad, "createdAt">>(rows: T[], tz: string, now = Date.now()): { key: string; label: string; items: T[] }[] {
  const out: { key: string; label: string; items: T[] }[] = [];
  for (const r of rows) {
    const key = localDate(r.createdAt, tz);
    const last = out[out.length - 1];
    if (last?.key === key) last.items.push(r);
    else out.push({ key, label: etiquetaDia(r.createdAt, tz, now), items: [r] });
  }
  return out;
}

/** Hora de la fila: relativa si es de hoy ("hace 5 min", R-PL-22); si no, la hora local "14:05" (mockup ActividadMovilB) */
export function horaActividad(ms: number, tz: string, now = Date.now()): string {
  if (localDate(ms, tz) !== localDate(now, tz)) return localTime(ms, tz);
  const min = Math.max(0, Math.floor((now - ms) / 60_000));
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.floor(min / 60)} h`;
}
