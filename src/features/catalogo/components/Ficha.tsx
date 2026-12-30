import { useId, useState, type ReactNode } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Lock, MoreHorizontal, Trash2, X } from "lucide-react";
import { Link } from "react-router";
import type { ItemDetailResponse } from "@shared/api";
import type { ItemStatus, MediaType } from "@shared/enums";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Poster } from "@/components/ui/Poster";
import { GlobalRating, GroupAverage, StarRating } from "@/components/ui/StarRating";
import { StatusPill } from "@/components/ui/StatusPill";
import { cn } from "@/lib/cn";
import { ApiError, toUserMessage } from "@/lib/errors";
import { fechaDeInstante, mediodiaEn, todayIn } from "@/lib/fechas";
import { qk } from "@/lib/query";
import { fetchMe } from "@/lib/session";
import { STATUS_OPTIONS, statusLabel } from "../estados";
import { useLibraryNotes, useLibraryStatus, useRateFromFicha, useRateSeason, useRemoveFromLibrary, useSetDoneAt, useTakeToGroup } from "../mutations";
import { itemDetailQuery } from "../queries";
import { Atribucion } from "./Atribucion";
import { GeneroChips } from "./GeneroChips";
import { alcance } from "./MiNota";
import { FueraDeEscala, Temporadas } from "./NotaEspecial";

// D2 · Ficha del item (R-CA-10..14, R-CA-19..22). Todo lo de "Tu nota", "En tu biblioteca" y "Notas privadas"
// es solo mío (DB-T05); "En tus grupos" muestra estado y promedio de cada grupo donde está el item.
// `page`: pantalla completa (móvil, /item/:id). `panel`: panel derecho de la biblioteca en escritorio (D5).

const TIPO: Record<MediaType, string> = { movie: "Peli", series: "Serie", anime: "Anime", game: "Juego" };

// Segmento activo con los colores de la píldora de estado (§7.6)
const ACTIVO: Record<ItemStatus, string> = {
  pending: "bg-blue-tint text-navy",
  in_progress: "bg-cream text-amber-dark",
  done: "bg-mint text-success",
};

type Props = {
  catalogItemId: string;
  variant: "page" | "panel";
  /** Volver (página) o cerrar el panel */
  onClose: () => void;
};

export function Ficha({ catalogItemId, variant, onClose }: Props) {
  const detail = useQuery(itemDetailQuery(catalogItemId));

  if (detail.isPending) return <FichaEsqueleto variant={variant} />;
  if (detail.isError) {
    const noExiste = detail.error instanceof ApiError && detail.error.status === 404;
    return (
      <div className="flex flex-col gap-4 p-4">
        <CerrarBoton variant={variant} onClose={onClose} />
        {noExiste ? (
          <EmptyState pose="lupa" title="No encontramos este item" />
        ) : (
          <Banner
            tone="error"
            action={
              <Button variant="link" size="sm" onClick={() => void detail.refetch()}>
                Reintentar
              </Button>
            }
          >
            {toUserMessage(detail.error)}
          </Banner>
        )}
      </div>
    );
  }
  return <FichaContenido data={detail.data} variant={variant} onClose={onClose} />;
}

function CerrarBoton({ variant, onClose }: Pick<Props, "variant" | "onClose">) {
  return variant === "page" ? (
    <button type="button" aria-label="Volver" onClick={onClose} className="flex size-[52px] cursor-pointer items-center justify-center rounded-full bg-surface text-navy shadow-card">
      <ArrowLeft size={22} strokeWidth={2.8} aria-hidden="true" />
    </button>
  ) : (
    <button type="button" aria-label="Cerrar ficha" onClick={onClose} className="flex size-[46px] cursor-pointer items-center justify-center rounded-full bg-surface text-navy">
      <X size={22} strokeWidth={2.6} aria-hidden="true" />
    </button>
  );
}

