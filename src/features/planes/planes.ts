import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PlanDto, PlansResponse } from "@shared/api";
import { localDate, localTime } from "@shared/fechas";
import type { CreatePlanInput, UpdatePlanInput } from "@shared/schemas/planes";
import { mapQuery } from "@/features/mapa/queries";
import { placeNewNode, toPlaced } from "@/features/mapa/mapa";
import { api } from "@/lib/api";
import { formatInstant } from "@/lib/fechas";
import { qk } from "@/lib/query";
import { plansKey } from "./queries";

// Planes (E1, E2; spec 04): consulta, partición, textos de los tickets y mutaciones.

export type Plan = PlanDto;

export { plansKey, plansQuery } from "./queries";

/**
 * E1: "¿Se hizo?" (programados cuya hora ya pasó, R-PN-05), "Próximos" (programados futuros, ascendente) y
 * "Pasados" (hechos o cancelados, descendente).
 */
export function partir(plans: Plan[], now: number) {
  const seHizo = plans.filter((p) => p.status === "scheduled" && p.startsAt < now).sort((a, b) => b.startsAt - a.startsAt);
  const proximos = plans.filter((p) => p.status === "scheduled" && p.startsAt >= now).sort((a, b) => a.startsAt - b.startsAt);
  const pasados = plans.filter((p) => p.status !== "scheduled").sort((a, b) => b.startsAt - a.startsAt);
  return { seHizo, proximos, pasados };
}

/** Chips de "Recordarles" (R-PN-03) en el orden del mockup */
export const OFFSET_LABEL: Record<number, string> = { 15: "15 min", 60: "1 hora", 180: "3 horas", 1440: "1 día", 2880: "2 días", 10080: "1 semana" };

/** "1 día y 1 hora antes" (de mayor a menor) */
export function recordatoriosTexto(offsets: readonly number[]): string {
  const labels = [...offsets].sort((a, b) => b - a).map((o) => OFFSET_LABEL[o] ?? `${o} min`);
  if (labels.length === 0) return "Sin recordatorios";
  const lista = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(", ")} y ${labels[labels.length - 1]}`;
  return `${lista} antes`;
}

const sinPunto = (s: string) => s.replace(/\./g, "");

/** Talón del ticket (§7.18): "SÁB", "4", "OCT" en la zona de quien mira */
export const talon = (ms: number, tz: string) => ({
  dow: sinPunto(formatInstant(ms, tz, "EEE")).toUpperCase(),
  day: formatInstant(ms, tz, "d"),
  month: sinPunto(formatInstant(ms, tz, "MMM")).toUpperCase(),
});

/** "Sábado 27 sep · 21:00" (tarjeta "¿Se hizo?" y pasados) */
export const fechaCorta = (ms: number, tz: string) => sinPunto(formatInstant(ms, tz, "EEEE d MMM '·' HH:mm"));

/** La hora en mi zona y, si quien lo creó vive en otra, también la suya: "21:00 · 20:00 en Santiago" (R-PN-02) */
export function horaPlan(p: Plan, tz: string): { hora: string; original: string | null } {
  const hora = localTime(p.startsAt, tz);
  const otra = p.creatorTimezone && p.creatorTimezone !== tz ? p.creatorTimezone : null;
  if (!otra) return { hora, original: null };
  const suya = localTime(p.startsAt, otra);
  const ciudad = (otra.split("/").pop() ?? otra).replace(/_/g, " ");
  return { hora, original: suya === hora && localDate(p.startsAt, otra) === localDate(p.startsAt, tz) ? null : `${suya} en ${ciudad}` };
}

/** Fondo del talón, rotando pink / blue-tint / cream */
export const TALON_BG = ["bg-pink", "bg-blue-tint", "bg-cream"] as const;

// ---------- Mutaciones ----------

export function useCreatePlan(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePlanInput) => api<{ planId: string }>(`/api/g/${encodeURIComponent(groupId)}/planes`, { method: "POST", body }),
    onSettled: () => qc.invalidateQueries({ queryKey: plansKey(groupId) }),
  });
}

export function useUpdatePlan(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UpdatePlanInput }) =>
      api(`/api/g/${encodeURIComponent(groupId)}/planes/${encodeURIComponent(id)}`, { method: "PATCH", body }),
    // Optimista para "Sí, sin recuerdo" / "No se hizo": la tarjeta sale de "¿Se hizo?" al tiro
    onMutate: async ({ id, body }) => {
      await qc.cancelQueries({ queryKey: plansKey(groupId) });
      const antes = qc.getQueryData<PlansResponse>(plansKey(groupId));
      if (antes && body.status) qc.setQueryData<PlansResponse>(plansKey(groupId), { plans: antes.plans.map((p) => (p.id === id && body.status ? { ...p, status: body.status } : p)) });
      return { antes };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.antes) qc.setQueryData(plansKey(groupId), ctx.antes);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.group(groupId) }),
  });
}

/**
 * Convertir en recuerdo (R-PN-06, AC-PN-04): la posición se calcula aquí con R-MR-10 sobre el mapa actual
 * (fecha local del plan en mi zona) y el Worker crea el recuerdo. Devuelve el id del recuerdo.
 */
export function useConvertPlan(groupId: string, tz: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (plan: Plan) => {
      const map = await qc.fetchQuery(mapQuery(groupId));
      const pos = placeNewNode(localDate(plan.startsAt, tz), toPlaced(map.memories));
      const { memoryId } = await api<{ memoryId: string }>(`/api/g/${encodeURIComponent(groupId)}/planes/${encodeURIComponent(plan.id)}/convertir`, {
        method: "POST",
        body: { posX: pos.x, posY: pos.y },
      });
      return memoryId;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.group(groupId) }),
  });
}
