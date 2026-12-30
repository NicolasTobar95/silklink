// Esquemas del mapa de recuerdos (spec 02 "Rutas HTTP"), compartidos entre la SPA y el Worker.
// Solo aceptan las columnas editables de la matriz (spec 00 §5): nunca group_id, created_by ni claves de R2.
import { z } from "zod";
import { datePrecision, type DatePrecision } from "../enums";

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** YYYY-MM-DD que existe en el calendario (sin 30 de febrero) */
export function esFechaValida(value: string): boolean {
  const m = FECHA.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** R-MR-02: con precisión mes la fecha es el día 1; con año, el 1 de enero. La SPA normaliza antes de enviar. */
export function normalizarFecha(value: string, precision: DatePrecision): string {
  if (precision === "year") return `${value.slice(0, 4)}-01-01`;
  if (precision === "month") return `${value.slice(0, 7)}-01`;
  return value;
}

const fechaCumplePrecision = (v: { happenedOn?: string; happenedPrecision?: DatePrecision }) =>
  v.happenedOn === undefined || v.happenedPrecision === undefined || normalizarFecha(v.happenedOn, v.happenedPrecision) === v.happenedOn;

const titulo = z.string().trim().min(1).max(80);
const cuerpo = z.string().max(5000);
const fecha = z.string().refine(esFechaValida);
const precision = z.enum(datePrecision);
const coord = z.number().min(-1_000_000).max(1_000_000);

/** POST /api/g/:groupId/recuerdos */
export const createMemorySchema = z
  .object({ title: titulo, body: cuerpo.optional(), happenedOn: fecha, happenedPrecision: precision, posX: coord, posY: coord })
  .strict()
  .refine(fechaCumplePrecision);
export type CreateMemoryInput = z.infer<typeof createMemorySchema>;

/** PATCH /api/g/:groupId/recuerdos/:id. La fecha va con su precisión y la posición con ambas coordenadas. */
export const updateMemorySchema = z
  .object({
    title: titulo.optional(),
    body: cuerpo.optional(),
    happenedOn: fecha.optional(),
    happenedPrecision: precision.optional(),
    posX: coord.optional(),
    posY: coord.optional(),
    deleted: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0)
  .refine((v) => (v.happenedOn === undefined) === (v.happenedPrecision === undefined))
  .refine((v) => (v.posX === undefined) === (v.posY === undefined))
  .refine(fechaCumplePrecision);
export type UpdateMemoryInput = z.infer<typeof updateMemorySchema>;

const etiqueta = z.string().trim().min(1).max(40);

/** POST /api/g/:groupId/conexiones (R-MR-07, R-MR-08) */
export const connectSchema = z.object({ a: z.uuid(), b: z.uuid(), label: etiqueta.optional() }).strict();
export type ConnectInput = z.infer<typeof connectSchema>;

/** PATCH /api/g/:groupId/conexiones/:id: etiqueta (null la quita) o borrado suave */
export const updateEdgeSchema = z
  .object({ label: etiqueta.nullable().optional(), deleted: z.boolean().optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0);
export type UpdateEdgeInput = z.infer<typeof updateEdgeSchema>;

/** POST /api/g/:groupId/recuerdos/:id/vinculos (R-MR-19): un item de la lista o un lugar */
export const createLinkSchema = z.union([
  z.object({ groupItemId: z.uuid() }).strict(),
  z.object({ placeText: z.string().trim().min(1).max(80) }).strict(),
]);
export type CreateLinkInput = z.infer<typeof createLinkSchema>;

/** PATCH /api/g/:groupId/vinculos/:id */
export const updateLinkSchema = z.object({ deleted: z.boolean() }).strict();

// --- Fotos (R-MR-13..18, spec 05 R-PL-13..15) ---

/** Hasta 10 fotos activas por recuerdo (R-MR-13) */
export const MAX_FOTOS = 10;
/** Resultado comprimido máximo (R-MR-14) */
export const MAX_FOTO_BYTES = 3 * 1024 * 1024;
/** WebP; JPEG solo si el navegador no codifica WebP (Safari, T-39) */
const tipoFoto = z.enum(["image/webp", "image/jpeg"]);
const bytesFoto = z.number().int().min(1).max(MAX_FOTO_BYTES);
const lado = z.number().int().min(1).max(20_000);

/** POST /api/subidas/fotos: URLs firmadas para subir la versión completa y la miniatura de cada foto */
export const photoUploadSchema = z
  .object({
    groupId: z.uuid(),
    memoryId: z.uuid(),
    files: z.array(z.object({ contentType: tipoFoto, bytes: bytesFoto, thumbBytes: bytesFoto }).strict()).min(1).max(MAX_FOTOS),
  })
  .strict();
export type PhotoUploadInput = z.infer<typeof photoUploadSchema>;
export type PhotoUploadTarget = { photoId: string; key: string; thumbKey: string; uploadUrl: string; thumbUploadUrl: string };

/** POST /api/g/:groupId/fotos: registrar lo ya subido (R-MR-15) */
export const registerPhotosSchema = z
  .object({
    memoryId: z.uuid(),
    photos: z
      .array(z.object({ photoId: z.uuid(), key: z.string().max(200), thumbKey: z.string().max(200), width: lado, height: lado, bytes: bytesFoto }).strict())
      .min(1)
      .max(MAX_FOTOS),
  })
  .strict();
export type RegisterPhotosInput = z.infer<typeof registerPhotosSchema>;

/** PATCH /api/g/:groupId/fotos/:id: moverla a una posición (0 = portada, R-MR-16) o borrado suave (R-MR-18) */
export const updatePhotoSchema = z
  .object({ position: z.number().int().min(0).max(MAX_FOTOS - 1).optional(), deleted: z.boolean().optional() })
  .strict()
  .refine((v) => (v.position === undefined) !== (v.deleted === undefined));
export type UpdatePhotoInput = z.infer<typeof updatePhotoSchema>;

/** POST /api/fotos/firmar (R-MR-17) */
export const signPhotosSchema = z
  .object({ groupId: z.uuid(), photoIds: z.array(z.uuid()).min(1).max(300), variant: z.enum(["thumb", "full"]) })
  .strict();
export type SignPhotosInput = z.infer<typeof signPhotosSchema>;

/** GET /api/g/:groupId/papelera?tipo= (R-MR-26). Sin tipo: todo. "planes" llega con la Fase 4 (hoy vacío). */
export const trashTipo = ["recuerdos", "fotos", "hilos", "catalogo", "planes"] as const;
export const trashQuerySchema = z.object({ tipo: z.enum(trashTipo).optional() });
export type TrashTipo = (typeof trashTipo)[number];
