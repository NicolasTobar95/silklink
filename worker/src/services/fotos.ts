// Fotos de recuerdos y portadas propias (spec 02 R-MR-13..18, spec 05 R-PL-13..15, patrones §10.3).
// El navegador sube directo a R2 con URLs firmadas; aquí solo se firma, se comprueba que lo subido existe
// y se registra. Después de guardar se avisa al GroupRoom con {table, id, op}.
import type { CoverUploadInput } from "@shared/schemas/catalogo";
import { MAX_FOTOS, type PhotoUploadInput, type PhotoUploadTarget, type RegisterPhotosInput, type SignPhotosInput, type UpdatePhotoInput } from "@shared/schemas/mapa";
import * as fotos from "../data/fotos";
import * as profiles from "../data/profiles";
import { AppError } from "../lib/errors";
import { EXTENSION, signPut } from "../lib/r2";
import type { Actor } from "../types";
import { notifyGroup, type WaitUntil } from "./realtime";

type Ctx = { env: Env; ctx: WaitUntil; actor: Actor };

/** R-PL-13: groups/{groupId}/memories/{memoryId}/{photoId}.webp y {photoId}_thumb.webp (.jpg en Safari) */
const photoKey = (groupId: string, memoryId: string, photoId: string, ext: string, thumb = false) =>
  `groups/${groupId}/memories/${memoryId}/${photoId}${thumb ? "_thumb" : ""}.${ext}`;

export async function signPhotoUpload({ env, actor }: Ctx, input: PhotoUploadInput): Promise<PhotoUploadTarget[]> {
  const active = await fotos.photoUploadTarget(env, actor, input.groupId, input.memoryId);
  if (active + input.files.length > MAX_FOTOS) throw new AppError("too_many_photos");
  return Promise.all(
    input.files.map(async (f) => {
      const photoId = crypto.randomUUID();
      const ext = EXTENSION[f.contentType];
      const key = photoKey(input.groupId, input.memoryId, photoId, ext);
      const thumbKey = photoKey(input.groupId, input.memoryId, photoId, ext, true);
      return {
        photoId,
        key,
        thumbKey,
        uploadUrl: await signPut(env, key, f.contentType, f.bytes),
        thumbUploadUrl: await signPut(env, thumbKey, f.contentType, f.thumbBytes),
      };
    }),
  );
}

export async function registerPhotos({ env, ctx, actor }: Ctx, groupId: string, input: RegisterPhotosInput): Promise<void> {
  // Solo claves con la forma que se firmó para este grupo, recuerdo y foto, y que de verdad se subieron
  for (const p of input.photos) {
    const ext = p.key.endsWith(".jpg") ? "jpg" : "webp";
    if (p.key !== photoKey(groupId, input.memoryId, p.photoId, ext) || p.thumbKey !== photoKey(groupId, input.memoryId, p.photoId, ext, true)) {
      throw new AppError("invalid_input");
    }
  }
  const heads = await Promise.all(input.photos.flatMap((p) => [env.BUCKET.head(p.key), env.BUCKET.head(p.thumbKey)]));
  if (heads.some((h) => !h)) throw new AppError("upload_missing");
  const ids = await fotos.registerPhotos(env, actor, groupId, input);
  for (const id of ids) notifyGroup(env, ctx, groupId, { type: "change", table: "memory_photos", id, op: "insert" });
}

export async function updatePhoto({ env, ctx, actor }: Ctx, groupId: string, id: string, input: UpdatePhotoInput): Promise<void> {
  const change = await fotos.updatePhoto(env, actor, groupId, id, input);
  if (change) notifyGroup(env, ctx, groupId, { type: "change", table: "memory_photos", ...change });
}

export const signPhotos = ({ env, actor }: Ctx, input: SignPhotosInput) => fotos.signPhotos(env, actor, input);

/** Portada propia del catálogo (alta manual): covers/{userId}/{uuid}.webp. En la base se guarda la clave (T-08). */
export async function signCoverUpload({ env, actor }: Ctx, { contentType, bytes }: CoverUploadInput) {
  await profiles.assertActiveUser(env, actor);
  const key = `covers/${actor.userId}/${crypto.randomUUID()}.${EXTENSION[contentType]}`;
  return { key, uploadUrl: await signPut(env, key, contentType, bytes) };
}
