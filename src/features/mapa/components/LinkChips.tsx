import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Film, Gamepad2, MapPin, Plus, Sparkles, Tv } from "lucide-react";
import type { MediaType } from "@shared/enums";
import { AddChip, Chip } from "@/components/ui/Chip";
import { Poster } from "@/components/ui/Poster";
import { AgregarItem } from "@/features/catalogo/components/AgregarItem";
import { ManualItemForm } from "@/features/catalogo/components/ManualItemForm";
import { destinoValue, type Agregado, type Destino } from "@/features/catalogo/mutations";
import { cn } from "@/lib/cn";
import { qk } from "@/lib/query";
import { fetchMe } from "@/lib/session";
import { useDesktop } from "@/lib/useDesktop";
import type { DraftLink } from "../mutations";
import { groupItemsQuery } from "../queries";

// Vínculos de un recuerdo (R-MR-19, R-MR-20): chips de lugares e items, y el buscador combinado de C4.
// Desde el buscador, "Agregar algo nuevo a la lista" abre D3 (y D4) con destino el grupo y, al terminar,
// vincula el item creado (tarea 3.8).

const ICONS: Record<MediaType, typeof Film> = { movie: Film, series: Tv, anime: Sparkles, game: Gamepad2 };

export function MediaIcon({ type, size = 16 }: { type: MediaType; size?: number }) {
  const Icon = ICONS[type];
  return <Icon size={size} strokeWidth={2.4} />;
}

/** Máximo de cada tipo en la interfaz (R-MR-19) */
const MAX_EACH = 20;

