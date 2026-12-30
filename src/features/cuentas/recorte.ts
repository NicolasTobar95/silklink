// Recorte cuadrado del avatar en el navegador (R-CG-07): canvas propio, sin dependencias.
// La imagen cubre el visor; se mueve y se acerca, y lo que queda dentro del visor es el avatar.

export const AVATAR_SIZE = 256;
export const MAX_ORIGINAL = 25 * 1024 * 1024; // mismo tope que las fotos (patrones §10.2)
export const MAX_ZOOM = 3;

export type Encuadre = { x: number; y: number; zoom: number };
type Medidas = { width: number; height: number; viewport: number };

/** Escala a la que la imagen apenas cubre el visor (zoom 1) */
export const escalaBase = ({ width, height, viewport }: Medidas) => Math.max(viewport / width, viewport / height);

/** Mantiene la imagen cubriendo todo el visor: x e y son la esquina superior izquierda, en px del visor */
export function limitar(e: Encuadre, m: Medidas): Encuadre {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, e.zoom));
  const s = escalaBase(m) * zoom;
  const clamp = (v: number, size: number) => Math.min(0, Math.max(m.viewport - size * s, v));
  return { zoom, x: clamp(e.x, m.width), y: clamp(e.y, m.height) };
}

/** Encuadre inicial: centrado y sin acercar */
export function centrado(m: Medidas): Encuadre {
  const s = escalaBase(m);
  return { zoom: 1, x: (m.viewport - m.width * s) / 2, y: (m.viewport - m.height * s) / 2 };
}

/** Cambia el zoom manteniendo fijo el centro del visor */
export function acercar(e: Encuadre, zoom: number, m: Medidas): Encuadre {
  const before = escalaBase(m) * e.zoom;
  const next = limitar({ ...e, zoom }, m);
  const after = escalaBase(m) * next.zoom;
  const c = m.viewport / 2;
  return limitar({ zoom: next.zoom, x: c - ((c - e.x) / before) * after, y: c - ((c - e.y) / before) * after }, m);
}

/** Parte de la imagen original (en sus px) que queda dentro del visor */
export function areaFuente(e: Encuadre, m: Medidas) {
  const s = escalaBase(m) * e.zoom;
  return { sx: (0 - e.x) / s, sy: (0 - e.y) / s, size: m.viewport / s };
}

const toBlob = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));

/**
 * 256×256 WebP calidad 0,85. Safari no codifica WebP en canvas (devuelve PNG): ahí se usa JPEG con la
 * misma calidad (T-39).
 */
export async function recortar(img: HTMLImageElement, e: Encuadre, viewport: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("sin_canvas");
  const { sx, sy, size } = areaFuente(e, { width: img.naturalWidth, height: img.naturalHeight, viewport });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, size, size, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  const webp = await toBlob(canvas, "image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await toBlob(canvas, "image/jpeg");
  if (!jpeg) throw new Error("sin_canvas");
  return jpeg;
}
