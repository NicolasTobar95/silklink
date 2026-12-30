// Actividad del grupo (spec 05 R-PL-22, pantallas.md F6): paginación por cursor hacia atrás.
import { z } from "zod";

export const ACTIVITY_PAGE = 100;

export const activityQuerySchema = z.object({
  /** Cursor: solo filas con id menor (la API devuelve `next`) */
  antes: z.coerce.number().int().positive().optional(),
  /** La papelera de escritorio pide solo las últimas 20 */
  limite: z.coerce.number().int().min(1).max(ACTIVITY_PAGE).optional(),
});
export type ActivityQuery = z.infer<typeof activityQuerySchema>;
