import { Fragment, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import { Link } from "react-router";
import { ArrowLeft, ImagePlus, Images, MoreHorizontal, Pencil, Spline, Trash2, X } from "lucide-react";
import sol from "@/assets/sticker-sol.svg";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Blob } from "@/components/ui/Blob";
import { ConfirmDialog } from "@/features/grupos/components/ConfirmDialog";
import { cn } from "@/lib/cn";
import { formatMemoryDate } from "@/lib/fechas";
import { useMemoryPhotos, useSignedPhotos } from "../fotos";
import { splitLastWord, STICKER_MIN_EDGES } from "../mapa";
import type { MapData, Memory, Photo } from "../queries";
import { LinkChip } from "./LinkChips";
import { PhotoOrder } from "./PhotoOrder";
import { PhotoViewer } from "./PhotoViewer";
import { toDraftLink } from "./draft";

// C3 · Detalle de recuerdo: pantalla completa en móvil (?r=) y panel de 430 px en escritorio.
// "Conectar" abre C6. Si otra persona lo envía a la papelera mientras está abierto, queda a la vista con el
// aviso y "Restaurar" (`removed`), sin acciones de edición. Fotos: carrusel en la polaroid (deslizar o puntos),
// tocar abre el visor C5, y "Fotos" permite ordenarlas arrastrando (R-MR-16).

type Props = {
  groupId: string;
  memory: Memory;
  data: MapData;
  /** Nombre por userId (integrantes activos) */
  nameOf: (userId: string | null) => string;
  desktop: boolean;
  onClose: () => void;
  onEdit: () => void;
  onConnect: () => void;
  onMovePhoto: (photoId: string, position: number) => void;
  onTrashPhoto: (photoId: string) => void;
  onDelete: () => Promise<void>;
  hrefFor: (memoryId: string) => string;
  /** Aviso de papelera con "Restaurar": el recuerdo ya no está activo (C3) */
  removed?: ReactNode;
};

const MESES = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];

/** sistema-visual §7.15: día → mes y día; mes → mes y año corto ('22); año → sin etiqueta */
function DateTag({ memory }: { memory: Memory }) {
  if (memory.happenedPrecision === "year") return null;
  const [y = "", m = "1", d = "1"] = memory.happenedOn.split("-");
  const mes = MESES[Number(m) - 1];
  return (
    <span aria-hidden="true" className="absolute -top-4 -right-3.5 flex w-[58px] rotate-6 flex-col items-center rounded-[18px] bg-surface pt-1.5 pb-2 shadow-float">
      <span className="text-[11px] font-extrabold tracking-[0.08em] text-coral-dark">{mes}</span>
      <span className="font-display text-2xl leading-none font-semibold">{memory.happenedPrecision === "day" ? Number(d) : `'${y.slice(2)}`}</span>
    </span>
  );
}

/** Texto plano con saltos de línea y enlaces detectados (R-MR-01) */
function Linkify({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]])/g);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="break-all text-royal underline">
            {p}
          </a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

const NO_PHOTOS: Photo[] = [];

