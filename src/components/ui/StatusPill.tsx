import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// sistema-visual.md §7.6. El texto ("Viendo", "Jugado"…) lo decide statusLabel() del catálogo (Fase 3).
export type PillTone = "pending" | "in_progress" | "done" | "none";

const tones: Record<PillTone, string> = {
  pending: "bg-blue-tint text-navy",
  in_progress: "bg-cream text-amber-dark",
  done: "bg-mint text-success",
  none: "bg-tint text-navy-2",
};

/** Para una píldora que además es botón (menú de estado del catálogo) */
export const statusPillClass = (tone: PillTone) => cn("inline-flex h-10 items-center rounded-[20px] px-4 text-[15px] font-extrabold", tones[tone]);

/** `sm`: la píldora chica de las tarjetas de la biblioteca y de "En tus grupos" (12–13 px) */
const small = (tone: PillTone) => cn("inline-flex items-center rounded-[12px] px-2.5 py-1 text-xs font-extrabold", tones[tone]);

export function StatusPill({ tone, size = "md", children, className }: { tone: PillTone; size?: "md" | "sm"; children: ReactNode; className?: string }) {
  return (
    <span className={cn(size === "sm" ? small(tone) : statusPillClass(tone), className)}>
      {children}
    </span>
  );
}
