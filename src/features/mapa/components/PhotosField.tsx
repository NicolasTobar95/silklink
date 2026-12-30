import { useId, useRef, useState, type DragEvent } from "react";
import { ImagePlus, Plus, RotateCw, X } from "lucide-react";
import { MAX_FOTOS } from "@shared/schemas/mapa";
import { cn } from "@/lib/cn";
import { ACCEPT, type Preparada } from "../fotos";

// Fotos del formulario C4: fila desplazable con "Agregar" y miniaturas de 92 px (móvil) o zona de arrastre
// (escritorio). Cada foto nueva pasa por "Achicando…", espera a guardar, sube con barra royal y, si falla,
// muestra "No se pudo subir" con "Reintentar".

export type PhotoSlot =
  | { kind: "existing"; id: string; thumbUrl: string | null; removed: boolean }
  | {
      kind: "new";
      localId: string;
      preview: string;
      status: "achicando" | "lista" | "subiendo" | "error" | "invalida";
      progress: number;
      foto?: Preparada;
      problem?: string;
    };

/** Fotos que contarán en el recuerdo (R-MR-13) */
export const countPhotos = (slots: PhotoSlot[]) =>
  slots.filter((s) => (s.kind === "existing" ? !s.removed : s.status !== "invalida")).length;

type Props = {
  slots: PhotoSlot[];
  desktop: boolean;
  busy: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (slot: PhotoSlot) => void;
  onRetry: (localId: string) => void;
};

export function PhotosField({ slots, desktop, busy, onAdd, onRemove, onRetry }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [over, setOver] = useState(false);
  const n = countPhotos(slots);
  const full = n >= MAX_FOTOS;
  const visible = slots.filter((s) => s.kind === "new" || !s.removed);

  const pick = () => input.current?.click();
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const files = [...e.dataTransfer.files].filter((f) => ACCEPT.split(",").includes(f.type));
    if (files.length > 0 && !full && !busy) onAdd(files);
  };

  const fileInput = (
    <input
      ref={input}
      id={id}
      type="file"
      accept={ACCEPT}
      multiple
      className="sr-only"
      tabIndex={-1}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = "";
        if (files.length > 0) onAdd(files);
      }}
    />
  );

  const thumbs = visible.map((s) => <Thumb key={s.kind === "new" ? s.localId : s.id} slot={s} busy={busy} onRemove={() => onRemove(s)} onRetry={onRetry} />);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-extrabold">Fotos</span>
        <span className="text-[13px] font-bold text-ink-soft">
          {n} de {MAX_FOTOS}
        </span>
      </div>
      {fileInput}
      {desktop ? (
        <>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
            className={cn(
              "flex flex-col items-center justify-center gap-2 rounded-[22px] border-2 border-dashed px-4 py-5 text-center",
              over ? "border-royal bg-tint" : "border-lilac bg-sky",
            )}
          >
            <ImagePlus size={28} strokeWidth={2.2} aria-hidden="true" className="text-royal" />
            <span className="text-[15px] font-bold text-navy-2">Arrastra fotos aquí</span>
            <button
              type="button"
              onClick={pick}
              disabled={full || busy}
              className="min-h-11 cursor-pointer rounded-full px-4 text-[15px] font-extrabold text-royal disabled:cursor-default disabled:text-ink-soft"
            >
              Elegir fotos
            </button>
          </div>
          {thumbs.length > 0 && <ul className="m-0 grid list-none grid-cols-4 gap-2.5 p-0">{thumbs}</ul>}
        </>
      ) : (
        <ul className="-mx-3.5 m-0 flex list-none gap-2.5 overflow-x-auto px-3.5 pt-1 pb-2">
          <li className="shrink-0">
            <button
              type="button"
              onClick={pick}
              disabled={full || busy}
              className="flex size-[92px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[20px] border-2 border-dashed border-royal bg-surface text-[14px] font-extrabold text-royal disabled:cursor-default disabled:border-lilac disabled:text-ink-soft"
            >
              <Plus size={22} strokeWidth={3} aria-hidden="true" />
              Agregar
            </button>
          </li>
          {thumbs}
        </ul>
      )}
    </div>
  );
}

function Thumb({ slot, busy, onRemove, onRetry }: { slot: PhotoSlot; busy: boolean; onRemove: () => void; onRetry: (localId: string) => void }) {
  const src = (slot.kind === "existing" ? slot.thumbUrl : slot.preview) ?? undefined;
  const status = slot.kind === "new" ? slot.status : null;
  return (
    <li className="relative size-[92px] shrink-0 overflow-hidden rounded-[20px] bg-lilac">
      <img src={src} alt="" className={cn("size-full object-cover", (status === "achicando" || status === "error" || status === "invalida") && "opacity-40")} />
      {status === "achicando" && <span className="absolute inset-x-0 bottom-2 text-center text-[12px] font-extrabold text-navy">Achicando…</span>}
      {status === "subiendo" && slot.kind === "new" && (
        <span aria-hidden="true" className="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-surface">
          <span className="block h-full rounded-full bg-royal transition-[width]" style={{ width: `${Math.round(slot.progress * 100)}%` }} />
        </span>
      )}
      {status === "error" && slot.kind === "new" && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 p-1 text-center">
          <span className="text-[11px] leading-tight font-extrabold text-coral-dark">No se pudo subir</span>
          <button
            type="button"
            onClick={() => onRetry(slot.localId)}
            disabled={busy}
            className="flex min-h-9 cursor-pointer items-center gap-1 rounded-full bg-surface px-2.5 text-[12px] font-extrabold text-royal"
          >
            <RotateCw size={12} strokeWidth={3} aria-hidden="true" />
            Reintentar
          </button>
        </span>
      )}
      {status === "invalida" && slot.kind === "new" && (
        <span className="absolute inset-0 flex items-center justify-center p-1.5 text-center text-[11px] leading-tight font-extrabold text-coral-dark">
          {slot.problem}
        </span>
      )}
      {status !== "subiendo" && (
        <button
          type="button"
          aria-label="Quitar foto"
          onClick={onRemove}
          disabled={busy}
          // Área táctil de 44 px con el círculo visible de 28
          className="absolute top-0 right-0 flex size-11 cursor-pointer items-start justify-end p-1 text-navy"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-surface shadow-float">
            <X size={15} strokeWidth={3} aria-hidden="true" />
          </span>
        </button>
      )}
    </li>
  );
}
