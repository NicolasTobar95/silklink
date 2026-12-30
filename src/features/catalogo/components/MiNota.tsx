import * as Popover from "@radix-ui/react-popover";
import type { MediaType } from "@shared/enums";
import { Avatar } from "@/components/ui/Avatar";
import { StarIcon, StarRating, ratingText } from "@/components/ui/StarRating";
import { cn } from "@/lib/cn";
import { notaMostrada } from "@/lib/notas";
import { SINGULAR } from "../estados";

// Mi chip de nota en la tarjeta del grupo (R-CA-19): se ve como los demás RatingChip, pero es un botón que abre
// un popover con las estrellas y "Quitar". La nota es una sola y se ve en todos mis grupos (R-CA-21). Si la puse
// antes de que el item entrara a la lista (o antes de unirme), el grupo todavía no la ve (R-CA-26): el chip dice
// "n/a" como lo ven los demás, y "Mostrarla" la vuelve a guardar igual para compartirla.

type Props = {
  name: string;
  colorIndex: number;
  avatarUrl: string | null;
  /** Mi nota, se vea o no en este grupo */
  rating: number | null;
  /** Mi nota fuera de escala (R-CA-27) */
  custom: number | null;
  /** false si el grupo todavía no ve mi nota (R-CA-26) */
  visible: boolean;
  title: string;
  mediaType: MediaType;
  onRate: (rating: number | null) => void;
};

/** "Tu nota se ve en todos tus grupos que tengan esta peli." (pantallas.md D2) */
export const alcance = (t: MediaType) => `Tu nota se ve en todos tus grupos que tengan ${t === "anime" || t === "game" ? "este" : "esta"} ${SINGULAR[t]}.`;

export function MiNota({ name, colorIndex, avatarUrl, rating, custom, visible, title, mediaType, onRate }: Props) {
  const shown = visible ? rating : null;
  return (
    <Popover.Root>
      <Popover.Trigger
        className={cn(
          // 32 px de alto con área táctil de 44 alrededor
          "relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-chip pr-2.5 pl-[3px] text-sm font-extrabold text-navy after:absolute after:-inset-1.5 after:content-['']",
          shown === null ? "bg-tint" : "bg-cream",
        )}
      >
        {/* La inicial del avatar no es parte del nombre del botón (WCAG 2.5.3) */}
        <span aria-hidden="true" className="flex">
          <Avatar name={name} colorIndex={colorIndex} src={avatarUrl} size={26} className="pointer-events-none" />
        </span>
        {shown !== null && <StarIcon state="full" size={15} />}
        {/* Nombre: "Tu nota de X: 4,5 de 5 estrellas. Evaluar", con lo visible dentro (WCAG 2.5.3) */}
        <span className="sr-only">{`Tu nota de ${title}: ${shown === null ? "sin evaluar" : ratingText(shown, custom)}. Evaluar`}</span>
        <span aria-hidden="true">{shown === null ? "n/a" : notaMostrada(shown, custom)}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="z-40 flex w-[min(320px,calc(100vw-24px))] flex-col gap-2.5 rounded-card bg-surface px-[18px] py-4 shadow-dialog outline-none"
        >
          <div className="flex items-baseline justify-between">
            <span className="font-display text-[19px] font-semibold text-navy">Tu nota</span>
            {rating !== null && (
              <Popover.Close asChild>
                <button type="button" onClick={() => onRate(null)} className="h-9 cursor-pointer bg-transparent px-1 text-sm font-extrabold text-royal">
                  Quitar
                </button>
              </Popover.Close>
            )}
          </div>
          <StarRating value={rating} custom={custom} onChange={onRate} label={`Tu nota de ${title}`} size={42} />
          {rating !== null && !visible ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-semibold text-ink-soft">Tu nota todavía no se ve en este grupo</span>
              <Popover.Close asChild>
                <button type="button" onClick={() => onRate(rating)} className="h-9 shrink-0 cursor-pointer bg-transparent px-1 text-sm font-extrabold text-royal">
                  Mostrarla
                </button>
              </Popover.Close>
            </div>
          ) : (
            <span className="text-[13px] font-semibold text-ink-soft">{alcance(mediaType)}</span>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
