import { ChevronDown } from "lucide-react";
import type { GroupDetail } from "@shared/api";
import { FilterChip } from "@/components/ui/Chip";
import { cuandoTexto, type Filtros } from "../filtros";

// Chips de filtro de la lista (C2) y del mapa en móvil: inactivo "Quién ▾" abre la hoja C7; activo es navy con
// "×" y quita ese filtro (sistema-visual §7.5).

type Props = {
  value: Filtros;
  members: GroupDetail["members"];
  items: { id: string; title: string }[];
  onOpen: () => void;
  onChange: (f: Filtros) => void;
  /** En el mapa solo se muestran los activos */
  soloActivos?: boolean;
};

export function quienTexto(ids: string[], members: GroupDetail["members"]): string | null {
  if (ids.length === 0) return null;
  const nombres = ids.map((id) => members.find((m) => m.userId === id)?.displayName ?? "Alguien");
  return nombres.length <= 2 ? nombres.join(" y ") : `${nombres.length} personas`;
}

export function FiltroChips({ value, members, items, onOpen, onChange, soloActivos = false }: Props) {
  const quien = quienTexto(value.quien, members);
  const cuando = cuandoTexto(value);
  const item = value.item ? (items.find((i) => i.id === value.item)?.title ?? "Item") : null;
  if (soloActivos && !quien && !cuando && !item) return null;

  const abrir = (label: string) => (
    <button
      type="button"
      onClick={onOpen}
      className="inline-flex h-9 min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-chip bg-surface px-3.5 text-sm font-extrabold text-navy shadow-card"
    >
      {label}
      <ChevronDown size={16} strokeWidth={2.6} aria-hidden="true" />
    </button>
  );

  return (
    <div role="group" aria-label="Filtros" className="-mx-3.5 flex gap-2 overflow-x-auto px-3.5 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
      {quien ? <FilterChip onClear={() => onChange({ ...value, quien: [] })}>{`Quién: ${quien}`}</FilterChip> : !soloActivos && abrir("Quién")}
      {cuando ? <FilterChip onClear={() => onChange({ ...value, desde: null, hasta: null })}>{`Cuándo: ${cuando}`}</FilterChip> : !soloActivos && abrir("Cuándo")}
      {item ? <FilterChip onClear={() => onChange({ ...value, item: null })}>{item}</FilterChip> : !soloActivos && abrir("Peli o juego")}
    </div>
  );
}
