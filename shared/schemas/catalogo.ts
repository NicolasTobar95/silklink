// Esquemas del catálogo (spec 03 "Contratos"), compartidos entre la SPA y el Worker.
import { z } from "zod";
import { itemStatus, mediaType } from "../enums";

const imageValue = z.string().trim().min(1).max(500);

/** POST /api/catalogo/manual (R-CA-08). imageUrl solo puede ser una portada propia covers/{yo}/… (se valida en el Worker). */
export const manualItemSchema = z
  .object({
    mediaType: z.enum(mediaType),
    title: z.string().trim().min(1).max(120),
    year: z.int().min(1870).max(2100).nullable().optional(),
    imageUrl: imageValue.nullable().optional(),
  })
  .strict();
export type ManualItemInput = z.infer<typeof manualItemSchema>;

/** POST /api/g/:groupId/catalogo (R-CA-09) */
export const addGroupItemSchema = z
  .object({
    catalogItemId: z.uuid(),
    customImageUrl: imageValue.nullable().optional(),
  })
  .strict();
export type AddGroupItemInput = z.infer<typeof addGroupItemSchema>;

/** PATCH /api/g/:groupId/catalogo/:groupItemId: solo las columnas editables de la matriz (spec 00 §5) */
export const updateGroupItemSchema = z
  .object({
    status: z.enum(itemStatus).optional(),
    customImageUrl: imageValue.nullable().optional(),
    deleted: z.boolean().optional(),
    /** T-97: fecha en que se terminó (ms UTC), solo si el item está o queda terminado */
    doneAt: z.number().int().min(0).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0);
export type UpdateGroupItemInput = z.infer<typeof updateGroupItemSchema>;

/** POST /api/g/:groupId/catalogo/:groupItemId/etiquetas (R-CA-31): texto libre de 1 a 40 caracteres */
export const TAG_MAX = 40;
export const tagSchema = z.object({ label: z.string().trim().min(1).max(TAG_MAX) }).strict();
export type TagInput = z.infer<typeof tagSchema>;

/** PATCH /api/g/:groupId/etiquetas/:tagId: quitar (borrado suave) */
export const tagDeleteSchema = z.object({ deleted: z.literal(true) }).strict();

/** GET /api/g/:groupId/catalogo */
export const groupItemsQuerySchema = z.object({ tipo: z.enum(mediaType).optional(), groupItemId: z.uuid().optional() });

/** Portada propia 2:3 (600×900) para el alta manual; WebP o JPEG si el navegador no codifica WebP (T-39) */
export const COVER_MAX_BYTES = 1024 * 1024;

/** POST /api/subidas/portada */
export const coverUploadSchema = z
  .object({ contentType: z.enum(["image/webp", "image/jpeg"]), bytes: z.number().int().min(1).max(COVER_MAX_BYTES) })
  .strict();
export type CoverUploadInput = z.infer<typeof coverUploadSchema>;
export type CoverUploadResponse = { uploadUrl: string; key: string };

/**
 * PUT /api/notas/:catalogItemId (R-CA-20): estrellas (`rating`) o nota fuera de escala (`custom`, R-CA-27), nunca
 * las dos. El rango y el paso los valida rateItem (invalid_rating).
 */
export const rateSchema = z.union([z.object({ rating: z.number() }).strict(), z.object({ custom: z.number() }).strict()]);
export type RateInput = z.infer<typeof rateSchema>;

/** PUT /api/notas/:catalogItemId/temporadas/:season (R-CA-28) */
export const seasonRateSchema = z.object({ rating: z.number() }).strict();
export const seasonParamSchema = z.object({ id: z.uuid(), season: z.coerce.number().int().min(1).max(200) });

/** GET /api/biblioteca (R-CA-12): por tipo y por estado o "evaluados" (con nota activa) */
export const libraryQuerySchema = z.object({
  tipo: z.enum(mediaType).optional(),
  estado: z.enum(itemStatus).optional(),
  evaluados: z.literal("1").optional(),
});
export type LibraryQuery = z.infer<typeof libraryQuerySchema>;

/** PUT /api/biblioteca/:catalogItemId: crea o restaura; lo que no viene queda como estaba. `status: null` = sin estado. */
export const libraryItemSchema = z
  .object({
    status: z.enum(itemStatus).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
    customImageUrl: imageValue.nullable().optional(),
  })
  .strict();
export type LibraryItemInput = z.infer<typeof libraryItemSchema>;

/** PATCH /api/biblioteca/:catalogItemId: quitar (borrado suave) o restaurar (R-CA-13) */
export const libraryDeleteSchema = z.object({ deleted: z.boolean() }).strict();

/** GET /api/catalogo/buscar (R-CA-01): q de 2 a 100 caracteres */
export const searchQuerySchema = z.object({ tipo: z.enum(mediaType), q: z.string().trim().min(2).max(100) });
export type SearchQuery = z.infer<typeof searchQuerySchema>;

/** POST /api/catalogo/importar (R-CA-04): un resultado de la búsqueda */
export const importSchema = z
  .object({ source: z.enum(["tmdb", "igdb"]), externalId: z.string().regex(/^\d{1,12}$/), mediaType: z.enum(mediaType) })
  .strict()
  .refine((v) => (v.source === "igdb") === (v.mediaType === "game"));
export type ImportInput = z.infer<typeof importSchema>;
