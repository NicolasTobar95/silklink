// Servicios de cuenta y perfil (spec 01 "Contratos"). Guardan con data/ y después avisan a los GroupRoom.
import type { AvatarUploadInput, UpdateProfileInput } from "@shared/schemas/perfil";
import { revokeAllSessions, verifyCurrentPassword } from "../auth";
import * as profiles from "../data/profiles";
import { AppError } from "../lib/errors";
import { EXTENSION, signPut } from "../lib/r2";
import type { Actor } from "../types";
import { kickFromGroup, notifyGroup, type WaitUntil } from "./realtime";

type Ctx = { env: Env; ctx: WaitUntil; actor: Actor };

/** POST /api/subidas/avatar: clave avatars/{userId}/{uuid}.webp (R-PL-13) y PUT firmado (R-PL-14) */
export async function signAvatarUpload({ env, actor }: Ctx, { contentType, bytes }: AvatarUploadInput) {
  await profiles.assertActiveUser(env, actor);
  const key = `avatars/${actor.userId}/${crypto.randomUUID()}.${EXTENSION[contentType]}`;
  return { key, uploadUrl: await signPut(env, key, contentType, bytes) };
}

const avatarKeyOf = (userId: string) => new RegExp(`^avatars/${userId}/[0-9a-f-]{36}\\.(webp|jpg)$`);

/** PATCH /api/perfil. Nombre y avatar se ven en los grupos: se avisa a cada uno para que lo refresquen. */
export async function updateProfile({ env, ctx, actor }: Ctx, { lastGroupId, ...fields }: UpdateProfileInput) {
  if (fields.avatarKey !== undefined) {
    // Solo una clave propia y que de verdad se subió (patrones §10.3)
    if (!avatarKeyOf(actor.userId).test(fields.avatarKey)) throw new AppError("invalid_input");
    if (!(await env.BUCKET.head(fields.avatarKey))) throw new AppError("upload_missing");
  }
  if (lastGroupId !== undefined) await profiles.setLastGroup(env, actor, lastGroupId);
  const groups = await profiles.updateProfile(env, actor, fields);
  if (fields.displayName !== undefined || fields.avatarKey !== undefined) {
    for (const g of groups) notifyGroup(env, ctx, g, { type: "change", table: "profiles", id: actor.userId, op: "update" });
  }
}

/** R-CG-27. La contraseña se verifica antes de tocar nada; si falla, wrong_password. */
export async function deactivateAccount({ env, ctx, actor }: Ctx, password: string) {
  if (!(await verifyCurrentPassword(env, actor.userId, password))) throw new AppError("wrong_password");
  const groups = await profiles.deactivateAccount(env, actor);
  await revokeAllSessions(env, actor.userId);
  for (const g of groups) {
    kickFromGroup(env, ctx, g, actor.userId);
    notifyGroup(env, ctx, g, { type: "change", table: "group_members", id: actor.userId, op: "update" });
  }
}
