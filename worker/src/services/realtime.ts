// Avisos al GroupRoom después de guardar (patrones §7.3). Corren con waitUntil: no retrasan la respuesta.
import type { ServerEvent } from "@shared/realtime";

/** Lo único que se necesita del contexto (el ExecutionContext de Hono y el de Workers difieren en tipos) */
export type WaitUntil = Pick<ExecutionContext, "waitUntil">;

export const room = (env: Env, groupId: string) => env.GROUP_ROOM.get(env.GROUP_ROOM.idFromName(groupId));

export function notifyGroup(env: Env, ctx: WaitUntil, groupId: string, event: ServerEvent): void {
  ctx.waitUntil(room(env, groupId).notify(event));
}

/** Sin userId cierra todos los sockets del grupo (grupo archivado) */
export function kickFromGroup(env: Env, ctx: WaitUntil, groupId: string, userId?: string): void {
  ctx.waitUntil(room(env, groupId).kick(userId));
}
