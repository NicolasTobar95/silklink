import type { ItemStatus, MediaType } from "@shared/enums";
import { cn } from "@/lib/cn";
import { SECTIONS, sectionTitle } from "../estados";

// Pestañas de estado de la lista del grupo y de Mi biblioteca (T-68): "Todos" y una por estado, en el orden de
// las secciones (en curso → pendiente → terminado). Con conteo si se conoce.

type Props = {
  tipo: MediaType;
  value: ItemStatus | null;
  onChange: (status: ItemStatus | null) => void;
  counts?: { total: number; byStatus: Record<ItemStatus, number> };
  className?: string;
};

export function EstadoTabs({ tipo, value, onChange, counts, className }: Props) {
  const tabs: { status: ItemStatus | null; label: string; count?: number }[] = [
    { status: null, label: "Todos", count: counts?.total },
    ...SECTIONS.map((s) => ({ status: s, label: sectionTitle(s, tipo), count: counts?.byStatus[s] })),
  ];
  return (
    <div role="group" aria-label="Estado" className={cn("-mx-3.5 flex gap-1.5 overflow-x-auto px-3.5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0", className)}>
      {tabs.map((t) => {
        const on = t.status === value;
        return (
          <button
            key={t.status ?? "todos"}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(t.status)}
            className={cn("flex h-11 shrink-0 cursor-pointer items-center gap-1 rounded-chip px-3 text-sm font-extrabold lg:gap-1.5 lg:px-4 lg:text-[15px]", on ? "bg-navy text-white" : "bg-surface text-navy")}
          >
            {t.label}
            {t.count !== undefined && <span className={cn("text-[13px] font-bold", on ? "text-white" : "text-ink-soft")}>{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Conteo por estado para las pestañas */
export function contarEstados(items: { status: ItemStatus | null }[]): { total: number; byStatus: Record<ItemStatus, number> } {
  const byStatus: Record<ItemStatus, number> = { pending: 0, in_progress: 0, done: 0 };
  for (const i of items) if (i.status) byStatus[i.status] += 1;
  return { total: items.length, byStatus };
}
