import { useQuery } from "@tanstack/react-query";
import { recentActivityQuery } from "@/features/actividad/actividad";
import { ActividadLista } from "@/features/actividad/components/ActividadLista";
import { CalendarHeart, Clapperboard, Image, Images, Spline } from "lucide-react";
import { useParams, useSearchParams } from "react-router";
import { GroupSwitcher } from "@/components/shell/GroupSwitcher";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Seda } from "@/components/ui/Seda";
import { FILTROS, isTrashTipo, trashMeta, trashQuery, trashTitle, useRestore, type TrashItem } from "@/features/papelera/papelera";
import { cn } from "@/lib/cn";
import { toUserMessage } from "@/lib/errors";
import { useDesktop } from "@/lib/useDesktop";
import { useNow } from "@/lib/useNow";
import { useGroup } from "./layout";

// F5 · Papelera (R-MR-26): todo lo borrado del grupo, filtrable por tipo, con "Restaurar". Un hilo con un
// recuerdo borrado o una foto de un recuerdo borrado no se puede restaurar todavía (R-MR-09).

const ICONO: Record<TrashItem["type"], { bg: string; icon: typeof Image }> = {
  memory: { bg: "bg-pink", icon: Images },
  photo: { bg: "bg-blue-tint", icon: Image },
  edge: { bg: "bg-cream", icon: Spline },
  item: { bg: "bg-lilac", icon: Clapperboard },
  plan: { bg: "bg-mint", icon: CalendarHeart },
};

export function Papelera() {
  const groupId = useParams().groupId ?? "";
  const { detail, me } = useGroup();
  const [params, setParams] = useSearchParams();
  const tipoParam = params.get("tipo");
  const tipo = isTrashTipo(tipoParam) ? tipoParam : null;
  const trash = useQuery(trashQuery(groupId, tipo));
  const restore = useRestore(groupId);

  const desktop = useDesktop();

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-5 lg:px-7 lg:py-[26px]">
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-3.5 pt-3.5 pb-[calc(116px+env(safe-area-inset-bottom))] lg:mx-0 lg:max-w-none lg:p-0">
      <div className="lg:hidden">
        <GroupSwitcher detail={detail} groups={me.groups} variant="mobile" />
      </div>
      <h1 className="m-0 px-1 font-display text-[26px] leading-tight font-semibold lg:text-[30px]">Papelera</h1>
      <div className="flex items-center gap-3 rounded-[26px] bg-mint px-4 py-3">
        <Seda pose="hola" size={58} className="shrink-0" />
        <span className="text-[15px] leading-[1.4] font-bold text-success">Aquí nada se pierde. Puedes restaurar cualquier cosa cuando quieras.</span>
      </div>
      <div role="group" aria-label="Filtrar por tipo" className="-mx-3.5 flex gap-2 overflow-x-auto px-3.5 pb-1 lg:mx-0 lg:flex-wrap lg:px-0">
        {FILTROS.map((f) => {
          const on = f.value === tipo;
          return (
            <button
              key={f.label}
              type="button"
              aria-pressed={on}
              onClick={() =>
                setParams(
                  (p) => {
                    if (f.value) p.set("tipo", f.value);
                    else p.delete("tipo");
                    return p;
                  },
                  { replace: true },
                )
              }
              className={cn(
                "relative h-10 shrink-0 cursor-pointer rounded-full px-3.5 text-sm font-extrabold after:absolute after:-inset-0.5 after:content-['']",
                on ? "bg-navy text-white" : "bg-surface text-navy",
              )}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {trash.isError ? (
        <Banner
          tone="error"
          action={
            <Button variant="link" size="sm" onClick={() => void trash.refetch()}>
              Reintentar
            </Button>
          }
        >
          {toUserMessage(trash.error)}
        </Banner>
      ) : trash.isPending ? (
        <div aria-hidden="true" className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex h-[76px] animate-pulse items-center gap-3 rounded-[26px] bg-surface p-2">
              <div className="size-[60px] rounded-[20px] bg-tint" />
              <div className="h-4 w-1/2 rounded-full bg-tint" />
            </div>
          ))}
        </div>
      ) : trash.data.items.length === 0 ? (
        <EmptyState pose="papelera" size={320} title="La papelera está vacía" tone="surface" />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {trash.data.items.map((t) => (
            <Fila
              key={`${t.type}-${t.id}`}
              item={t}
              meta={trashMeta(t, me.profile.timezone)}
              restoring={restore.isPending && restore.variables.id === t.id}
              onRestore={() => restore.mutate(t)}
            />
          ))}
        </ul>
      )}
    </main>
    {desktop && <ActividadReciente groupId={groupId} />}
    </div>
  );
}

/** Escritorio (mockup PapeleraEscritorioB): las últimas 20 acciones del grupo junto a la papelera (F6) */
function ActividadReciente({ groupId }: { groupId: string }) {
  const { detail, me } = useGroup();
  const q = useQuery(recentActivityQuery(groupId));
  const now = useNow();
  return (
    <aside aria-labelledby="actividad-reciente" className="flex min-w-0 flex-col gap-1">
      <h2 id="actividad-reciente" className="mx-1.5 mt-0 mb-1 font-display text-[26px] font-semibold">
        Actividad
      </h2>
      {q.isError ? (
        <Banner tone="error" action={<Button variant="link" size="sm" onClick={() => void q.refetch()}>Reintentar</Button>}>
          {toUserMessage(q.error)}
        </Banner>
      ) : q.isPending ? (
        <div aria-hidden="true" className="flex flex-col gap-1">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex h-14 animate-pulse items-center gap-3 p-2">
              <div className="size-10 rounded-full bg-surface" />
              <div className="h-4 w-2/3 rounded-full bg-surface" />
            </div>
          ))}
        </div>
      ) : q.data.items.length === 0 ? (
        // Sin Seda: la papelera de al lado ya tiene una (sistema-visual §8)
        <p className="mx-1.5 my-0 text-[15px] text-ink-soft">Todavía no hay actividad.</p>
      ) : (
        <ActividadLista rows={q.data.items} groupId={groupId} members={detail.members} tz={me.profile.timezone} now={now} card={false} />
      )}
    </aside>
  );
}

function Fila({ item, meta, restoring, onRestore }: { item: TrashItem; meta: string; restoring: boolean; onRestore: () => void }) {
  const { bg, icon: Icon } = ICONO[item.type];
  const helpId = `ayuda-${item.id}`;
  return (
    <li className="flex items-center gap-3 rounded-[26px] bg-surface p-2 pr-3">
      {item.thumbUrl ? (
        <img src={item.thumbUrl} alt="" className="size-[60px] shrink-0 rounded-[20px] bg-tint object-cover" />
      ) : (
        <span aria-hidden="true" className={cn("flex size-[60px] shrink-0 items-center justify-center rounded-[20px] text-navy", bg)}>
          <Icon size={24} strokeWidth={2.4} />
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] font-extrabold break-words">{trashTitle(item)}</span>
        <span className="text-[13px] font-bold text-ink-soft">{meta}</span>
        {item.blocked && (
          <span id={helpId} className="text-[13px] font-bold text-amber-text">
            Primero restaura el recuerdo
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={onRestore}
        disabled={item.blocked || restoring}
        aria-describedby={item.blocked ? helpId : undefined}
        aria-busy={restoring || undefined}
        className="h-11 shrink-0 cursor-pointer rounded-full bg-cream px-3.5 text-sm font-extrabold text-navy disabled:cursor-not-allowed disabled:bg-tint disabled:text-ink-soft"
      >
        Restaurar
      </button>
    </li>
  );
}
