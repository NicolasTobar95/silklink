import { COVER_MAX_BYTES } from "@shared/schemas/catalogo";
import { FotoError, MAX_ORIGINAL } from "@/features/mapa/fotos";

// Portada propia del alta manual (D4, R-CA-08): recorte 2:3 centrado a 600×900 en el navegador, WebP 0,85
// o JPEG si el navegador no codifica WebP (T-39). Se sube con POST /api/subidas/portada.

export const COVER = { width: 600, height: 900, quality: 0.85 };

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, COVER.quality));

/** Parte de la imagen original que queda en el recorte 2:3 centrado */
export function areaPortada(width: number, height: number) {
  const scale = Math.max(COVER.width / width, COVER.height / height);
  const sw = COVER.width / scale;
  const sh = COVER.height / scale;
  return { sx: (width - sw) / 2, sy: (height - sh) / 2, sw, sh };
}

export async function prepararPortada(file: File): Promise<Blob> {
  if (file.size > MAX_ORIGINAL) throw new FotoError("muy_pesada");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new FotoError("no_se_pudo_leer");
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = COVER.width;
    canvas.height = COVER.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new FotoError("no_se_pudo_leer");
    const { sx, sy, sw, sh } = areaPortada(bitmap.width, bitmap.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, COVER.width, COVER.height);
    let blob = await toBlob(canvas, "image/webp");
    if (blob?.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg");
    if (!blob) throw new FotoError("no_se_pudo_leer");
    if (blob.size > COVER_MAX_BYTES) throw new FotoError("muy_pesada");
    return blob;
  } finally {
    bitmap.close();
  }
}
