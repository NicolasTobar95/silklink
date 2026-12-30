// Tick programado cada 5 minutos (spec 05 §5, patrones §13.2): recordatorios vencidos → outbox → un
// SELF.fetch por notificación (cada envío en su propia invocación) → purga diaria → cron_runs.
import { finishCronRun, startCronRun } from "../data/cron";
import { RECORDATORIOS_POR_TICK, claimDueReminders, claimOutbox, purgeIfDue } from "../data/push";
import { dispatchPush } from "./push";
import type { WaitUntil } from "./realtime";

export async function runTick(env: Env, ctx: WaitUntil, now = Date.now()): Promise<{ runId: number; ok: boolean }> {
  const runId = await startCronRun(env, now);
  try {
    const reminders = await claimDueReminders(env, { limit: RECORDATORIOS_POR_TICK, now });
    const batch = await claimOutbox(env, { limit: 40, now });
    for (const id of batch) ctx.waitUntil(dispatchPush(env, id).then((r) => void r.body?.cancel()));
    const purged = await purgeIfDue(env, now);
    await finishCronRun(env, runId, {
      ok: true,
      stats: { reminders: reminders.queued, skipped: reminders.skipped, queued: batch.length, ...(purged ? { purged: 1 } : {}), ms: Date.now() - now },
    });
    return { runId, ok: true };
  } catch (err) {
    await finishCronRun(env, runId, { ok: false, error: err instanceof Error ? err.message : String(err) });
    return { runId, ok: false };
  }
}
