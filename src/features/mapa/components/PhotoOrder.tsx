import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@/lib/cn";
import type { Photo } from "../queries";

// Orden de las fotos en el detalle (R-MR-16): arrastrar una miniatura a otro lugar la mueve ahí; la primera es
// la portada. Con teclado, flechas izquierda y derecha. Tocar sin arrastrar abre el visor.

type Props = { photos: Photo[]; onMove: (photoId: string, position: number) => void; onOpen: (index: number) => void };

const DRAG_PX = 6;

export function PhotoOrder({ photos, onMove, onOpen }: Props) {
  const items = useRef(new Map<string, HTMLElement>());
  const [drag, setDrag] = useState<{ id: string; from: number; over: number; x: number; y: number; moved: boolean } | null>(null);

  /** Lugar más cercano al puntero entre las miniaturas como se ven ahora (la grilla puede tener dos filas) */
  const closest = (x: number, y: number, list: Photo[]) => {
    let best = 0;
    let dist = Infinity;
    list.forEach((p, i) => {
      const r = items.current.get(p.id)?.getBoundingClientRect();
      if (!r) return;
      const d = Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y);
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    return best;
  };

  const order = drag ? reorder(photos, drag.from, drag.over) : photos;

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>, id: string, i: number) => {
    try {
      // Así el arrastre sigue aunque el dedo salga de la miniatura
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Puntero que ya no existe: se arrastra igual sin captura
    }
    setDrag({ id, from: i, over: i, x: e.clientX, y: e.clientY, moved: false });
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > DRAG_PX;
    setDrag({ ...drag, moved, over: moved ? closest(e.clientX, e.clientY, order) : drag.over });
  };
  const onPointerUp = () => {
    if (!drag) return;
    if (!drag.moved) onOpen(drag.from);
    else if (drag.over !== drag.from) onMove(drag.id, drag.over);
    setDrag(null);
  };
  const onKeyDown = (e: KeyboardEvent, id: string, i: number) => {
    const to = e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowRight" ? i + 1 : null;
    if (to === null || to < 0 || to >= photos.length) return;
    e.preventDefault();
    onMove(id, to);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="m-0 font-display text-lg font-semibold">Fotos</h3>
      <ul className="m-0 grid list-none grid-cols-5 gap-2 p-0">
        {order.map((p, i) => (
          <li
            key={p.id}
            ref={(el) => {
              if (el) items.current.set(p.id, el);
              else items.current.delete(p.id);
            }}
          >
            <button
              type="button"
              aria-label={`Foto ${i + 1} de ${photos.length}${i === 0 ? ", portada" : ""}. Arrastra o usa las flechas para cambiar el orden`}
              onPointerDown={(e) => onPointerDown(e, p.id, photos.indexOf(p))}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => onKeyDown(e, p.id, i)}
              className={cn(
                "block aspect-square w-full cursor-grab touch-none overflow-hidden rounded-2xl bg-lilac",
                drag?.moved && drag.id === p.id && "scale-105 cursor-grabbing shadow-float ring-3 ring-royal",
              )}
            >
              <img src={p.thumbUrl ?? undefined} alt="" draggable={false} className="size-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function reorder<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}
