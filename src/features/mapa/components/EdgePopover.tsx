import { useEffect, useRef, useState } from "react";
import { Pencil, Scissors } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";

// Tocar un hilo (tarea 2.5): su etiqueta, "Editar etiqueta" y "Cortar hilo" (borrado suave, R-MR-09).
// Se ubica donde se tocó, dentro del lienzo. Escape o tocar fuera lo cierra.

type Props = {
  x: number;
  y: number;
  label: string | null;
  onClose: () => void;
  onSaveLabel: (label: string | null) => void;
  onCut: () => void;
};

export function EdgePopover({ x, y, label, onClose, onSaveLabel, onCut }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(label ?? "");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => {
      if (ref.current && e.target instanceof Node && !ref.current.contains(e.target)) onClose();
    };
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", onDown, true);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Hilo"
      className="nopan nodrag absolute z-20 flex w-64 -translate-x-1/2 flex-col gap-2 rounded-card bg-surface p-3 shadow-dialog"
      style={{ left: x, top: y + 12 }}
    >
      {editing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onSaveLabel(text.trim() || null);
          }}
        >
          <TextField label="¿Qué los une? (opcional)" value={text} maxLength={40} onChange={(e) => setText(e.target.value)} onSurface autoFocus />
          <Button type="submit" size="sm">
            Guardar
          </Button>
        </form>
      ) : (
        <>
          {label && <p className="m-0 px-1 font-accent text-[17px] text-coral-dark italic">{label}</p>}
          <button type="button" onClick={() => setEditing(true)} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[14px] px-3 text-left text-base font-bold text-navy hover:bg-sky">
            <Pencil size={18} strokeWidth={2.4} aria-hidden="true" />
            Editar etiqueta
          </button>
          <button type="button" onClick={onCut} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[14px] px-3 text-left text-base font-bold text-coral-dark hover:bg-sky">
            <Scissors size={18} strokeWidth={2.4} aria-hidden="true" />
            Cortar hilo
          </button>
        </>
      )}
    </div>
  );
}
