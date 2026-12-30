// Reparto de una notificación del outbox (patrones §13.3–13.4). Lo llama /internal/push/:id, una invocación por
// notificación, para no pasar los 10 ms de CPU ni las 50 subpeticiones en el tick.
import { outboxForSend, recordSendResult } from "../data/push";
import { sendPush } from "../lib/push";

export async function sendOutboxNotification(env: Env, id: string, now = Date.now()): Promise<void> {
  const pend = await outboxForSend(env, id);
  if (!pend) return; // ya enviada o no existe
  const sent: string[] = [];
  const gone: string[] = [];
  let failed = 0;
  let error: string | null = null;
  const results = await Promise.all(pend.subs.map(async (s) => ({ s, r: await sendPush(env, s, pend.n) })));
  for (const { s, r } of results) {
    if (r.result === "sent") sent.push(s.id);
    else if (r.result === "gone") gone.push(s.id);
    else {
      failed++;
      error = r.error ?? "error";
    }
  }
  await recordSendResult(env, id, { sent, gone, failed, error }, now);
}

/** URL interna para SELF.fetch: el host no importa, el service binding llega al mismo Worker */
export const internalPushUrl = (id: string) => `https://silklink.internal/internal/push/${encodeURIComponent(id)}`;

export function dispatchPush(env: Env, id: string): Promise<Response> {
  return env.SELF.fetch(internalPushUrl(id), { method: "POST", headers: { authorization: `Bearer ${env.TICK_SECRET}` } });
}
