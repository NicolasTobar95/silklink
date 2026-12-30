import type { DragEvent } from "react";
import { LayoutGrid, List, Rows3 } from "lucide-react";
import type { ItemStatus } from "@shared/enums";
import { Link } from "react-router";
import { Avatar } from "@/components/ui/Avatar";
import { Poster } from "@/components/ui/Poster";
import { EstrellasGrupo, GlobalRating, RatingChip, StarIcon } from "@/components/ui/StarRating";
import { cn } from "@/lib/cn";
import { fechaCorta } from "@/lib/fechas";
import { formatNota } from "@/lib/notas";
import { statusLabel } from "../estados";
import type { GroupItem } from "../queries";
import type { Vista } from "../vista";
import { EtiquetaChips } from "./Etiquetas";
import { GeneroChips } from "./GeneroChips";
import { AgregadoPor, AutorBadge, DRAG_TYPE, StatusMenu, type Autor, type CardMember } from "./ItemCard";
import { MiNota } from "./MiNota";
import { MarcaSeleccion } from "./Ruleta";

// Vistas de la lista del grupo (T-95, pantallas.md D1), como en un explorador de archivos: "Miniaturas" (la
// principal: portadas en grilla con el promedio sobre la carátula y el título debajo), "Detalles" (la tarjeta completa, ItemCard) y "Lista"
// (una tabla con una fila por item). En las tres se ve quién lo agregó y se cambia el estado desde el menú.

const OPCIONES: { value: Vista; label: string; icon: typeof LayoutGrid }[] = [
  { value: "miniaturas", label: "Miniaturas", icon: LayoutGrid },
  { value: "detalles", label: "Detalles", icon: Rows3 },
  { value: "lista", label: "Lista", icon: List },
];

