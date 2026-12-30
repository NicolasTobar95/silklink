import type { PlansResponse } from "@shared/api";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";

// Consulta de planes sin dependencias pesadas: la usa el loader de la ruta, que va en el primer bundle (tarea 5.5)

export const plansKey = (groupId: string) => [...qk.group(groupId), "plans"] as const;

/** GET /api/g/:groupId/planes. El socket invalida todo el grupo al cambiar un plan (useGroupSocket). */
export const plansQuery = (groupId: string) => ({
  queryKey: plansKey(groupId),
  queryFn: () => api<PlansResponse>(`/api/g/${encodeURIComponent(groupId)}/planes`),
});
