import type { ReactNode } from "react";
import * as Popover from "@radix-ui/react-popover";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatNota } from "@/lib/notas";
import { JUNTOS_OPCIONES, SIN_FILTROS, cuantosFiltros, type Filtros } from "../filtros";
import type { Genero } from "../generos";
import { GeneroChip } from "./GeneroChips";

// Botón "Filtros" con su panel (T-70). En la biblioteca solo género y mi nota; en el grupo además el promedio del
// grupo y las etiquetas. "Agregado por" (`?por=`) no está aquí: va a la vista junto al panel (T-95), así que ni
// se cuenta en el botón ni lo borra "Limpiar".

type Props = {
  filtros: Filtros;
  onChange: (f: Filtros) => void;
  generos: Genero[];
  /** Solo en el grupo: ofrece "Promedio del grupo" y "Etiquetas" */
  enGrupo?: boolean;
  /** Etiquetas del grupo presentes en la lista (R-CA-33) */
  etiquetas?: string[];
};

export function FiltrosLista({ filtros, onChange, generos, enGrupo = false, etiquetas = [] }: Props) {
  const n = cuantosFiltros({ ...filtros, por: null });
  const set = (cambios: Partial<Filtros>) => onChange({ ...filtros, ...cambios });

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={n ? `Filtros (${n} activos)` : "Filtros"}
        className={cn(
          "flex h-11 shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-chip px-3.5 text-sm font-extrabold lg:text-[15px]",
          n ? "bg-navy text-white" : "bg-surface text-navy",
        )}
      >
        <SlidersHorizontal size={17} strokeWidth={2.6} aria-hidden="true" />
        Filtros
        {n > 0 && <span className="flex size-5 items-center justify-center rounded-full bg-mustard text-xs text-navy">{n}</span>}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-40 flex max-h-[min(560px,var(--radix-popover-content-available-height))] w-[min(360px,calc(100vw-24px))] flex-col gap-4 overflow-y-auto rounded-card bg-surface px-[18px] py-4 shadow-dialog outline-none"
        >
          <div className="flex items-baseline justify-between">
            <span className="font-display text-[19px] font-semibold text-navy">Filtros</span>
            {n > 0 && (
              <button type="button" onClick={() => onChange({ ...SIN_FILTROS, por: filtros.por })} className="h-9 cursor-pointer bg-transparent px-1 text-sm font-extrabold text-royal">
                Limpiar
              </button>
            )}
          </div>

          <Seccion titulo="Género">
            {generos.length ? (
              <div className="flex flex-wrap gap-1.5">
                {generos.map((g) => {
                  const on = filtros.generos.includes(g.key);
                  return (
                    <button
                      key={g.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ generos: on ? filtros.generos.filter((k) => k !== g.key) : [...filtros.generos, g.key] })}
                      className={cn("flex min-h-9 cursor-pointer items-center rounded-full bg-transparent p-0.5", on && "shadow-[0_0_0_3px_var(--color-royal)]")}
                    >
                      <GeneroChip genero={g} size="md" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="text-sm font-semibold text-ink-soft">Nada con género en esta lista.</span>
            )}
          </Seccion>

          <Seccion titulo="Mi nota">
            <Opciones
              value={filtros.mia}
              onChange={(mia) => set({ mia })}
              options={[
                { value: null, label: "Todas" },
                { value: "si", label: enGrupo ? "Evaluadas por mí" : "Evaluadas" },
                { value: "no", label: enGrupo ? "Sin evaluar por mí" : "Sin evaluar" },
              ]}
            />
          </Seccion>

          {enGrupo && (
            <>
              <Seccion titulo="Promedio del grupo">
                <Opciones
                  value={filtros.juntos}
                  onChange={(juntos) => set({ juntos })}
                  options={[{ value: null, label: "Cualquiera" }, ...JUNTOS_OPCIONES.map((v) => ({ value: v, label: `${formatNota(v)}+ ★`, aria: `${formatNota(v)} estrellas o más` }))]}
                />
              </Seccion>
              {etiquetas.length > 0 && (
                <Seccion titulo="Etiquetas">
                  <div className="flex flex-wrap gap-1.5">
                    {etiquetas.map((e) => {
                      const key = e.toLowerCase();
                      const on = filtros.etiquetas.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={on}
                          onClick={() => set({ etiquetas: on ? filtros.etiquetas.filter((k) => k !== key) : [...filtros.etiquetas, key] })}
                          className={cn("h-10 cursor-pointer rounded-chip px-3.5 text-sm font-extrabold", on ? "bg-navy text-white" : "bg-blue-tint text-navy")}
                        >
                          # {e}
                        </button>
                      );
                    })}
                  </div>
                </Seccion>
              )}
            </>
          )}

          <Popover.Close className="h-11 cursor-pointer rounded-chip bg-mustard text-[15px] font-extrabold text-navy">Listo</Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-2 p-0 text-sm font-extrabold text-navy-2">{titulo}</legend>
      {children}
    </fieldset>
  );
}

function Opciones<T extends string | number | null>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; aria?: string }[];
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            aria-label={o.aria}
            onClick={() => onChange(o.value)}
            className={cn("h-10 cursor-pointer rounded-chip px-3.5 text-sm font-extrabold", on ? "bg-navy text-white" : "bg-sky text-navy")}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
