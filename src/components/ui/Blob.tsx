import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";

// Manchas decorativas (sistema-visual.md §2): detrás del contenido, sin interacción, máximo 3 por pantalla.
const SHAPES = [
  "58% 42% 50% 50% / 48% 56% 44% 52%",
  "46% 54% 60% 40% / 52% 44% 56% 48%",
  "52% 48% 42% 58% / 58% 46% 54% 42%",
] as const;

type Props = {
  tone: "pink" | "cream" | "lilac" | "mint" | "royal-2";
  shape?: 0 | 1 | 2;
  width: number;
  height: number;
  style?: CSSProperties;
  className?: string;
};

const TONE = { pink: "bg-pink", cream: "bg-cream", lilac: "bg-lilac", mint: "bg-mint", "royal-2": "bg-royal-2" } as const;

export function Blob({ tone, shape = 0, width, height, style, className }: Props) {
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute", TONE[tone], className)}
      style={{ width, height, borderRadius: SHAPES[shape], ...style }}
    />
  );
}
