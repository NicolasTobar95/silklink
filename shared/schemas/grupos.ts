// Esquemas de grupos e invitaciones (spec 01), compartidos entre la SPA y el Worker.
import { z } from "zod";
import { groupKind } from "../enums";

export const groupNameSchema = z.string().trim().min(1).max(50);

export const createGroupSchema = z.object({ name: groupNameSchema, kind: z.enum(groupKind) });
export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const renameGroupSchema = z.object({ name: groupNameSchema });

// Límites de R-CG-15; en pareja los usos se ignoran (siempre 1)
export const createInviteSchema = z.object({
  maxUses: z.int().min(1).max(20).optional(),
  expiresInDays: z.int().min(1).max(30).optional(),
});
export type CreateInviteInput = z.infer<typeof createInviteSchema>;

/** Código de invitación: mayúsculas, sin espacios ni guiones (R-CG-14, R-CG-21) */
export const normalizeInviteCode = (raw: string) => raw.toUpperCase().replace(/[\s-]/g, "");
export const INVITE_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;
