import { useEffect, useRef, useState, type PointerEvent } from "react";
import * as RDialog from "@radix-ui/react-dialog";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { ChevronLeft, ChevronRight, ImageUp, MoreHorizontal, Trash2, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useSignedPhotos } from "../fotos";
import type { Photo } from "../queries";

// C5 · Visor de fotos: pantalla completa navy al 95 %, foto con object-fit contain, contador "2 / 4", cerrar
// blanco, flechas en escritorio, deslizar en móvil y pellizcar para acercar (zoom nativo del navegador).
// La versión completa se firma al abrir (R-MR-17); mientras llega se ve la miniatura.

type Props = {
  groupId: string;
  photos: Photo[];
  start: number;
  onClose: () => void;
  onCover: (photoId: string) => void;
  onTrash: (photoId: string) => void;
};

const SWIPE_PX = 50;

export function PhotoViewer({ groupId, photos, start, onClose, onCover, onTrash }: Props) {
  const [i, setI] = useState(start);
  const full = useSignedPhotos(groupId, photos.map((p) => p.id), "full");
  const down = useRef<{ x: number; y: number } | null>(null);
  const index = Math.min(i, photos.length - 1);
  const photo = photos[index];
  // La anterior y la siguiente se descargan de antemano: al deslizar ya están (T-54)
  const prev = photos[index - 1]?.id;
  const next = photos[index + 1]?.id;
  useEffect(() => {
    for (const id of [prev, next]) {
      const url = id && full.data?.[id];
      if (url) new Image().src = url;
    }
  }, [prev, next, full.data]);
  if (!photo) return null;

  const go = (d: number) => setI((n) => Math.max(0, Math.min(photos.length - 1, n + d)));
  const onPointerDown = (e: PointerEvent) => {
    down.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent) => {
    const start = down.current;
    down.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(e.clientY - start.y)) go(dx < 0 ? 1 : -1);
  };

  const icon = "flex size-12 cursor-pointer items-center justify-center rounded-full text-white hover:bg-white/15 disabled:cursor-default disabled:opacity-30";

  return (
    <RDialog.Root open onOpenChange={(o) => !o && onClose()}>
      <RDialog.Portal>
        <RDialog.Content
          aria-describedby={undefined}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") go(-1);
            if (e.key === "ArrowRight") go(1);
          }}
          className="fixed inset-0 z-[60] flex flex-col bg-navy/95 outline-none"
        >
          <RDialog.Title className="sr-only">Fotos del recuerdo</RDialog.Title>
          <header className="flex items-center justify-between gap-2 px-3 pt-[calc(12px+env(safe-area-inset-top))]">
            <Menu.Root>
              <Menu.Trigger aria-label="Más acciones de la foto" className={icon}>
                <MoreHorizontal size={24} strokeWidth={2.6} aria-hidden="true" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content align="start" sideOffset={6} className="z-[70] min-w-52 rounded-input bg-surface p-1.5 shadow-dialog">
                  <Menu.Item
                    disabled={index === 0}
                    onSelect={() => {
                      onCover(photo.id);
                      setI(0);
                    }}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 text-base font-bold text-navy outline-none data-disabled:cursor-default data-disabled:text-ink-soft data-highlighted:bg-sky"
                  >
                    <ImageUp size={18} strokeWidth={2.4} aria-hidden="true" />
                    Hacer portada
                  </Menu.Item>
                  <Menu.Item
                    onSelect={() => {
                      onTrash(photo.id);
                      if (photos.length === 1) onClose();
                      else setI(Math.max(0, index - (index === photos.length - 1 ? 1 : 0)));
                    }}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 text-base font-bold text-coral-dark outline-none data-highlighted:bg-sky"
                  >
                    <Trash2 size={18} strokeWidth={2.4} aria-hidden="true" />
                    Enviar a la papelera
                  </Menu.Item>
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
            <span aria-live="polite" className="font-display text-lg font-semibold text-white">
              {index + 1} / {photos.length}
            </span>
            <RDialog.Close aria-label="Cerrar visor" className={icon}>
              <X size={26} strokeWidth={2.6} aria-hidden="true" />
            </RDialog.Close>
          </header>
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
            <img
              key={photo.id}
              src={full.data?.[photo.id] ?? photo.thumbUrl ?? undefined}
              alt={`Foto ${index + 1} de ${photos.length}`}
              draggable={false}
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              className="max-h-full max-w-full touch-pinch-zoom object-contain select-none"
            />
            <button type="button" aria-label="Foto anterior" disabled={index === 0} onClick={() => go(-1)} className={cn(icon, "absolute top-1/2 left-4 hidden -translate-y-1/2 lg:flex")}>
              <ChevronLeft size={30} strokeWidth={2.6} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Foto siguiente"
              disabled={index === photos.length - 1}
              onClick={() => go(1)}
              className={cn(icon, "absolute top-1/2 right-4 hidden -translate-y-1/2 lg:flex")}
            >
              <ChevronRight size={30} strokeWidth={2.6} aria-hidden="true" />
            </button>
          </div>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
