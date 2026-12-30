import type { ReactNode } from "react";
import { MapPin, Plus, X } from "lucide-react";
import { cn } from "@/lib/cn";

// sistema-visual.md §7.5
type Kind = "place" | "item";

const base = "inline-flex h-9 items-center gap-1.5 rounded-chip text-sm font-extrabold text-navy";

type ChipProps = {
  kind: Kind;
  children: ReactNode;
  /** Ícono del tipo de item (Film, Gamepad2…). Los lugares siempre usan MapPin. */
  icon?: ReactNode;
  /** Si se pasa, el chip muestra un botón de quitar */
  onRemove?: () => void;
  className?: string;
};

export function Chip({ kind, children, icon, onRemove, className }: ChipProps) {
  return (
    <span className={cn(base, kind === "place" ? "bg-blue-tint" : "bg-cream", onRemove ? "pr-0.5 pl-3" : "px-3", className)}>
      <span aria-hidden="true" className="inline-flex">
        {kind === "place" ? <MapPin size={16} strokeWidth={2.4} /> : icon}
      </span>
      <span>{children}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Quitar ${typeof children === "string" ? children : ""}`.trim()}
          className="inline-flex size-8 items-center justify-center rounded-full cursor-pointer hover:bg-white/60"
        >
          <X size={16} strokeWidth={2.4} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

/** "+ Agregar": borde punteado 2 px dash (§1 regla 1, única excepción de borde) */
export function AddChip({ onClick, children = "Agregar" }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(base, "min-h-11 border-2 border-dashed border-dash bg-transparent px-3 cursor-pointer")}
    >
      <Plus size={16} strokeWidth={2.6} aria-hidden="true" />
      {children}
    </button>
  );
}

/** Filtro activo: fondo navy, texto blanco, termina en "×" (ej. "Quién: Vera ×") */
export function FilterChip({ children, onClear }: { children: ReactNode; onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      aria-label={`Quitar filtro ${typeof children === "string" ? children : ""}`.trim()}
      className={cn(base, "min-h-11 bg-navy px-3.5 text-white cursor-pointer")}
    >
      {children}
      <span aria-hidden="true">×</span>
    </button>
  );
}