export function LinkChip({ link, onRemove }: { link: DraftLink; onRemove?: () => void }) {
  if (link.kind === "place") {
    return (
      <Chip kind="place" onRemove={onRemove}>
        {link.text}
      </Chip>
    );
  }
  return (
    <Chip kind="item" icon={<MediaIcon type={link.mediaType} />} onRemove={onRemove}>
      {link.removed ? `${link.title} (quitado de la lista)` : link.title}
    </Chip>
  );
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

type EditorProps = { groupId: string; links: DraftLink[]; onChange: (links: DraftLink[]) => void; onSurface: boolean };

type Nuevo = { modo: "buscar" } | { modo: "manual"; tipo: MediaType; texto: string };

/** "Lugares, pelis o juegos": chips con quitar + "Agregar", que abre el buscador combinado */
export function LinksEditor({ groupId, links, onChange, onSurface }: EditorProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [nuevo, setNuevo] = useState<Nuevo | null>(null);
  const desktop = useDesktop();
  const items = useQuery({ ...groupItemsQuery(groupId), enabled: open });
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe, enabled: nuevo !== null });
  // Solo la lista de este grupo: lo que se agregue aquí es para vincularlo al recuerdo
  const destino = destinoValue({ kind: "group", groupId });
  const destinos = [{ value: destino, label: `Lista de ${me.data?.groups.find((g) => g.id === groupId)?.name ?? "este grupo"}` }];

  const places = links.filter((l) => l.kind === "place").length;
  const linkedItems = links.filter((l) => l.kind === "item").length;
  const q = plain(text.trim());

  const matches = useMemo(() => {
    const taken = new Set(links.flatMap((l) => (l.kind === "item" ? [l.groupItemId] : [])));
    return (items.data?.items ?? []).filter((gi) => !taken.has(gi.id) && (!q || plain(gi.item.title).includes(q))).slice(0, 8);
  }, [items.data, links, q]);

  const place = text.trim().slice(0, 80);
  const placeTaken = links.some((l) => l.kind === "place" && plain(l.text) === plain(place));

  const add = (link: DraftLink) => {
    onChange([...links, link]);
    setText("");
    setOpen(false);
  };

  const agregado = (mediaType: MediaType, d: Destino, { groupItemId, title }: Agregado) => {
    setNuevo(null);
    if (d.kind === "group" && d.groupId === groupId && groupItemId && linkedItems < MAX_EACH) {
      add({ kind: "item", groupItemId, title, mediaType });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[15px] font-extrabold">Lugares, pelis o juegos</span>
      <div className="flex flex-wrap items-center gap-2">
        {links.map((l, i) => (
          <LinkChip key={l.kind === "item" ? l.groupItemId : `p-${l.text}`} link={l} onRemove={() => onChange(links.filter((_, j) => j !== i))} />
        ))}
        {!open && <AddChip onClick={() => setOpen(true)} />}
      </div>
      {open && (
        <div className={cn("flex flex-col gap-2 rounded-[22px] p-2", onSurface ? "bg-sky" : "bg-surface shadow-card")}>
          <label className="sr-only" htmlFor={`${groupId}-vinculo`}>
            Buscar en la lista o escribir un lugar
          </label>
          <input
            id={`${groupId}-vinculo`}
            autoFocus
            value={text}
            maxLength={80}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                setOpen(false);
              }
              if (e.key === "Enter") {
                e.preventDefault();
                if (place && !placeTaken && places < MAX_EACH) add({ kind: "place", text: place });
              }
            }}
            placeholder="Buscar en la lista o escribir un lugar"
            className={cn("h-12 rounded-input border-2 border-transparent px-4", onSurface ? "bg-surface" : "bg-sky", " text-base font-semibold text-navy outline-none placeholder:text-ink-soft focus:border-royal")}
          />
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {place && !placeTaken && places < MAX_EACH && (
              <li>
                <Option onClick={() => add({ kind: "place", text: place })} icon={<MapPin size={16} strokeWidth={2.4} />}>
                  Agregar lugar: {place}
                </Option>
              </li>
            )}
            {linkedItems < MAX_EACH &&
              matches.map((gi) => (
                <li key={gi.id}>
                  <Option
                    onClick={() => add({ kind: "item", groupItemId: gi.id, title: gi.item.title, mediaType: gi.item.mediaType })}
                    icon={
                      <Poster
                        title={gi.item.title}
                        src={gi.customImageUrl ?? gi.item.imageUrl}
                        width={32}
                        height={48}
                        className="h-12 w-8 rounded-[8px]"
                        titleClassName="sr-only"
                      />
                    }
                  >
                    {gi.item.title}
                    {gi.item.year ? <span className="font-semibold text-ink-soft"> · {gi.item.year}</span> : null}
                  </Option>
                </li>
              ))}
            {linkedItems < MAX_EACH && (
              <li>
                <Option onClick={() => setNuevo({ modo: "buscar" })} icon={<Plus size={16} strokeWidth={2.8} />}>
                  Agregar algo nuevo a la lista
                </Option>
              </li>
            )}
          </ul>
          <button type="button" onClick={() => setOpen(false)} className="h-11 self-end rounded-full px-4 text-[15px] font-extrabold text-royal cursor-pointer">
            Listo
          </button>
        </div>
      )}
      {nuevo?.modo === "buscar" && (
        <AgregarItem
          destinos={destinos}
          initialDestino={destino}
          initialType="movie"
          desktop={desktop}
          onClose={() => setNuevo(null)}
          onManual={(tipo, texto) => setNuevo({ modo: "manual", tipo, texto })}
          onAdded={agregado}
        />
      )}
      {nuevo?.modo === "manual" && (
        <ManualItemForm
          destinos={destinos}
          initialDestino={destino}
          initialType={nuevo.tipo}
          initialTitle={nuevo.texto}
          desktop={desktop}
          onClose={() => setNuevo(null)}
          onAdded={agregado}
        />
      )}
    </div>
  );
}

function Option({ onClick, icon, children }: { onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-left text-[15px] font-bold text-navy hover:bg-tint focus-visible:bg-tint"
    >
      <span aria-hidden="true" className="inline-flex shrink-0">
        {icon}
      </span>
      <span className="min-w-0 truncate">{children}</span>
    </button>
  );
}
