// Esquemas de planes y push (spec 04 "Rutas HTTP"), compartidos entre la SPA y el Worker.
import { z } from "zod";
import { planStatus } from "../enums";

/** Anticipaciones permitidas en minutos (R-PN-03): 15 min, 1 h, 3 h, 1 día, 2 días, 1 semana */
export const REMINDER_OFFSETS = [15, 60, 180, 1440, 2880, 10080] as const;
/** Por defecto 1 día y 1 hora (D-07) */
export const DEFAULT_OFFSETS: ReminderOffset[] = [1440, 60];
export type ReminderOffset = (typeof REMINDER_OFFSETS)[number];

const titulo = z.string().trim().min(1).max(80);
const notas = z.string().max(2000);
const instante = z.int().min(0).max(8_640_000_000_000);
const offsets = z
  .array(z.literal([...REMINDER_OFFSETS]))
  .min(1)
  .max(REMINDER_OFFSETS.length)
  .refine((v) => new Set(v).size === v.length);

/** POST /api/g/:groupId/planes */
export const createPlanSchema = z
  .object({
    title: titulo,
    startsAt: instante,
    groupItemId: z.uuid().nullable().optional(),
    notes: notas.nullable().optional(),
    reminderOffsets: offsets,
  })
  .strict();
export type CreatePlanInput = z.infer<typeof createPlanSchema>;

/** PATCH /api/g/:groupId/planes/:planId: campos editables, estado o borrado/restauración */
export const updatePlanSchema = z
  .object({
    title: titulo.optional(),
    startsAt: instante.optional(),
    groupItemId: z.uuid().nullable().optional(),
    notes: notas.nullable().optional(),
    reminderOffsets: offsets.optional(),
    status: z.enum(planStatus).optional(),
    deleted: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0);
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;

const coord = z.number().min(-1_000_000).max(1_000_000);

/** POST /api/g/:groupId/planes/:planId/convertir: el cliente calcula la posición (R-MR-10) */
export const convertPlanSchema = z.object({ posX: coord, posY: coord }).strict();
export type ConvertPlanInput = z.infer<typeof convertPlanSchema>;

/** POST /api/push/suscribir: PushSubscription.toJSON() del navegador */
export const pushSubscribeSchema = z.object({
  endpoint: z.url().max(1000).refine((u) => u.startsWith("https://")),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
export type PushSubscribeInput = z.infer<typeof pushSubscribeSchema>;

/** POST /api/push/desuscribir */
export const pushUnsubscribeSchema = z.object({ endpoint: z.string().min(1).max(1000) }).strict();
