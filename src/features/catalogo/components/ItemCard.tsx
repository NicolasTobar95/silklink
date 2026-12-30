import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Ellipsis, Tag, Trash2 } from "lucide-react";
import { Link } from "react-router";
import type { ItemStatus } from "@shared/enums";
import { Avatar } from "@/components/ui/Avatar";
import { Poster } from "@/components/ui/Poster";
import { EstrellasGrupo, GlobalRating, RatingChip } from "@/components/ui/StarRating";
import { statusPillClass } from "@/components/ui/StatusPill";
import { cn } from "@/lib/cn";
import { STATUS_OPTIONS, statusLabel } from "../estados";
import type { GroupItem } from "../queries";
import { GeneroChips } from "./GeneroChips";
import { MiNota } from "./MiNota";

// Tarjeta de item de la lista del grupo (pantallas.md D1, R-CA-18): póster, título, "{año} · {géneros}", una
// nota por integrante activo ("n/a" si no tiene; la mía abre las estrellas), "Juntos x,x ★" si hay
// notas, la nota global y la píldora de estado, que abre el menú para cambiarlo o quitar el item.

/** Integrante activo del grupo, con su color por orden de ingreso */
export type CardMember = { userId: string; name: string; avatarUrl: string | null; colorIndex: number };

/** Quien puso el item en la lista (T-95). Puede tener la cuenta desactivada: se muestra en gris */
export type Autor = CardMember & { deactivated: boolean };

type MenuProps = {
  entry: GroupItem;
  /** `icono`: botón redondo "…" sobre el póster (vista Miniaturas, T-95); por defecto la píldora de estado */
  variant?: "pildora" | "icono";
  onStatus: (status: ItemStatus) => void;
  onRemove: () => void;
  /** Abre el diálogo de etiquetas del grupo (R-CA-31) */
  onTags: () => void;
};

type Props = Omit<MenuProps, "variant"> & {
  members: CardMember[];
  /** Quién lo agregó (T-95): avatar sobre el póster y "Agregado por {nombre}" */
  autor?: Autor | null;
  meId: string;
  onRate: (rating: number | null) => void;
  /** Escritorio: se puede arrastrar a otra columna para cambiar el estado */
  draggable?: boolean;
};

/** Tipo de dato del arrastre entre columnas (D1, escritorio) */
export const DRAG_TYPE = "application/x-silklink-group-item";

export function ItemCard({ entry, members, autor, meId, onRate, draggable, onStatus, onRemove, onTags }: Props) {
  const { item } = entry;
  const image = entry.customImageUrl ?? item.imageUrl;
  return (
    <article
      draggable={draggable || undefined}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, entry.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      // Alto mínimo común (T-72): todas las tarjetas miden lo mismo aunque falten géneros o notas
      className={cn("flex min-h-[176px] gap-3 rounded-[28px] bg-surface p-2.5 shadow-card", draggable && "cursor-grab active:cursor-grabbing")}
    >
      {/* El póster repite el enlace del título: fuera del orden de foco y del lector */}
      <Link to={`/item/${item.id}`} tabIndex={-1} aria-hidden="true" className="shrink-0">
        <Poster title={item.title} src={image} width={104} height={156} className="h-[156px] w-[104px] rounded-[20px]">
          {autor && <AutorBadge autor={autor} />}
        </Poster>
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2 py-1 pr-1">
        <div className="flex items-start gap-2">
          {/* T-99: el año va al final del título, con su letra de siempre, y entre los dos no pasan de dos filas
              (si no caben, se cortan con "…"): así ninguna tarjeta crece por un título largo */}
          <h3 title={item.year ? `${item.title} (${item.year})` : item.title} className="m-0 line-clamp-2 min-w-0 flex-1 font-display text-lg leading-tight font-semibold break-words text-navy lg:text-[17px]">
            <Link to={`/item/${item.id}`} className="text-inherit no-underline hover:underline">
              {item.title}
            </Link>
            {item.year && <span className="font-sans text-sm font-semibold text-ink-soft"> {item.year}</span>}
          </h3>
          <StatusMenu entry={entry} onStatus={onStatus} onRemove={onRemove} onTags={onTags} />
        </div>
        {/* Quién lo agregó ya se ve en el avatar del póster, que es decorativo: aquí solo para el lector (T-97) */}
        {autor && (
          <span className="sr-only">
            <AgregadoPor autor={autor} />
          </span>
        )}
        {/* Fila propia bajo el título: el promedio del grupo en 5 estrellas a la izquierda (vacías si no hay, T-99) y,
            en la misma fila, la nota mundial apoyada a la derecha (T-97, T-98) */}
        <div className="flex items-center justify-between gap-2">
          {/* 17 px en el celular para que quepa junto a la nota mundial; 22 px en escritorio */}
          <EstrellasGrupo value={entry.groupAvg} className="[&>svg]:size-[17px] lg:[&>svg]:size-[22px]" />
          {item.globalRating5 !== null && <GlobalRating value={item.globalRating5} className="ml-auto whitespace-nowrap" />}
        </div>
        <GeneroChips names={item.genres} max={2} className="flex-nowrap overflow-hidden" />
        <div className="flex flex-wrap gap-1.5">
          {members.map((m) => {
            const nota = entry.ratings.find((r) => r.userId === m.userId);
            const rating = nota?.rating ?? null;
            return m.userId === meId ? (
              <MiNota
                key={m.userId}
                name={m.name}
                colorIndex={m.colorIndex}
                avatarUrl={m.avatarUrl}
                rating={entry.myRating ?? rating}
                custom={entry.myRating !== null ? entry.myCustom : (nota?.custom ?? null)}
                visible={rating !== null}
                title={item.title}
                mediaType={item.mediaType}
                onRate={onRate}
              />
            ) : (
              <RatingChip key={m.userId} name={m.name} colorIndex={m.colorIndex} avatarUrl={m.avatarUrl} rating={rating} custom={nota?.custom ?? null} />
            );
          })}
        </div>
      </div>
    </article>
  );
}

