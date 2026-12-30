// Tokens de servicios externos (service_tokens): hoy solo el de Twitch para IGDB (patrones §11).
// Es una tabla técnica sin datos de usuario; igual se exige sesión activa para leerla o escribirla.
import type { Actor } from "../types";
import { requireActiveUser } from "./guards";

/** Valor vigente del token o null si no hay o vence en menos de 1 minuto */
export async function getServiceToken(env: Env, actor: Actor, name: string, now = Date.now()): Promise<string | null> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  const row = await db
    .prepare("SELECT value FROM service_tokens WHERE name = ?1 AND expires_at > ?2")
    .bind(name, now + 60_000)
    .first<{ value: string }>();
  return row?.value ?? null;
}

export async function saveServiceToken(env: Env, actor: Actor, name: string, value: string, expiresAt: number): Promise<void> {
  const db = env.DB;
  await requireActiveUser(db, actor);
  await db
    .prepare(
      `INSERT INTO service_tokens (name, value, expires_at) VALUES (?1, ?2, ?3)
       ON CONFLICT (name) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at`,
    )
    .bind(name, value, expiresAt)
    .run();
}
