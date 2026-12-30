import { useMemo, type ReactNode } from "react";
import { ChevronRight, Search } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { groupByYear, shortDate, threadsLabel } from "../mapa";
import { sinFotoTono } from "../sinFoto";
import type { MapData } from "../queries";

// C2 · Recuerdos en lista (?vista=lista): la alternativa accesible al lienzo (R-PL-05). El texto y los filtros
// viven en la URL (C7, R-MR-25): aquí los que no cumplen se ocultan.

type Props = {
  data: MapData;
  hrefFor: (memoryId: string) => string;
  query: string;
  onQuery: (q: string) => void;
  /** Ids que cumplen los filtros; null = todos */
  matching: ReadonlySet<string> | null;
  /** Chips de filtro (Quién, Cuándo, Peli o juego) */
  chips: ReactNode;
  /** Quita la búsqueda y los filtros (botón del estado sin resultados) */
  onLimpiar: () => void;
};

export function MemoryList({ data, hrefFor, query, onQuery, matching, chips, onLimpiar }: Props) {
  const years = useMemo(() => groupByYear(matching ? data.memories.filter((m) => matching.has(m.id)) : data.memories), [data.memories, matching]);

  return (
    <div className="flex flex-col gap-2.5">
      <label className="flex h-[52px] items-center gap-2.5 rounded-full bg-surface px-4 shadow-card focus-within:outline-2 focus-within:outline-royal">
        <Search size={20} strokeWidth={2.6} className="shrink-0 text-ink-soft" aria-hidden="true" />
        <span className="sr-only">Buscar recuerdos</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Buscar en títulos y textos"
          className="min-w-0 flex-1 bg-transparent text-base font-semibold text-navy outline-none placeholder:text-ink-soft"
        />
      </label>
      {chips}
      {years.length === 0 && matching !== null && (
        <div role="status">
          <EmptyState
            pose="lupa"
            size={110}
            tone="cream"
            title={query.trim() !== "" ? `No encontramos “${query.trim()}”.` : "Ningún recuerdo cumple estos filtros."}
            action={
              <Button variant="secondary" size="md" onClick={onLimpiar}>
                Limpiar filtros
              </Button>
            }
          />
        </div>
      )}
      {years.map((y) => (
        <section key={y.year} aria-labelledby={`anio-${y.year}`} className="flex flex-col gap-2.5">
          <h2 id={`anio-${y.year}`} className="m-0 mx-1.5 mt-1.5 font-display text-xl font-semibold">
            {y.year}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {y.memories.map((m) => {
              const thumb = data.photosByMemory.get(m.id)?.[0]?.thumbUrl;
              const tono = thumb ? null : sinFotoTono(m.id);
              return (
                <li key={m.id}>
                  <Link
                    to={hrefFor(m.id)}
                    className="flex items-center gap-3.5 rounded-[26px] bg-surface py-2 pr-3.5 pl-2 text-navy no-underline shadow-card"
                  >
                    {thumb ? (
                      <img src={thumb} alt="" loading="lazy" decoding="async" className="size-[68px] shrink-0 rounded-poster object-cover" />
                    ) : (
                      <span aria-hidden="true" className={`flex size-[68px] shrink-0 items-center justify-center rounded-poster ${tono?.bg ?? ""}`}>
                        <img src={tono?.src} alt="" loading="lazy" decoding="async" width={48} height={48} />
                      </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <h3 className="m-0 truncate font-display text-[17px] font-semibold">{m.title}</h3>
                      <span className="text-sm font-semibold text-ink-soft">
                        {shortDate(m)} · {threadsLabel(data.edgeCount.get(m.id) ?? 0)}
                      </span>
                    </span>
                    <ChevronRight size={18} strokeWidth={2.6} className="shrink-0 text-ink-soft" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
