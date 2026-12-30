// Registro de ejecuciones del tick (spec 05 §5, R-PL-12). Proceso del sistema: no hay Actor ni guarda.
// Nunca se llama desde una ruta de usuario (matriz de permisos: SIS).
// Reciben env (no db) para que los servicios no toquen env.DB (DB-T10).

export async function startCronRun(env: Env, startedAt: number): Promise<number> {
  const row = await env.DB.prepare("INSERT INTO cron_runs (started_at) VALUES (?1) RETURNING id").bind(startedAt).first<{ id: number }>();
  if (!row) throw new Error("no se pudo registrar el tick");
  return row.id;
}

export async function finishCronRun(
  env: Env,
  id: number,
  result: { ok: boolean; stats?: Record<string, unknown>; error?: string },
  finishedAt = Date.now(),
): Promise<void> {
  await env.DB
    .prepare("UPDATE cron_runs SET finished_at = ?1, ok = ?2, stats = ?3, error = ?4 WHERE id = ?5")
    .bind(finishedAt, result.ok ? 1 : 0, JSON.stringify(result.stats ?? {}), result.error?.slice(0, 2000) ?? null, id)
    .run();
}

export type CronRunRow = { id: number; started_at: number; finished_at: number | null; ok: number | null; stats: string; error: string | null };

/** Para pruebas y /admin/estado (Fase 4): últimas ejecuciones */
export async function lastCronRuns(env: Env, limit = 50): Promise<CronRunRow[]> {
  const { results } = await env.DB
    .prepare("SELECT id, started_at, finished_at, ok, stats, error FROM cron_runs ORDER BY id DESC LIMIT ?1")
    .bind(limit)
    .all<CronRunRow>();
  return results;
}
