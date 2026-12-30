import { useId, useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

// sistema-visual.md §7.4
// role "tablist" cuando cambia de vista; "radiogroup" cuando es un valor de formulario.
export type Segment<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label: string;
  segments: Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  role?: "tablist" | "radiogroup";
  /** Sobre una tarjeta blanca la pista va en sky y el activo en blanco */
  onSurface?: boolean;
  className?: string;
};

export function SegmentedControl<T extends string>({ label, segments, value, onChange, role = "radiogroup", onSurface, className }: Props<T>) {
  const id = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const index = Math.max(0, segments.findIndex((s) => s.value === value));

  // Flechas mueven la selección (patrón ARIA de radiogroup y tablist)
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? segments.length - 1 : (index + delta + segments.length) % segments.length;
    const seg = segments[next];
    if (!seg) return;
    onChange(seg.value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role={role}
      aria-label={label}
      className={cn("inline-flex gap-1 rounded-[26px] p-[5px]", onSurface ? "bg-sky" : "bg-surface", className)}
    >
      {segments.map((s, i) => {
        const active = s.value === value;
        return (
          <button
            key={s.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${id}-${s.value}`}
            type="button"
            role={role === "tablist" ? "tab" : "radio"}
            aria-selected={role === "tablist" ? active : undefined}
            aria-checked={role === "radiogroup" ? active : undefined}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(s.value)}
            onKeyDown={onKeyDown}
            className={cn(
              "h-11 min-w-11 flex-1 rounded-full px-4 text-[15px] whitespace-nowrap cursor-pointer",
              "transition-colors duration-(--duration-fast)",
              active
                ? cn("font-extrabold text-navy", onSurface ? "bg-surface shadow-card" : "bg-pink")
                : "font-semibold text-ink-soft",
            )}
          >
            {s.label}
          </button>
        );
      })}
    </div>
  );
}
