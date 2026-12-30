import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { TAG_MAX } from "@shared/schemas/catalogo";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/TextField";
import { cn } from "@/lib/cn";
import { useAddTag, useRemoveTag } from "../mutations";
import type { GroupItem } from "../queries";

// Etiquetas del grupo en los items de la lista (T-93, R-CA-31..33): texto libre ("SOLOS", "Remote Play"…),
// las ve y las edita cualquier integrante. Se distinguen de los géneros por el fondo blue-tint y el "#".

const chip = "inline-flex shrink-0 items-center rounded-full bg-blue-tint font-bold whitespace-nowrap text-navy";

/** Las etiquetas de un item; `max` corta la lista y agrega "+N" */
export function EtiquetaChips({ tags, max, className }: { tags: GroupItem["tags"]; max?: number; className?: string }) {
  if (!tags.length) return null;
  const visibles = max === undefined ? tags : tags.slice(0, max);
  const resto = tags.length - visibles.length;
  return (
    <ul aria-label="Etiquetas" className={cn("m-0 flex list-none flex-wrap gap-1.5 p-0", className)}>
      {visibles.map((t) => (
        <li key={t.id} className="flex min-w-0 max-w-full">
          {/* En columnas angostas una etiqueta larga se corta con "…" en vez de salirse de la tarjeta */}
          <span title={t.label} className="block h-6 max-w-full truncate rounded-full bg-blue-tint px-2.5 text-xs leading-6 font-bold text-navy">
            # {t.label}
          </span>
        </li>
      ))}
      {resto > 0 && (
        <li className="flex">
          <span className={cn(chip, "h-6 px-2.5 text-xs")} aria-label={`y ${resto} más`}>
            +{resto}
          </span>
        </li>
      )}
    </ul>
  );
}

type EditarProps = {
  groupId: string;
  entry: GroupItem | null;
  /** Etiquetas usadas en otros items del grupo, para ponerlas con un toque */
  sugerencias: string[];
  onClose: () => void;
};

/** Diálogo "Etiquetas": quitar las actuales, escribir una nueva o tocar una sugerencia */
export function EditarEtiquetas({ groupId, entry, sugerencias, onClose }: EditarProps) {
  const add = useAddTag(groupId);
  const remove = useRemoveTag(groupId);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string>();
  const tags = entry?.tags ?? [];
  const tiene = new Set(tags.map((t) => t.label.toLowerCase()));
  const ofrecer = sugerencias.filter((s) => !tiene.has(s.toLowerCase())).slice(0, 12);

  function agregar(label: string) {
    if (!entry) return;
    add.mutate({ groupItemId: entry.id, label });
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const label = texto.trim();
    if (!label) return setError("Escribe la etiqueta.");
    setError(undefined);
    setTexto("");
    agregar(label);
  }

  return (
    <Dialog
      open={entry !== null}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title="Etiquetas"
      description={entry ? `Las ven todos en este grupo. ${entry.item.title}` : undefined}
      width="sm"
    >
      <div className="flex flex-col gap-5">
        {tags.length ? (
          <ul aria-label="Etiquetas de este item" className="m-0 flex list-none flex-wrap gap-2 p-0">
            {tags.map((t) => (
              <li key={t.id} className="flex">
                <span className={cn(chip, "h-9 gap-1 pr-0.5 pl-3 text-sm")}>
                  # {t.label}
                  <button
                    type="button"
                    aria-label={`Quitar ${t.label}`}
                    onClick={() => remove.mutate(t.id)}
                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full hover:bg-white/60"
                  >
                    <X size={16} strokeWidth={2.4} aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-[15px] font-semibold text-ink-soft">Todavía no tiene etiquetas.</span>
        )}

        <form onSubmit={enviar} noValidate className="flex items-end gap-2">
          <TextField
            label="Nueva etiqueta"
            placeholder="Por ejemplo, SOLOS"
            maxLength={TAG_MAX}
            onSurface
            value={texto}
            error={error}
            onChange={(e) => setTexto(e.target.value)}
            className="min-w-0 flex-1"
          />
          <Button type="submit" size="md" icon={<Plus size={18} strokeWidth={2.6} aria-hidden="true" />}>
            Agregar
          </Button>
        </form>

        {ofrecer.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-extrabold text-navy-2">Usadas en este grupo</span>
            <div className="flex flex-wrap gap-2">
              {ofrecer.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => agregar(s)}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-chip bg-sky px-3 text-sm font-extrabold text-navy"
                >
                  <Plus size={15} strokeWidth={2.6} aria-hidden="true" />
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** Etiquetas distintas de una lista (sin repetir mayúsculas), por nombre */
export function etiquetasDe(items: { tags: GroupItem["tags"] }[]): string[] {
  const porClave = new Map<string, string>();
  for (const i of items) for (const t of i.tags) if (!porClave.has(t.label.toLowerCase())) porClave.set(t.label.toLowerCase(), t.label);
  return [...porClave.values()].sort((a, b) => a.localeCompare(b, "es"));
}