function FichaContenido({ data, variant, onClose }: { data: ItemDetailResponse } & Pick<Props, "variant" | "onClose">) {
  const { item, mine } = data;
  const page = variant === "page";
  const rate = useRateFromFicha(item.id);
  const rateSeason = useRateSeason(item.id);
  const conTemporadas = item.mediaType === "series" || item.mediaType === "anime";
  const porTemporadas = mine.seasons.length > 0;
  const status = useLibraryStatus(item.id);
  const remove = useRemoveFromLibrary(item.id);
  const [confirmar, setConfirmar] = useState(false);
  const image = mine.customImageUrl ?? item.imageUrl;
  const Title = page ? "h1" : "h2";

  return (
    <div className={cn("flex min-h-0 flex-col", page ? "min-h-dvh bg-sky" : "h-full overflow-hidden bg-surface")}>
      <header className={cn("relative shrink-0 overflow-hidden bg-cream", page ? "rounded-b-[40px] px-4 pt-3.5 pb-[22px]" : "rounded-b-[36px] px-[22px] pt-[18px] pb-[22px]")}>
        <div aria-hidden="true" className={cn("pointer-events-none absolute rounded-full bg-pink", page ? "top-[30px] -right-[50px] size-[180px]" : "top-5 -right-10 size-[170px]")} />
        <div className={cn("relative flex", page ? "justify-between" : "justify-end gap-2")}>
          {page && <CerrarBoton variant={variant} onClose={onClose} />}
          {mine.inLibrary && <MasAcciones page={page} onQuitar={() => setConfirmar(true)} />}
          {!page && <CerrarBoton variant={variant} onClose={onClose} />}
        </div>
        <div className={cn("relative flex gap-4", page ? "mt-3.5" : "mt-1")}>
          <Poster
            title={item.title}
            src={image}
            width={116}
            height={174}
            className={cn("-rotate-3 rounded-[22px] shadow-polaroid", page ? "h-[174px] w-[116px]" : "h-[165px] w-[110px]")}
            titleClassName="text-base"
          />
          <div className="flex min-w-0 flex-col gap-1.5 pt-1.5">
            {page && <span className="self-start rounded-[12px] bg-surface px-2.5 py-1 text-xs font-extrabold text-navy">{TIPO[item.mediaType]}</span>}
            <Title className="m-0 font-display text-[26px] leading-[1.1] font-semibold break-words text-navy">{item.title}</Title>
            {item.originalTitle && <span className="text-sm font-bold text-navy-2 italic">{item.originalTitle}</span>}
            {item.year && <span className="text-sm font-bold text-navy-2">{item.year}</span>}
            <GeneroChips names={item.genres} max={4} />
            {item.globalRating5 !== null && <GlobalRating value={item.globalRating5} className="text-sm font-extrabold text-navy" />}
          </div>
        </div>
      </header>

      <div className={cn("flex min-h-0 flex-1 flex-col", page ? "gap-3.5 px-4 pt-[18px] pb-8" : "gap-4 overflow-y-auto px-[22px] py-5")}>
        <Seccion titulo="Tu nota" page={page} accion={mine.rating !== null && (
          <button type="button" onClick={() => rate.mutate(null)} className="h-9 cursor-pointer bg-transparent px-1 text-sm font-extrabold text-royal">
            Quitar
          </button>
        )}>
          <StarRating
            value={mine.rating}
            custom={mine.ratingCustom}
            onChange={(v) => rate.mutate({ rating: v })}
            label="Tu nota"
            size={page ? 46 : 40}
            disabled={porTemporadas}
          />
          {porTemporadas ? (
            <span className="text-[13px] font-semibold text-ink-soft">Es el promedio de tus temporadas.</span>
          ) : (
            <FueraDeEscala key={mine.ratingCustom ?? "sin"} custom={mine.ratingCustom} onSave={(v) => rate.mutate({ custom: v })} />
          )}
          {page && <span className="text-[13px] font-semibold text-ink-soft">{alcance(item.mediaType)}</span>}
        </Seccion>

        {conTemporadas && (
          <Seccion titulo="Tus temporadas" page={page}>
            <Temporadas seasons={mine.seasons} onRate={(season, rating) => rateSeason.mutate({ season, rating })} />
          </Seccion>
        )}

        <Seccion
          titulo={page ? "En tu biblioteca" : "Estado en tu biblioteca"}
          page={page}
          accion={page && (
            <span className="flex items-center gap-1 text-[13px] font-extrabold text-ink-soft">
              <Lock size={14} strokeWidth={2.6} aria-hidden="true" />
              Solo tú
            </span>
          )}
        >
          <EstadoBiblioteca mediaType={item.mediaType} value={mine.status} onChange={(s) => status.mutate(s)} />
        </Seccion>

        {item.overview && page && <p className="m-0 px-1.5 text-[15px] leading-normal text-navy-2">{item.overview}</p>}

        <EnTusGrupos data={data} page={page} />

        <NotasPrivadas key={`${item.id}:${mine.notes ?? ""}`} catalogItemId={item.id} initial={mine.notes ?? ""} page={page} />

        <Atribucion source={item.source} completa className="px-1.5" />
      </div>

      <Dialog
        open={confirmar}
        onOpenChange={setConfirmar}
        alert
        width="sm"
        title="¿Quitar de tu biblioteca?"
        description="Tu nota se mantiene en tus grupos."
        footer={
          <>
            <DialogClose asChild>
              <Button variant="secondary" size="lg" onSurface>
                Cancelar
              </Button>
            </DialogClose>
            <Button
              variant="danger"
              size="lg"
              onClick={() => {
                setConfirmar(false);
                remove.mutate(undefined);
              }}
            >
              Quitar
            </Button>
          </>
        }
      />
    </div>
  );
}

