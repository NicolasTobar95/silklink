import { useId, useState } from "react";
import { Check, Search } from "lucide-react";
import type { GroupDetail } from "@shared/api";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import { SIN_FILTROS, type Filtros } from "../filtros";

// C7 · Filtrar recuerdos (pantallas.md): Quién, Cuándo (desde / hasta, por mes) y Peli o juego. Se edita un
// borrador y "Ver {n} recuerdos" lo aplica; el texto del buscador se conserva.

type Props = {
  value: Filtros;
  members: GroupDetail["members"];
  items: { id: string; title: string }[];
  /** Cuántos recuerdos cumplirían con estos filtros */
  contar: (f: Filtros) => number;
  desktop: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (f: Filtros) => void;
};

export function FiltrosSheet({ value, members, items, contar, desktop, onOpenChange, onApply }: Props) {
  const [f, setF] = useState(value);
  const [buscar, setBuscar] = useState("");
  const id = useId();
  const n = contar(f);
  const toggle = (userId: string) => setF((p) => ({ ...p, quien: p.quien.includes(userId) ? p.quien.filter((u) => u !== userId) : [...p.quien, userId] }));
  const q = buscar.trim().toLocaleLowerCase("es");
  const visibles = q ? items.filter((i) => i.title.toLocaleLowerCase("es").includes(q)) : items;

  const cuerpo = (
    <div className="flex flex-col gap-5">
      <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
        <legend className="mb-2.5 p-0 font-display text-lg font-semibold">Quién</legend>
        <div className="flex flex-wrap gap-2.5">
          {members.map((m, i) => {
            const on = f.quien.includes(m.userId);
            return (
              <button
                key={m.userId}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(m.userId)}
                className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-full py-1 pr-4 pl-1 text-[15px] font-extrabold", on ? "bg-navy text-white" : "bg-sky text-navy")}
              >
                <span aria-hidden="true" className="relative flex">
                  <Avatar name={m.displayName} colorIndex={i} src={m.avatarUrl} size={36} deactivated={m.deactivated} />
                  {on && (
                    <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-mint text-success">
                      <Check size={13} strokeWidth={3.2} />
                    </span>
                  )}
                </span>
                {m.displayName}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col border-0 p-0">
        <legend className="mb-2.5 p-0 font-display text-lg font-semibold">Cuándo</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-extrabold">
            Desde
            <input
              type="month"
              value={f.desde ?? ""}
              max={f.hasta ?? undefined}
              onChange={(e) => setF((p) => ({ ...p, desde: e.target.value || null }))}
              className="h-12 min-w-0 rounded-input border-2 border-transparent bg-sky px-3 text-base font-semibold text-navy outline-none focus:border-royal"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-extrabold">
            Hasta
            <input
              type="month"
              value={f.hasta ?? ""}
              min={f.desde ?? undefined}
              onChange={(e) => setF((p) => ({ ...p, hasta: e.target.value || null }))}
              className="h-12 min-w-0 rounded-input border-2 border-transparent bg-sky px-3 text-base font-semibold text-navy outline-none focus:border-royal"
            />
          </label>
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
        <legend className="mb-2.5 p-0 font-display text-lg font-semibold">Peli o juego</legend>
        {items.length === 0 ? (
          <p className="m-0 text-[15px] text-ink-soft">Todavía no hay recuerdos unidos a algo de la lista.</p>
        ) : (
          <>
            <label className="flex h-12 items-center gap-2.5 rounded-full bg-sky px-4 focus-within:outline-2 focus-within:outline-royal">
              <Search size={18} strokeWidth={2.6} className="shrink-0 text-ink-soft" aria-hidden="true" />
              <span className="sr-only">Buscar en la lista del grupo</span>
              <input
                type="search"
                value={buscar}
                onChange={(e) => setBuscar(e.target.value)}
                placeholder="Buscar en la lista del grupo"
                className="min-w-0 flex-1 bg-transparent text-base font-semibold text-navy outline-none placeholder:text-ink-soft"
              />
            </label>
            <div role="radiogroup" aria-labelledby={`${id}-item`} className="flex max-h-48 flex-col gap-1 overflow-y-auto">
              <span id={`${id}-item`} className="sr-only">
                Peli o juego
              </span>
              {visibles.map((i) => {
                const on = f.item === i.id;
                return (
                  <button
                    key={i.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setF((p) => ({ ...p, item: on ? null : i.id }))}
                    className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-[18px] px-3.5 text-left text-[15px] font-bold", on ? "bg-navy text-white" : "text-navy hover:bg-sky")}
                  >
                    {i.title}
                    {on && <Check size={18} strokeWidth={3} aria-hidden="true" />}
                  </button>
                );
              })}
              {visibles.length === 0 && <p className="m-0 px-1 text-[15px] text-ink-soft">No encontramos “{buscar.trim()}”.</p>}
            </div>
          </>
        )}
      </fieldset>
    </div>
  );

  const pie = (
    <>
      <Button variant="secondary" onClick={() => setF({ ...SIN_FILTROS, q: f.q })}>
        Limpiar
      </Button>
      <Button onClick={() => onApply(f)}>{n === 1 ? "Ver 1 recuerdo" : `Ver ${n} recuerdos`}</Button>
    </>
  );

  if (desktop) {
    return (
      <Dialog open onOpenChange={onOpenChange} title="Filtrar recuerdos" width="sm" footer={pie}>
        {cuerpo}
      </Dialog>
    );
  }
  return (
    <Sheet open onOpenChange={onOpenChange} title="Filtrar recuerdos">
      {cuerpo}
      <div className="sticky bottom-0 mt-5 grid grid-cols-2 gap-3 bg-surface pt-2">{pie}</div>
    </Sheet>
  );
}
