// Límite de peticiones por usuario y minuto en D1 (T-04, patrones §5.5): 30 búsquedas por minuto.
import { AppError } from "../lib/errors";
import type { Actor } from "../types";
import { requireActiveUser } from "./guards";

/** Suma un uso en el minuto actual; pasado el límite lanza rate_limited (429). Un solo UPSERT atómico. */
export async function hitRateLimit(env: Env, actor: Actor, limit: number, now = Date.now()): Promise<void> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const bucket = now - (now % 60_000);
  const row = await db
    .prepare(
      `INSERT INTO api_rate_limits (user_id, bucket, hits) VALUES (?1, ?2, 1)
       ON CONFLICT (user_id, bucket) DO UPDATE SET hits = hits + 1 RETURNING hits`,
    )
    .bind(actor.userId, bucket)
    .first<{ hits: number }>();
  if ((row?.hits ?? 0) > limit) throw new AppError("rate_limited");
}
