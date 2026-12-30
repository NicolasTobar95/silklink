import { useMemo } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { PhotoUploadTarget } from "@shared/schemas/mapa";
import { MAX_FOTO_BYTES } from "@shared/schemas/mapa";
import { api } from "@/lib/api";
import type { Photo } from "./queries";

// Fotos de recuerdos en el navegador (R-MR-13..17, patrones §10.2 y §10.3). Se comprimen con canvas propio
// (como el avatar, sin dependencias) y se suben directo a R2 con las URLs firmadas que da el Worker.

export const MAX_ORIGINAL = 25 * 1024 * 1024;
const FULL = { side: 2048, quality: 0.8 };
const THUMB = { side: 400, quality: 0.75 };
/** R-MR-13: el selector acepta estos formatos (en iPhone el sistema convierte HEIC a JPEG) */
export const ACCEPT = "image/jpeg,image/png,image/webp";

export type Preparada = { full: Blob; thumb: Blob; width: number; height: number; contentType: "image/webp" | "image/jpeg" };

export class FotoError extends Error {
  constructor(readonly code: "muy_pesada" | "no_se_pudo_leer") {
    super(code);
  }
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

function draw(bitmap: ImageBitmap, side: number) {
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new FotoError("no_se_pudo_leer");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * R-MR-14: versión completa (lado mayor 2048, WebP 0,8) y miniatura (400, WebP 0,75). Safari no codifica WebP
 * en canvas: ahí ambas van en JPEG (T-39). Más de 25 MB antes o de 3 MB después: "muy pesada".
 */
export async function prepararFoto(file: File): Promise<Preparada> {
  if (file.size > MAX_ORIGINAL) throw new FotoError("muy_pesada");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new FotoError("no_se_pudo_leer");
  }
  try {
    const full = draw(bitmap, FULL.side);
    let contentType: Preparada["contentType"] = "image/webp";
    let fullBlob = await toBlob(full, contentType, FULL.quality);
    if (fullBlob?.type !== "image/webp") {
      contentType = "image/jpeg";
      fullBlob = await toBlob(full, contentType, FULL.quality);
    }
    const thumbBlob = await toBlob(draw(bitmap, THUMB.side), contentType, THUMB.quality);
    if (!fullBlob || !thumbBlob) throw new FotoError("no_se_pudo_leer");
    if (fullBlob.size > MAX_FOTO_BYTES) throw new FotoError("muy_pesada");
    return { full: fullBlob, thumb: thumbBlob, width: full.width, height: full.height, contentType };
  } finally {
    bitmap.close();
  }
}

/** PUT directo a R2 con progreso (fetch no informa el avance de una subida) */
function put(url: string, blob: Blob, onProgress: (loaded: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", blob.type);
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`r2_${xhr.status}`)));
    xhr.onerror = () => reject(new Error("r2_red"));
    xhr.send(blob);
  });
}

export type SubidaItem = { localId: string; foto: Preparada };

/**
 * Flujo de R-MR-15 para varias fotos: firmar todas, subir cada una (completa y miniatura) y registrar juntas las
 * que subieron. Devuelve los localId que fallaron; las demás ya quedaron en el recuerdo.
 */
export async function subirFotos(
  groupId: string,
  memoryId: string,
  items: SubidaItem[],
  onProgress: (localId: string, ratio: number) => void,
): Promise<string[]> {
  const targets = await api<PhotoUploadTarget[]>("/api/subidas/fotos", {
    method: "POST",
    body: {
      groupId,
      memoryId,
      files: items.map(({ foto }) => ({ contentType: foto.contentType, bytes: foto.full.size, thumbBytes: foto.thumb.size })),
    },
  });
  const results = await Promise.all(
    items.map(async ({ localId, foto }, i) => {
      const t = targets[i];
      if (!t) return { localId, ok: false as const };
      const total = foto.full.size + foto.thumb.size;
      let thumbDone = 0;
      try {
        await put(t.thumbUploadUrl, foto.thumb, (n) => {
          thumbDone = n;
          onProgress(localId, n / total);
        });
        await put(t.uploadUrl, foto.full, (n) => onProgress(localId, (thumbDone + n) / total));
        return { localId, ok: true as const, photo: { photoId: t.photoId, key: t.key, thumbKey: t.thumbKey, width: foto.width, height: foto.height, bytes: foto.full.size } };
      } catch {
        return { localId, ok: false as const };
      }
    }),
  );
  const subidas = results.flatMap((r) => (r.ok ? [r.photo] : []));
  if (subidas.length > 0) await api(`/api/g/${encodeURIComponent(groupId)}/fotos`, { method: "POST", body: { memoryId, photos: subidas } });
  return results.filter((r) => !r.ok).map((r) => r.localId);
}

/** R-PL-15: las firmas duran al menos 1 h; se reutilizan 55 min */
const FIRMA_STALE_MS = 55 * 60 * 1000;
const LOTE = 300;

const signedKey = (groupId: string, variant: "thumb" | "full") => ["group", groupId, "fotos", variant];

/** URLs firmadas de una variante (miniatura o la completa del visor C5), en lotes de hasta 300 */
export function useSignedPhotos(groupId: string, photoIds: string[], variant: "thumb" | "full", enabled = true) {
  const ids = [...photoIds].sort();
  return useQuery({
    queryKey: [...signedKey(groupId, variant), ids],
    enabled: enabled && ids.length > 0,
    staleTime: FIRMA_STALE_MS,
    gcTime: FIRMA_STALE_MS,
    queryFn: async () => {
      const out: Record<string, string> = {};
      for (let i = 0; i < ids.length; i += LOTE) {
        Object.assign(
          out,
          await api<Record<string, string>>("/api/fotos/firmar", { method: "POST", body: { groupId, photoIds: ids.slice(i, i + LOTE), variant } }),
        );
      }
      return out;
    },
  });
}

/**
 * Fotos de un recuerdo con todas sus miniaturas: el mapa solo trae firmada la portada (T-53) y el detalle pide
 * las demás en lote al abrirse. Mientras llegan, `thumbUrl` es null.
 */
export function useMemoryPhotos(groupId: string, photos: Photo[]): Photo[] {
  const missing = photos.filter((p) => !p.thumbUrl).map((p) => p.id);
  const signed = useSignedPhotos(groupId, missing, "thumb").data;
  return useMemo(() => photos.map((p) => (p.thumbUrl ? p : { ...p, thumbUrl: signed?.[p.id] ?? null })), [photos, signed]);
}

/** Completa con las miniaturas ya pedidas por el detalle (al cambiar la portada sin esperar al mapa, T-53) */
export function withKnownThumbs(qc: QueryClient, groupId: string, photos: Photo[]): Photo[] {
  if (photos.every((p) => p.thumbUrl)) return photos;
  const known = new Map<string, string>();
  for (const [, data] of qc.getQueriesData<Record<string, string>>({ queryKey: signedKey(groupId, "thumb") }))
    for (const [id, url] of Object.entries(data ?? {})) known.set(id, url);
  return photos.map((p) => (p.thumbUrl ? p : { ...p, thumbUrl: known.get(p.id) ?? null }));
}
