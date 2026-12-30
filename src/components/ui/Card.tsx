import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

// sistema-visual.md §7.11: sin bordes; blanca con sombra, o pastel sin sombra para avisos y secciones destacadas
export type CardTone = "surface" | "pink" | "cream" | "mint";

const tones: Record<CardTone, string> = {
  surface: "bg-surface shadow-card",
  pink: "bg-pink",
  cream: "bg-cream",
  mint: "bg-mint",
};

type Props = HTMLAttributes<HTMLDivElement> & { tone?: CardTone; padding?: "sm" | "md" | "lg" };

export function Card({ tone = "surface", padding = "md", className, ...rest }: Props) {
  return (
    <div
      className={cn(
        "rounded-card",
        tones[tone],
        padding === "sm" ? "p-2.5" : padding === "md" ? "p-4" : "p-[22px]",
        className,
      )}
      {...rest}
    />
  );
}
