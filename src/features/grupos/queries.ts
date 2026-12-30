import type { ActiveInvitesResponse, GroupDetail } from "@shared/api";
import { api } from "@/lib/api";
import { qk } from "@/lib/query";

export const groupDetailQuery = (groupId: string) => ({
  queryKey: qk.groupDetail(groupId),
  queryFn: () => api<GroupDetail>(`/api/g/${encodeURIComponent(groupId)}`),
});

/** R-CG-12: recuerda el último grupo elegido. Si falla no pasa nada: es solo una preferencia. */
export const saveLastGroup = (lastGroupId: string) =>
  api<undefined>("/api/perfil", { method: "PATCH", body: { lastGroupId } }).catch(() => undefined);

export const groupKindLabel = (kind: GroupDetail["group"]["kind"]) => (kind === "pareja" ? "Pareja" : "Grupo");

export const invitesQuery = (groupId: string) => ({
  queryKey: qk.invites(groupId),
  queryFn: () => api<ActiveInvitesResponse>(`/api/g/${encodeURIComponent(groupId)}/invitaciones`),
});

/** "K7MQ3XPA" → "K7MQ-3XPA", más fácil de dictar (B1 acepta el guion al pegar) */
export const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
