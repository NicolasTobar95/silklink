import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { RATING_MAX, RATING_MIN, RATING_STEP, ratingFromTap, starStates } from "@shared/notas";
import { cn } from "@/lib/cn";
import { formatNota, notaMostrada } from "@/lib/notas";
import { Avatar } from "./Avatar";

// sistema-visual.md §7.16: estrella llena (mustard + contorno mustard-line), media (tint + mitad izquierda
// mustard) y vacía (tint + contorno star-empty). La forma es la de los mockups.

const STAR = "M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.1l-5.7 3.2 1.2-6.4-4.7-4.4 6.4-.8z";
const HALF = "M12 2.8L9.2 8.7l-6.4.8 4.7 4.4-1.2 6.4L12 17.1z";

export type StarState = "full" | "half" | "empty";

export function StarIcon({ state, size }: { state: StarState; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        d={STAR}
        strokeWidth={1}
        strokeLinejoin="round"
        className={state === "full" ? "fill-mustard stroke-mustard-line" : state === "half" ? "fill-tint stroke-mustard-line" : "fill-tint stroke-star-empty"}
      />
      {state === "half" && <path d={HALF} className="fill-mustard" />}
    </svg>
  );
}

const clamp = (v: number) => Math.min(RATING_MAX, Math.max(RATING_MIN, v));
export const ratingText = (v: number | null, custom?: number | null) =>
  v === null ? "Sin nota" : custom != null ? `${formatNota(custom)}, fuera de escala` : `${formatNota(v)} de 5 estrellas`;

type StarRatingProps = {
  value: number | null;
  onChange: (value: number) => void;
  /** Nombre accesible del control, ej. "Tu nota" */
  label: string;
  /** 40–46 px (área táctil ≥ 44 con el espacio entre estrellas) */
  size?: number;
  disabled?: boolean;
  /** Nota fuera de escala (R-CA-27): se muestra en vez del número mientras no se arrastra */
  custom?: number | null;
};

/**
 * Entrada de nota (ficha y biblioteca). Tocar la mitad izquierda de una estrella = media estrella; arrastrar
 * ajusta en pasos de 0,5 y guarda al soltar. Teclado como slider: flechas ±0,5, Inicio 0,5 y Fin 5.
 */
export function StarRating({ value, onChange, label, size = 44, disabled, custom }: StarRatingProps) {
  const stars = useRef<(HTMLSpanElement | null)[]>([]);
  // Valor mientras se arrastra; se guarda una sola vez al soltar
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;

  function fromX(x: number): number {
    const rects = stars.current.map((s) => s?.getBoundingClientRect());
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (r && x < r.right) return clamp(ratingFromTap(i + 1, (x - r.left) / (r.width || 1)));
    }
    return RATING_MAX;
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDraft(fromX(e.clientX));
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (draft !== null) setDraft(fromX(e.clientX));
  }
  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (draft === null) return;
    const next = fromX(e.clientX);
    setDraft(null);
    if (next !== value) onChange(next);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    const current = value ?? 0;
    const next: Record<string, number> = {
      ArrowRight: current + RATING_STEP,
      ArrowUp: current + RATING_STEP,
      ArrowLeft: current - RATING_STEP,
      ArrowDown: current - RATING_STEP,
      Home: RATING_MIN,
      End: RATING_MAX,
    };
    const v = next[e.key];
    if (v === undefined) return;
    e.preventDefault();
    const clamped = clamp(v);
    if (clamped !== value) onChange(clamped);
  }

  return (
    <div className="flex items-center gap-2">
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={RATING_MIN}
        aria-valuemax={RATING_MAX}
        aria-valuenow={shown ?? undefined}
        aria-valuetext={ratingText(shown, draft === null ? custom : null)}
        aria-disabled={disabled || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDraft(null)}
        onKeyDown={onKeyDown}
        className={cn(
          "flex touch-none gap-1 rounded-[14px] outline-none select-none focus-visible:ring-[3px] focus-visible:ring-royal",
          disabled ? "opacity-60" : "cursor-pointer",
        )}
      >
        {starStates(shown ?? 0).map((state, i) => (
          <span key={i} ref={(el) => void (stars.current[i] = el)} data-star={i + 1} className="flex">
            <StarIcon state={state} size={size} />
          </span>
        ))}
      </div>
      {shown !== null && (
        <span aria-hidden="true" className="ml-1 font-display text-2xl font-semibold text-navy">
          {draft === null ? notaMostrada(shown, custom) : formatNota(shown)}
        </span>
      )}
    </div>
  );
}

type RatingChipProps = {
  name: string;
  /** Posición del integrante por joined_at, para el color del avatar */
  colorIndex: number;
  avatarUrl?: string | null;
  rating: number | null;
  custom?: number | null;
};

/** Nota de un integrante en la tarjeta del grupo: avatar, estrella y número; sin nota, "n/a" (para el lector, "sin evaluar"; T-98) */
export function RatingChip({ name, colorIndex, avatarUrl, rating, custom }: RatingChipProps) {
  return (
    <span
      role="img"
      aria-label={`${name}: ${rating === null ? "sin evaluar" : ratingText(rating, custom)}`}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-chip pr-2.5 pl-[3px] text-sm font-extrabold text-navy",
        rating === null ? "bg-tint" : "bg-cream",
      )}
    >
      <span aria-hidden="true" className="flex">
        <Avatar name={name} colorIndex={colorIndex} src={avatarUrl} size={26} className="pointer-events-none" />
      </span>
      {rating !== null && <StarIcon state="full" size={15} />}
      <span aria-hidden="true">{rating === null ? "n/a" : notaMostrada(rating, custom)}</span>
    </span>
  );
}

/** Promedio del grupo: "Juntos 4,3 ★" */
export function GroupAverage({ value }: { value: number }) {
  return (
    <span
      role="img"
      aria-label={`Promedio del grupo: ${ratingText(value)}`}
      className="inline-flex items-center rounded-chip bg-cream px-2.5 py-[5px] text-[13px] font-extrabold text-amber-dark"
    >
      <span aria-hidden="true">Juntos {formatNota(value)} ★</span>
    </span>
  );
}

/**
 * Promedio del grupo como 5 estrellas grandes, llenas, medias o vacías según el promedio (T-97). Va en su propia
 * fila de la tarjeta "Detalles" y en la columna "Juntos" de la "Lista"; las notas de cada uno siguen en chips.
 */
// Sin promedio (null) se ven las 5 vacías (T-99)
export function EstrellasGrupo({ value, size = 22, className }: { value: number | null; size?: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`Promedio del grupo: ${value === null ? "sin evaluar" : ratingText(value)}`}
      className={cn("inline-flex shrink-0 items-center gap-0.5", className)}
    >
      {starStates(value ?? 0).map((st, i) => (
        <StarIcon key={i} state={st} size={size} />
      ))}
    </span>
  );
}

/** Nota global de TMDB/IGDB: "3,6 mundial" con la estrella vacía rellena (T-98) */
export function GlobalRating({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("flex items-center gap-1.5 text-[13px] font-bold text-ink-soft", className)}>
      <svg width={14} height={14} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
        <path d={STAR} className="fill-star-empty" />
      </svg>
      {formatNota(value)} mundial
    </span>
  );
}