function Seccion({ titulo, page, accion, children }: { titulo: string; page: boolean; accion?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-2.5", page && "rounded-card bg-surface px-[18px] py-4 shadow-card")}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={id} className={cn("m-0 font-display font-semibold text-navy", page ? "text-[19px]" : "text-lg")}>
          {titulo}
        </h2>
        {accion}
      </div>
      {children}
    </section>
  );
}

/** Pendiente | Viendo | Vista: tocar el activo lo desmarca (sin estado). Radiogroup con flechas. */
function EstadoBiblioteca({ mediaType, value, onChange }: { mediaType: MediaType; value: ItemStatus | null; onChange: (s: ItemStatus | null) => void }) {
  return (
    <div role="radiogroup" aria-label="Estado en tu biblioteca" className="grid grid-cols-3 gap-1 rounded-[24px] bg-sky p-[5px]">
      {STATUS_OPTIONS.map((s, i) => {
        const on = value === s;
        return (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (value === null && i === 0) ? 0 : -1}
            onClick={() => onChange(on ? null : s)}
            onKeyDown={(e) => {
              const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
              if (!d) return;
              e.preventDefault();
              const next = STATUS_OPTIONS[(i + d + STATUS_OPTIONS.length) % STATUS_OPTIONS.length];
              if (next) {
                onChange(next);
                (e.currentTarget.parentElement?.children[STATUS_OPTIONS.indexOf(next)] as HTMLElement | undefined)?.focus();
              }
            }}
            className={cn(
              "h-[42px] cursor-pointer rounded-full px-2 text-[15px] text-navy transition-colors duration-(--duration-fast)",
              on ? cn("font-extrabold", ACTIVO[s]) : "bg-transparent font-bold",
            )}
          >
            {statusLabel(s, mediaType)}
          </button>
        );
      })}
    </div>
  );
}

