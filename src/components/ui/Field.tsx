import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/cn";

// Piezas compartidas por TextField, TextArea y Select (sistema-visual.md §7.3)

export function FieldLabel({ htmlFor, hidden, optional, children, id }: {
  htmlFor?: string; hidden?: boolean; optional?: boolean; children: ReactNode; id?: string;
}) {
  return (
    <label htmlFor={htmlFor} id={id} className={cn("text-[15px] leading-tight font-extrabold text-navy", hidden && "sr-only")}>
      {children}
      {optional && <span className="font-semibold text-ink-soft"> (opcional)</span>}
    </label>
  );
}

export function FieldError({ id, children }: { id?: string; children?: string }) {
  if (!children) return null;
  return (
    <p id={id} className="flex items-center gap-1.5 text-sm font-bold text-coral-dark">
      <CircleAlert size={16} strokeWidth={2.4} aria-hidden="true" />
      {children}
    </p>
  );
}
