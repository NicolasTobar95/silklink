// Perfil y cuenta (spec 01 "Rutas HTTP", R-CG-07, R-CG-12, R-CG-26). Compartidos entre la SPA y el Worker.
import { z } from "zod";
import { isSupportedTimeZone } from "../fechas";

export const displayNameSchema = z.string().trim().min(1, "Escribe tu nombre.").max(40, "Máximo 40 caracteres.");

/** PATCH /api/perfil: solo los campos que cambian, al menos uno */
export const updateProfileSchema = z
  .object({
    displayName: displayNameSchema,
    timezone: z.string().refine(isSupportedTimeZone),
    avatarKey: z.string().max(120),
    notifyPlanReminders: z.boolean(),
    notifyPlanCreated: z.boolean(),
    notifyMemoryActivity: z.boolean(),
    lastGroupId: z.uuid().nullable(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0);
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** 256×256 pesa unos 10–40 KB; el tope deja margen para JPEG (T-39) */
export const AVATAR_MAX_BYTES = 512 * 1024;

/** POST /api/subidas/avatar. JPEG solo cuando el navegador no codifica WebP (Safari, T-39). */
export const avatarUploadSchema = z
  .object({ contentType: z.enum(["image/webp", "image/jpeg"]), bytes: z.number().int().min(1).max(AVATAR_MAX_BYTES) })
  .strict();
export type AvatarUploadInput = z.infer<typeof avatarUploadSchema>;
export type AvatarUploadResponse = { uploadUrl: string; key: string };

/** POST /api/cuenta/desactivar */
export const deactivateSchema = z.object({ password: z.string().min(1, "Escribe tu contraseña.").max(128) }).strict();