function EnTusGrupos({ data, page }: { data: ItemDetailResponse; page: boolean }) {
  const { item, groups } = data;
  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const llevar = useTakeToGroup(item.id);
  const fecha = useSetDoneAt(item.id);
  const tz = me.data?.profile.timezone ?? "UTC";
  const otros = (me.data?.groups ?? []).filter((g) => !groups.some((x) => x.groupId === g.id));
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className={cn("m-0 font-display font-semibold text-navy", page ? "mx-1.5 mt-1 text-[19px]" : "text-lg")}>
        En tus grupos
      </h2>
      {groups.length === 0 && <p className="m-0 px-1.5 text-[15px] font-semibold text-ink-soft">No está en ninguna lista de tus grupos.</p>}
      {groups.map((g) => (
        <div key={g.groupId} className="flex flex-col gap-1">
        <Link
          to={`/g/${g.groupId}/catalogo?tipo=${item.mediaType}`}
          className={cn(
            "flex min-h-11 items-center gap-3 rounded-[24px] px-4 py-3 text-navy no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-royal",
            page ? "bg-surface" : "rounded-[22px] bg-sky px-3.5",
          )}
        >
          <span className="min-w-0 flex-1 text-base font-extrabold break-words">{g.groupName}</span>
          <StatusPill tone={g.status} size="sm" className="text-[13px]">
            {statusLabel(g.status, item.mediaType)}
          </StatusPill>
          {g.groupAvg !== null ? <GroupAverage value={g.groupAvg} /> : <span className="text-[13px] font-extrabold text-ink-soft">sin promedio</span>}
        </Link>
          {/* T-97: cuándo se terminó en ese grupo; se puede poner o corregir (lo anterior a T-97 no tiene fecha) */}
          {g.status === "done" && (
            <label className="flex min-h-11 items-center justify-between gap-3 px-4 text-sm font-bold text-navy-2">
              {`${statusLabel("done", item.mediaType)} el`}
              <input
                type="date"
                min="1900-01-01"
                max={todayIn(tz)}
                value={g.doneAt !== null ? fechaDeInstante(g.doneAt, tz) : ""}
                disabled={fecha.isPending}
                onChange={(e) => {
                  if (e.target.value) fecha.mutate({ groupId: g.groupId, groupItemId: g.groupItemId, doneAt: mediodiaEn(e.target.value, tz) });
                }}
                className={cn("h-11 rounded-input px-3 text-[15px] font-bold text-navy", page ? "bg-surface" : "bg-sky")}
              />
            </label>
          )}
        </div>
      ))}
      {otros.length > 0 && (
        <Menu.Root>
          <Menu.Trigger
            disabled={llevar.isPending}
            className="h-12 cursor-pointer rounded-[24px] border-[2.5px] border-dashed border-dash bg-transparent text-[15px] font-extrabold text-navy"
          >
            Llevar a otro grupo
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align="center" sideOffset={6} className="z-40 min-w-60 rounded-input bg-surface p-1.5 shadow-dialog">
              {otros.map((g) => (
                <Menu.Item
                  key={g.id}
                  onSelect={() => llevar.mutate(g.id)}
                  className="flex min-h-11 cursor-pointer items-center rounded-[14px] px-3.5 text-base font-semibold text-navy outline-none data-highlighted:bg-sky"
                >
                  Lista de {g.name}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
    </section>
  );
}

/** Guarda al salir del campo si cambió (D2). Máximo 2000 caracteres (spec 03). Quien la usa le pone `key` con la
 * nota guardada: si llega otra desde el servidor, el campo se vuelve a montar con ella. */
function NotasPrivadas({ catalogItemId, initial, page }: { catalogItemId: string; initial: string; page: boolean }) {
  const [text, setText] = useState(initial);
  const save = useLibraryNotes(catalogItemId);
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-1.5", page && "rounded-card bg-surface px-[18px] py-4 shadow-card")}>
      <label htmlFor={id} className={cn("font-display font-semibold text-navy", page ? "text-[19px]" : "text-lg")}>
        Notas privadas
      </label>
      <textarea
        id={id}
        rows={2}
        maxLength={2000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text !== initial) save.mutate(text);
        }}
        className="resize-none rounded-input border-2 border-transparent bg-sky px-4 py-3 text-[15px] leading-normal text-navy outline-none! focus-visible:border-royal"
      />
    </div>
  );
}

function MasAcciones({ page, onQuitar }: { page: boolean; onQuitar: () => void }) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Más acciones"
        className={cn("flex cursor-pointer items-center justify-center rounded-full bg-surface text-navy", page ? "size-[52px] shadow-card" : "size-[46px]")}
      >
        <MoreHorizontal size={22} strokeWidth={2.8} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} className="z-40 min-w-56 rounded-input bg-surface p-1.5 shadow-dialog">
          <Menu.Item
            onSelect={onQuitar}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[14px] px-3.5 text-base font-bold text-coral-dark outline-none data-highlighted:bg-sky"
          >
            <Trash2 size={18} strokeWidth={2.4} aria-hidden="true" />
            Quitar de mi biblioteca
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

function FichaEsqueleto({ variant }: { variant: Props["variant"] }) {
  return (
    <div role="status" aria-busy="true" aria-label="Cargando" className={cn("flex animate-pulse flex-col", variant === "page" ? "min-h-dvh bg-sky" : "h-full bg-surface")}>
      <div className="flex h-[280px] gap-4 rounded-b-[40px] bg-cream px-4 pt-20">
        <div className="h-[174px] w-[116px] rounded-[22px] bg-surface/60" />
        <div className="flex flex-1 flex-col gap-2.5 pt-3">
          <div className="h-6 w-3/4 rounded-full bg-surface/60" />
          <div className="h-4 w-1/2 rounded-full bg-surface/60" />
        </div>
      </div>
      <div className="flex flex-col gap-3.5 px-4 pt-[18px]">
        <div className="h-[130px] rounded-card bg-surface" />
        <div className="h-[110px] rounded-card bg-surface" />
      </div>
    </div>
  );
}
