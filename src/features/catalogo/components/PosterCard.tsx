import { Link } from "react-router";
import type { ItemStatus, MediaType } from "@shared/enums";
import { Poster } from "@/components/ui/Poster";
import { StarIcon } from "@/components/ui/StarRating";
import { StatusPill } from "@/components/ui/StatusPill";
import { cn } from "@/lib/cn";
import { notaMostrada } from "@/lib/notas";
import { libraryStatusLabel } from "../estados";

// Tarjeta de la biblioteca (pantallas.md D5, sistema-visual.md §7.17): póster con mi nota en una píldora
// blanca arriba a la derecha (si tengo), título y estado ("Sin estado" si no tiene). Toda la tarjeta abre la ficha.

type Props = {
  to: string;
  title: string;
  mediaType: MediaType;
  imageUrl: string | null;
  status: ItemStatus | null;
  rating: number | null;
  /** Nota fuera de escala (R-CA-27) */
  ratingCustom?: number | null;
  /** Escritorio: abre la ficha en el panel sin sumar al historial */
  replace?: boolean;
  /** Escritorio: es la ficha abierta en el panel (anillo de selección) */
  current?: boolean;
};

export function PosterCard({ to, title, mediaType, imageUrl, status, rating, ratingCustom, replace, current }: Props) {
  const label = libraryStatusLabel(status, mediaType);
  return (
    <Link
      to={to}
      replace={replace}
      aria-current={current || undefined}
      className={cn(
        "flex w-full min-w-0 flex-col gap-2 rounded-[26px] bg-surface p-2 pb-3 text-navy no-underline shadow-card outline-none focus-visible:ring-[3px] focus-visible:ring-royal",
        current && "ring-[3px] ring-royal",
      )}
    >
      <Poster title={title} src={imageUrl} width={150} height={225} sizes="(min-width: 1024px) 150px, 50vw" className="h-[196px] w-full" titleClassName="text-[15px]">
        {rating !== null && (
          <span className="absolute top-2 right-2 flex h-[30px] items-center gap-1 rounded-[15px] bg-surface px-2.5 text-sm font-extrabold text-navy">
            <StarIcon state="full" size={14} />
            <span className="sr-only">Tu nota: </span>
            {notaMostrada(rating, ratingCustom)}
          </span>
        )}
      </Poster>
      <span className="line-clamp-2 px-1 text-[15px] leading-tight font-extrabold break-words">{title}</span>
      <StatusPill tone={status ?? "none"} size="sm" className="mx-1 self-start">
        {label}
      </StatusPill>
    </Link>
  );
}
