import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Seda, type SedaArte, type SedaPose } from "./Seda";

// sistema-visual.md §7.19: nunca más de un estado vacío por pantalla
type Props = {
  pose: SedaPose | SedaArte;
  /** Ancho de Seda; las escenas con fondo se ven mejor más grandes */
  size?: number;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  tone?: "pink" | "cream" | "surface";
  className?: string;
};

export function EmptyState({ pose, size = 120, title, children, action, tone = "pink", className }: Props) {
  return (
    <section
      className={cn(
        "flex flex-col items-center gap-3 rounded-card px-6 py-7 text-center",
        tone === "pink" ? "bg-pink" : tone === "cream" ? "bg-cream" : "bg-surface shadow-card",
        className,
      )}
    >
      <Seda pose={pose} size={size} />
      <h2 className="m-0 font-display text-[19px] leading-tight font-semibold text-navy">{title}</h2>
      {children && <p className="m-0 max-w-sm text-base leading-[1.55] text-navy-2">{children}</p>}
      {action && <div className="pt-1">{action}</div>}
    </section>
  );
}