/** Tres botones de ícono para elegir la vista */
export function VistaSelector({ value, onChange, className }: { value: Vista; onChange: (v: Vista) => void; className?: string }) {
  return (
    <div role="group" aria-label="Vista" className={cn("flex shrink-0 gap-1 rounded-chip bg-surface p-1", className)}>
      {OPCIONES.map(({ value: v, label, icon: Icon }) => {
        const on = v === value;
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            aria-label={label}
            title={label}
            onClick={() => onChange(v)}
            className={cn("flex size-11 cursor-pointer items-center justify-center rounded-full -my-0.5", on ? "bg-navy text-white" : "bg-transparent text-navy")}
          >
            <Icon size={19} strokeWidth={2.6} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

/** Filtro a la vista "Agregado por: Todos · {nombre}…" (T-95). Escribe `?por=` como el resto de los filtros */
export function AgregadoPorFiltro({
  members,
  value,
  onChange,
  className,
}: {
  members: CardMember[];
  value: string | null;
  onChange: (userId: string | null) => void;
  className?: string;
}) {
  const chip = (on: boolean) =>
    cn("flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-chip text-sm font-extrabold lg:text-[15px]", on ? "bg-navy text-white" : "bg-surface text-navy");
  return (
    <div role="group" aria-label="Agregado por" className={cn("-mx-3.5 flex items-center gap-1.5 overflow-x-auto px-3.5 [scrollbar-width:none] lg:mx-0 lg:px-0", className)}>
      <span aria-hidden="true" className="mr-0.5 shrink-0 text-sm font-extrabold text-navy-2">
        Agregado por
      </span>
      <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className={cn(chip(value === null), "px-3.5")}>
        Todos
      </button>
      {members.map((m) => (
        <button key={m.userId} type="button" aria-pressed={value === m.userId} onClick={() => onChange(value === m.userId ? null : m.userId)} className={cn(chip(value === m.userId), "pr-3.5 pl-1.5")}>
          <span aria-hidden="true" className="flex">
            <Avatar name={m.name} colorIndex={m.colorIndex} src={m.avatarUrl} size={30} className="pointer-events-none" />
          </span>
          {m.name}
        </button>
      ))}
    </div>
  );
}

type ItemProps = {
  entry: GroupItem;
  autor: Autor | null;
  draggable?: boolean;
  onStatus: (status: ItemStatus) => void;
  onRemove: () => void;
  onTags: () => void;
};

const arrastre = (draggable: boolean | undefined, id: string) =>
  draggable
    ? {
        draggable: true,
        onDragStart: (e: DragEvent) => {
          e.dataTransfer.setData(DRAG_TYPE, id);
          e.dataTransfer.effectAllowed = "move";
        },
      }
    : {};

/**
 * Miniatura: portada 2:3 con el promedio del grupo abajo a la izquierda (burbuja navy translúcida, para que se lea
 * sobre cualquier carátula, T-96), quien lo agregó abajo a la derecha y el menú arriba; debajo, solo el título.
 */
export function ItemMini({ entry, autor, draggable, onStatus, onRemove, onTags }: ItemProps) {
  const { item } = entry;
  return (
    <article {...arrastre(draggable, entry.id)} className={cn("flex min-w-0 flex-col gap-1.5", draggable && "cursor-grab active:cursor-grabbing")}>
      <div className="relative">
        <Link to={`/item/${item.id}`} tabIndex={-1} aria-hidden="true" className="block">
          <Poster
            title={item.title}
            src={entry.customImageUrl ?? item.imageUrl}
            width={150}
            height={225}
            sizes="(min-width: 1024px) 150px, 33vw"
            className="aspect-[2/3] w-full rounded-[20px] shadow-card"
          >
            {entry.groupAvg !== null && (
              <span className="absolute bottom-1.5 left-1.5 flex h-7 items-center gap-1 rounded-full bg-navy/75 pr-2.5 pl-1.5 text-sm font-extrabold text-white backdrop-blur-sm">
                <StarIcon state="full" size={16} />
                {formatNota(entry.groupAvg)}
              </span>
            )}
            {autor && <AutorBadge autor={autor} size={30} />}
          </Poster>
        </Link>
        <div className="absolute top-1.5 right-1.5">
          <StatusMenu entry={entry} variant="icono" onStatus={onStatus} onRemove={onRemove} onTags={onTags} />
        </div>
      </div>
      <h3 title={item.title} className="m-0 line-clamp-2 min-h-[2.5em] px-2 text-center font-display text-[15px] leading-tight font-semibold break-words text-navy">
        <Link to={`/item/${item.id}`} className="text-inherit no-underline hover:underline">
          {item.title}
        </Link>
      </h3>
      {/* El póster es decorativo para el lector (aria-hidden): el promedio se dice aquí */}
      {entry.groupAvg !== null && <span className="sr-only">Promedio del grupo: {formatNota(entry.groupAvg)} de 5</span>}
      {autor && (
        <span className="sr-only">
          <AgregadoPor autor={autor} />
        </span>
      )}
    </article>
  );
}

/** Grilla de miniaturas (3 por fila en el celular) */
export const MINI_GRID = "m-0 grid list-none grid-cols-3 gap-x-2.5 gap-y-4 p-0 sm:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(132px,1fr))] lg:gap-x-3.5";

export function MiniSkeleton() {
  return (
    <div aria-hidden="true" className={MINI_GRID}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex animate-pulse flex-col gap-1.5">
          <div className="aspect-[2/3] w-full rounded-[20px] bg-tint" />
          <div className="h-4 w-3/4 rounded-full bg-tint" />
        </div>
      ))}
    </div>
  );
}

type TablaProps = {
  items: GroupItem[];
  /** Zona del perfil, para la fecha de terminado (T-97) */
  tz: string;
  members: CardMember[];
  meId: string;
  autores: Map<string, Autor>;
  draggable?: boolean;
  onRate: (entry: GroupItem, rating: number | null) => void;
  onStatus: (entry: GroupItem, status: ItemStatus) => void;
  onRemove: (entry: GroupItem) => void;
  onTags: (entry: GroupItem) => void;
  /** Modo ruleta (T-101): qué filas están elegidas y cómo elegir o sacar una; null fuera del modo */
  seleccion?: { elegidos: Set<string>; onToggle: (id: string) => void } | null;
};

/**
 * Lista: tabla con una fila por item, con la portada casi del alto de la fila (T-97). En el celular: portada,
 * título, año (y fecha de terminado), el promedio en estrellas, quién lo agregó (avatar) y el menú. En escritorio
 * columnas: título y géneros, "Juntos" (5 estrellas), "Agregado por", notas de cada uno, la fecha de terminado
 * (solo en la sección de terminados: "Vista el", "Jugado el"…), etiquetas y estado. Las etiquetas solo se ven aquí.
 */
export function ListaTabla({ items, tz, members, meId, autores, draggable, onRate, onStatus, onRemove, onTags, seleccion = null }: TablaProps) {
  // En modo ruleta la fila entera es el botón que la elige; las celdas quedan inertes (T-101)
  const inerte = seleccion ? { inert: true } : {};
  const th = "px-2.5 pb-2 text-left text-[13px] font-extrabold whitespace-nowrap text-navy-2";
  const primero = items[0];
  // Todas las filas de una tabla son de la misma sección: la de terminados lleva la fecha
  const terminado = primero?.status === "done" ? `${statusLabel("done", primero.item.mediaType)} el` : null;
  const td = "px-2.5 py-px";
  // Si en alguna pantalla no cabe, la tabla se desplaza dentro de su tarjeta en vez de cortarse
  return (
    <div className="overflow-x-auto rounded-[28px] bg-surface p-2 shadow-card lg:px-3 lg:pt-3">
      <table className="w-full border-collapse">
        <thead className="max-lg:sr-only">
          <tr>
            {seleccion && (
              <th scope="col" className="sr-only">
                Elegir
              </th>
            )}
            <th scope="col" className={th}>
              Título
            </th>
            <th scope="col" className={cn(th, "max-lg:hidden")}>
              Juntos
            </th>
            <th scope="col" className={th}>
              Agregado por
            </th>
            <th scope="col" className={cn(th, "max-lg:hidden")}>
              Notas
            </th>
            {terminado && (
              <th scope="col" className={cn(th, "max-lg:hidden")}>
                {terminado}
              </th>
            )}
            <th scope="col" className={cn(th, "max-[1399px]:hidden")}>
              Etiquetas
            </th>
            <th scope="col" className={cn(th, "text-right")}>
              Estado
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((entry) => {
            const { item } = entry;
            const autor = autores.get(entry.addedBy) ?? null;
            return (
              <tr key={entry.id} {...arrastre(draggable, entry.id)} className={cn("border-t-2 border-sky first:border-t-0", draggable && "cursor-grab active:cursor-grabbing", seleccion && "relative *:py-1.5!")}>
                {seleccion && (
                  <td className="w-12 min-w-12 p-0">
                    <MarcaSeleccion title={item.title} elegido={seleccion.elegidos.has(entry.id)} onToggle={() => seleccion.onToggle(entry.id)} fila className="rounded-[14px]" />
                  </td>
                )}
                <td {...inerte} className="w-full py-px pr-1.5 pl-0.5 lg:w-[340px] lg:min-w-[240px]">
                  <div className="flex items-center gap-3">
                    <Link to={`/item/${item.id}`} tabIndex={-1} aria-hidden="true" className="shrink-0">
                      <Poster title={item.title} src={entry.customImageUrl ?? item.imageUrl} width={60} height={90} className="h-[90px] w-[60px] rounded-[8px]" titleClassName="text-[9px]" />
                    </Link>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      {/* T-99: título y año en máx. dos filas, con "…" si no caben */}
                      <span title={item.year ? `${item.title} (${item.year})` : item.title} className="line-clamp-2 font-display text-base leading-tight font-semibold break-words text-navy">
                        <Link to={`/item/${item.id}`} className="text-inherit no-underline hover:underline">
                          {item.title}
                        </Link>
                        {item.year && <span className="font-sans text-[13px] font-bold text-ink-soft"> {item.year}</span>}
                      </span>
                      {/* En el celular la fecha de terminado va aquí: no hay columna */}
                      {terminado && entry.doneAt !== null && (
                        <span className="text-[13px] font-bold text-ink-soft lg:hidden">
                          {terminado} {fechaCorta(entry.doneAt, tz)}
                        </span>
                      )}
                      {/* En el celular el promedio va aquí: no hay columna "Juntos" */}
                      <EstrellasGrupo value={entry.groupAvg} size={16} className="lg:hidden" />
                      <GeneroChips names={item.genres} max={2} className="flex-nowrap overflow-hidden max-lg:hidden" />
                    </div>
                  </div>
                </td>
                {/* T-98: estrellas más grandes y, debajo y más chica, la nota mundial */}
                <td {...inerte} className={cn(td, "whitespace-nowrap max-lg:hidden")}>
                  <div className="flex flex-col gap-1">
                    <EstrellasGrupo value={entry.groupAvg} size={24} />
                    {item.globalRating5 !== null && <GlobalRating value={item.globalRating5} className="gap-1 text-xs" />}
                  </div>
                </td>
                <td {...inerte} className="px-1.5 py-px lg:px-2.5">
                  {autor && (
                    <span className="flex items-center gap-2 text-sm font-bold whitespace-nowrap text-navy">
                      <span aria-hidden="true" className="flex">
                        <Avatar name={autor.name} colorIndex={autor.colorIndex} src={autor.avatarUrl} deactivated={autor.deactivated} size={30} className="pointer-events-none" />
                      </span>
                      {/* El nombre solo en pantallas anchas: con la columna de etiquetas no cabe todo */}
                      <span className="max-2xl:sr-only">{autor.name}</span>
                    </span>
                  )}
                </td>
                {/* Se lleva el espacio que sobra mientras no se ven las etiquetas, para que "Juntos" quede pegada al
                    título (T-98); desde 1400 px se lo lleva "Etiquetas" (T-99) */}
                <td {...inerte} className={cn(td, "whitespace-nowrap max-lg:hidden lg:max-[1399px]:w-full")}>
                  <div className="flex gap-1.5">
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
                          onRate={(r) => onRate(entry, r)}
                        />
                      ) : (
                        <RatingChip key={m.userId} name={m.name} colorIndex={m.colorIndex} avatarUrl={m.avatarUrl} rating={rating} custom={nota?.custom ?? null} />
                      );
                    })}
                  </div>
                </td>
                {terminado && (
                  <td {...inerte} className={cn(td, "text-sm font-bold whitespace-nowrap text-navy max-lg:hidden")}>
                    {entry.doneAt !== null ? fechaCorta(entry.doneAt, tz) : <span className="text-ink-soft">—</span>}
                  </td>
                )}
                {/* La columna con más datos se lleva el espacio que sobra (T-99) */}
                <td {...inerte} className={cn(td, "max-[1399px]:hidden min-[1400px]:w-full")}>
                  <EtiquetaChips tags={entry.tags} max={6} />
                </td>
                <td {...inerte} className="py-px pr-1 pl-1.5 text-right lg:pl-2.5">
                  <div className="flex justify-end">
                    {/* En el celular no cabe la píldora: el menú compacto (el estado ya lo dice la sección) */}
                    <span className="lg:hidden">
                      <StatusMenu entry={entry} variant="icono" onStatus={(s) => onStatus(entry, s)} onRemove={() => onRemove(entry)} onTags={() => onTags(entry)} />
                    </span>
                    <span className="max-lg:hidden">
                      <StatusMenu entry={entry} onStatus={(s) => onStatus(entry, s)} onRemove={() => onRemove(entry)} onTags={() => onTags(entry)} />
                    </span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
