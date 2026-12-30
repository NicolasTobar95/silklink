import { useState, type ReactNode } from "react";
import { hash } from "@/features/mapa/mapa";
import { cn } from "@/lib/cn";

// sistema-visual.md §7.17. Póster 2:3. Sin imagen (o si no carga): bloque de color derivado del título con el
// título abajo a la izquierda. Pares de color con contraste AA medido (T-58): coral-light no llega con
// texto chico, así que su lugar lo toma pink.
const PLACEHOLDERS = [
  "bg-royal text-white",
  "bg-mustard text-navy",
  "bg-lilac text-navy",
  "bg-pink text-navy",
  "bg-member-4 text-white",
] as const;

export const posterPlaceholder = (title: string) => PLACEHOLDERS[hash(title) % PLACEHOLDERS.length] ?? PLACEHOLDERS[0];

/** TMDB ofrece w185 y w500: srcset con ambos. Otras fuentes, una sola URL. */
export function posterSrcSet(src: string): string | undefined {
  const m = /^(https:\/\/image\.tmdb\.org\/t\/p\/)w(?:185|500)(\/.+)$/.exec(src);
  return m ? `${m[1]}w185${m[2]} 185w, ${m[1]}w500${m[2]} 500w` : undefined;
}

type PosterProps = {
  title: string;
  src: string | null;
  /** Medidas del <img> para reservar el espacio (el CSS decide el tamaño final) */
  width: number;
  height: number;
  /** `sizes` del srcset; por defecto, el ancho fijo */
  sizes?: string;
  className?: string;
  /** Tamaño del título en el bloque sin imagen */
  titleClassName?: string;
  /** Algo encima del póster (ej. la nota en la biblioteca) */
  children?: ReactNode;
};

export function Poster({ title, src, width, height, sizes, className, titleClassName, children }: PosterProps) {
  // Se recuerda qué URL falló: si cambia la imagen, se vuelve a intentar
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = src !== null && failed !== src;
  return (
    // cn no resuelve conflictos: el radio por defecto solo si quien llama no trae uno
    <div className={cn("relative shrink-0 overflow-hidden", !/(^|\s|:)rounded-/.test(className ?? "") && "rounded-poster", showImage ? "bg-tint" : posterPlaceholder(title), className)}>
      {showImage ? (
        <img
          src={src}
          srcSet={posterSrcSet(src)}
          sizes={sizes ?? `${width}px`}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          alt={`Póster de ${title}`}
          onError={() => setFailed(src)}
          className="block h-full w-full object-cover"
        />
      ) : (
        <div role="img" aria-label={`Póster de ${title}`} className="flex h-full w-full items-end p-2.5">
          <span aria-hidden="true" className={cn("line-clamp-4 font-display text-[13px] leading-tight font-semibold break-words", titleClassName)}>
            {title}
          </span>
        </div>
      )}
      {children}
    </div>
  );
}