/** "Agregado por {nombre}", con el nombre en negrita (T-95) */
export function AgregadoPor({ autor }: { autor: Autor }) {
  return (
    <>
      Agregado por <strong className="font-extrabold text-navy-2">{autor.name}</strong>
    </>
  );
}

/** Avatar de quien lo agregó en la esquina inferior del póster (T-95). Decorativo: el texto lo dice al lado */
export function AutorBadge({ autor, size = 26 }: { autor: Autor; size?: number }) {
  return (
    <span aria-hidden="true" className="absolute right-1 bottom-1 flex rounded-full shadow-card">
      <Avatar name={autor.name} colorIndex={autor.colorIndex} src={autor.avatarUrl} deactivated={autor.deactivated} size={size} className="pointer-events-none border-2 border-white" />
    </span>
  );
}

export function StatusMenu({ entry, onStatus, onRemove, onTags, variant = "pildora" }: MenuProps) {
  const t = entry.item.mediaType;
  const label = statusLabel(entry.status, t);
  return (
    <Menu.Root>
      {variant === "icono" ? (
        <Menu.Trigger
          aria-label={`Estado: ${label}. Opciones de ${entry.item.title}`}
          className="relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface text-navy shadow-card after:absolute after:-inset-1 after:content-['']"
        >
          <Ellipsis size={20} strokeWidth={2.8} aria-hidden="true" />
        </Menu.Trigger>
      ) : (
        <Menu.Trigger
          aria-label={`Estado: ${label}. Cambiar estado de ${entry.item.title}`}
          className={cn(
            statusPillClass(entry.status),
            // Área táctil de 44 px alrededor de la píldora de 40
            "relative shrink-0 cursor-pointer gap-1 pr-3 after:absolute after:-inset-0.5 after:content-['']",
          )}
        >
          {label}
          <ChevronDown size={16} strokeWidth={2.8} aria-hidden="true" />
        </Menu.Trigger>
      )}
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} className="z-40 min-w-52 rounded-input bg-surface p-1.5 shadow-dialog">
          <Menu.RadioGroup value={entry.status} onValueChange={(v) => {
              const next = STATUS_OPTIONS.find((s) => s === v);
              if (next && next !== entry.status) onStatus(next);
            }}>
            {STATUS_OPTIONS.map((s) => (
              <Menu.RadioItem
                key={s}
                value={s}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-[14px] px-3.5 text-base font-semibold text-navy outline-none data-highlighted:bg-sky data-[state=checked]:font-extrabold"
              >
                {statusLabel(s, t)}
                <Menu.ItemIndicator>
                  <Check size={18} strokeWidth={2.4} aria-hidden="true" />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
          <Menu.Separator className="mx-2 my-1 h-0.5 rounded-full bg-sky" />
          <Menu.Item
            onSelect={onTags}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 text-base font-bold text-navy outline-none data-highlighted:bg-sky"
          >
            <Tag size={18} strokeWidth={2.4} aria-hidden="true" />
            Etiquetas
          </Menu.Item>
          <Menu.Item
            onSelect={onRemove}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 text-base font-bold text-coral-dark outline-none data-highlighted:bg-sky"
          >
            <Trash2 size={18} strokeWidth={2.4} aria-hidden="true" />
            Quitar de la lista
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** Tarjeta esqueleto con la forma final (sistema-visual.md "Carga") */
export function ItemCardSkeleton() {
  return (
    <div aria-hidden="true" className="flex min-h-[176px] animate-pulse gap-3.5 rounded-[28px] bg-surface p-2.5 shadow-card">
      <div className="h-[156px] w-[104px] shrink-0 rounded-[20px] bg-tint" />
      <div className="flex flex-1 flex-col gap-2.5 py-2">
        <div className="h-5 w-3/4 rounded-full bg-tint" />
        <div className="h-4 w-1/3 rounded-full bg-tint" />
      </div>
    </div>
  );
}