export function MemoryDetail(props: Props) {
  const { groupId, memory, data, nameOf, desktop, onClose, onEdit, onConnect, onMovePhoto, onTrashPhoto, onDelete, hrefFor, removed } = props;
  const [confirm, setConfirm] = useState(false);
  const photos = useMemoryPhotos(groupId, data.photosByMemory.get(memory.id) ?? NO_PHOTOS);
  // Las firmas de la versión completa se piden ya: al abrir el visor solo falta descargar la foto (T-54)
  useSignedPhotos(groupId, photos.map((p) => p.id), "full");
  const [shown, setShown] = useState(0);
  const current = Math.min(shown, Math.max(0, photos.length - 1));
  const photo = photos[current];
  const [viewer, setViewer] = useState<number | null>(null);
  const swipe = useRef<number | null>(null);
  const onSwipeEnd = (e: PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (start === null) return;
    const dx = e.clientX - start;
    if (Math.abs(dx) < 40) setViewer(current);
    else setShown(Math.max(0, Math.min(photos.length - 1, current + (dx < 0 ? 1 : -1))));
  };
  const links = data.linksByMemory.get(memory.id) ?? [];
  const sticker = (data.edgeCount.get(memory.id) ?? 0) >= STICKER_MIN_EDGES;
  const [inicio, ultima] = splitLastWord(memory.title);

  const connected = data.edges.flatMap((e) => {
    const other = e.memoryA === memory.id ? e.memoryB : e.memoryB === memory.id ? e.memoryA : null;
    const m = other ? data.memories.find((x) => x.id === other) : undefined;
    return m ? [{ memory: m, label: e.label }] : [];
  });

  const edited = memory.updatedAt > memory.createdAt && memory.updatedBy;
  const footer = `Lo creó ${nameOf(memory.createdBy)}${
    edited ? ` · ${nameOf(memory.updatedBy)} lo editó ${formatDistanceToNow(memory.updatedAt, { addSuffix: true, locale: es })}` : ""
  }`;

  const actions = (
    <Menu.Root>
      <Menu.Trigger asChild>
        <IconButton aria-label="Más acciones" icon={<MoreHorizontal size={22} strokeWidth={2.6} aria-hidden="true" />} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={8} className="z-50 min-w-56 rounded-input bg-surface p-1.5 shadow-dialog">
          <MenuItem onSelect={onEdit} icon={<Pencil size={18} strokeWidth={2.4} />}>
            Editar
          </MenuItem>
          <MenuItem onSelect={() => setConfirm(true)} icon={<Trash2 size={18} strokeWidth={2.4} />} danger>
            Enviar a la papelera
          </MenuItem>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );

  const content = (
    <section
      aria-label={`Recuerdo: ${memory.title}`}
      className={cn(
        "flex flex-col overflow-y-auto bg-sky",
        desktop ? "min-h-0 rounded-panel bg-surface shadow-dialog" : "fixed inset-0 z-40 pb-[calc(24px+env(safe-area-inset-bottom))]",
      )}
    >
      <div className={cn("relative shrink-0 overflow-hidden bg-pink", desktop ? "h-[296px] rounded-b-panel" : "h-[350px] rounded-b-[44px]")}>
        <Blob tone="lilac" width={170} height={170} className="top-11 -right-9 rounded-full!" />
        {!desktop && <Blob tone="cream" shape={2} width={160} height={130} className="-bottom-10 -left-7" />}
        <div className="absolute inset-x-3.5 top-3.5 z-10 flex justify-between gap-2">
          {desktop ? <span /> : <IconButton aria-label="Volver al mapa" onClick={onClose} icon={<ArrowLeft size={22} strokeWidth={2.6} aria-hidden="true" />} />}
          <div className="flex gap-2">
            {!removed && (
              <>
                <IconButton aria-label="Editar recuerdo" onClick={onEdit} icon={<Pencil size={20} strokeWidth={2.4} aria-hidden="true" />} />
                {actions}
              </>
            )}
            {desktop && <IconButton aria-label="Cerrar recuerdo" onClick={onClose} icon={<X size={22} strokeWidth={2.6} aria-hidden="true" />} />}
          </div>
        </div>
        <div
          className={cn(
            "absolute -rotate-3 rounded-[26px] bg-surface p-2.5 shadow-dialog",
            desktop ? "top-11 left-11 w-[262px]" : "top-20 left-1/2 w-[260px] -translate-x-1/2",
          )}
        >
          {photo ? (
            <button
              type="button"
              aria-label={`Ver fotos (${current + 1} de ${photos.length})`}
              onPointerDown={(e) => {
                swipe.current = e.clientX;
              }}
              onPointerUp={onSwipeEnd}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setViewer(current);
                }
              }}
              className="block w-full cursor-zoom-in touch-pan-y"
            >
              <img src={photo.thumbUrl ?? undefined} alt="" draggable={false} className="block h-[196px] w-full rounded-[18px] bg-lilac object-cover" />
            </button>
          ) : (
            <span aria-hidden="true" className="flex h-[196px] items-center justify-center rounded-[18px] bg-lilac text-navy/40">
              <ImagePlus size={44} strokeWidth={2} />
            </span>
          )}
          <DateTag memory={memory} />
          {sticker && <img src={sol} alt="" aria-hidden="true" className="absolute -bottom-4 -left-5 size-11" />}
        </div>
        {photos.length > 1 && (
          <div className={cn("absolute inset-x-0 flex justify-center", desktop ? "bottom-2" : "bottom-3")}>
            {photos.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-label={`Foto ${i + 1} de ${photos.length}`}
                aria-current={i === current}
                onClick={() => setShown(i)}
                className="flex size-6 cursor-pointer items-center justify-center"
              >
                <span aria-hidden="true" className={cn("block size-2 rounded-full", i === current ? "bg-navy" : "bg-surface")} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={cn("flex flex-col gap-4", desktop ? "px-[26px] pt-[22px] pb-6" : "px-5 pt-[22px]")}>
        {removed}
        <div className="flex flex-col gap-1">
          <span className="text-sm font-bold text-ink-soft">{formatMemoryDate(memory.happenedOn, memory.happenedPrecision, "long")}</span>
          <h2 className={cn("m-0 font-display leading-[1.1] font-semibold", desktop ? "text-[30px]" : "text-[32px]")}>
            {inicio}
            <em className="font-accent font-normal text-coral">{ultima}</em>
          </h2>
        </div>
        {memory.body && (
          <p className="m-0 text-base leading-[1.55] whitespace-pre-line text-navy-2 [text-wrap:pretty]">
            <Linkify text={memory.body} />
          </p>
        )}
        {links.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {links.map((l) => (
              <LinkChip key={l.id} link={toDraftLink(l)} />
            ))}
          </div>
        )}
        {photos.length > 1 && !removed && <PhotoOrder photos={photos} onMove={onMovePhoto} onOpen={setViewer} />}
        {connected.length > 0 && (
          <div className="flex flex-col gap-2.5">
            <h3 className="m-0 font-display text-lg font-semibold">Conectado con</h3>
            <div className={cn("grid gap-3", desktop ? "grid-cols-3" : "grid-cols-2")}>
              {connected.map(({ memory: m, label }) => {
                const thumb = data.photosByMemory.get(m.id)?.[0]?.thumbUrl;
                return (
                  <Link
                    key={m.id}
                    to={hrefFor(m.id)}
                    className={cn("flex flex-col gap-2 rounded-[22px] p-2 pb-3 text-navy no-underline", desktop ? "bg-sky" : "bg-surface shadow-card")}
                  >
                    {thumb ? (
                      <img src={thumb} alt="" loading="lazy" className="h-16 w-full rounded-2xl object-cover" />
                    ) : (
                      <span aria-hidden="true" className="h-16 rounded-2xl bg-lilac" />
                    )}
                    <span className="px-1 text-[15px] leading-tight font-extrabold">{m.title}</span>
                    {label && <span className="px-1 font-accent text-[15px] text-coral-dark italic">{label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
        {desktop && !removed && (
          <Button variant="secondary" onSurface icon={<Spline size={18} strokeWidth={2.6} aria-hidden="true" />} onClick={onConnect} className="self-start">
            Conectar con…
          </Button>
        )}
        <span className="text-[13px] font-semibold text-ink-soft">{footer}</span>
      </div>
      {!desktop && !removed && (
        <div className="sticky bottom-0 mt-auto flex gap-3 bg-sky px-5 pt-3">
          <Button variant="secondary" size="lg" icon={<Images size={20} strokeWidth={2.6} aria-hidden="true" />} onClick={onEdit} className="flex-1">
            Agregar fotos
          </Button>
          <Button size="lg" icon={<Spline size={20} strokeWidth={2.6} aria-hidden="true" />} onClick={onConnect} className="flex-1">
            Conectar
          </Button>
        </div>
      )}

      {viewer !== null && photos.length > 0 && (
        <PhotoViewer
          groupId={groupId}
          photos={photos}
          start={viewer}
          onClose={() => setViewer(null)}
          onCover={(id) => {
            onMovePhoto(id, 0);
            setShown(0);
          }}
          onTrash={onTrashPhoto}
        />
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={
          <>
            ¿Enviar <em className="font-accent font-normal text-coral">{memory.title}</em> a la papelera?
          </>
        }
        description="Lo puedes recuperar cuando quieras."
        confirmLabel="Enviar a la papelera"
        onConfirm={onDelete}
      />
    </section>
  );
  // Móvil: pantalla completa sobre el mapa y la barra inferior (el lienzo fijo crea su propio apilamiento)
  return desktop ? content : createPortal(content, document.body);
}

function MenuItem({ onSelect, icon, children, danger }: { onSelect: () => void; icon: ReactNode; children: ReactNode; danger?: boolean }) {
  return (
    <Menu.Item
      onSelect={onSelect}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 text-base font-bold outline-none data-highlighted:bg-sky",
        danger ? "text-coral-dark" : "text-navy",
      )}
    >
      <span aria-hidden="true" className="inline-flex">
        {icon}
      </span>
      {children}
    </Menu.Item>
  );
}
