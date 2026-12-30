import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Seda } from "@/components/ui/Seda";
import { activityQuery } from "@/features/actividad/actividad";
import { ActividadLista, visiblesCount } from "@/features/actividad/components/ActividadLista";
import { toUserMessage } from "@/lib/errors";
import { useNow } from "@/lib/useNow";
import { useGroup } from "./layout";

// F6 · Actividad (R-PL-22): las acciones del grupo por día, 100 por página con "Ver más". Escritorio: columna de 720 px.

export function Actividad() {
  const { detail, me } = useGroup();
  const g = detail.group.id;
  const q = useInfiniteQuery(activityQuery(g));
  const now = useNow();
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const vacio = q.isSuccess && visiblesCount(rows) === 0 && !q.hasNextPage;

  return (
    <main className="mx-auto flex w-full max-w-[720px] flex-col gap-2 px-3.5 pt-3.5 pb-[calc(116px+env(safe-area-inset-bottom))] lg:px-0 lg:pt-10 lg:pb-10">
      <header className="flex items-center gap-3 pb-1">
        <Link to={`/g/${g}/mas`} aria-label="Volver" className="flex size-[52px] items-center justify-center rounded-full bg-surface text-navy shadow-float lg:hidden">
          <ArrowLeft size={22} strokeWidth={2.4} aria-hidden="true" />
        </Link>
        <h1 className="m-0 font-display text-[26px] font-semibold lg:text-[32px]">Actividad</h1>
        {/* Una sola Seda por pantalla: sin actividad, la bitácora va en el estado vacío */}
        {!vacio && <Seda pose="bitacora" size={72} className="-my-3 ml-auto" />}
      </header>

      {q.isPending ? (
        <div role="status" aria-busy="true" aria-label="Cargando la actividad" className="flex flex-col gap-2">
          <div className="mx-2 mt-2 h-5 w-16 rounded-full bg-surface/70" />
          <div className="flex flex-col gap-1 rounded-[28px] bg-surface p-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex h-14 animate-pulse items-center gap-3 p-2">
                <div className="size-10 rounded-full bg-tint" />
                <div className="h-4 w-2/3 rounded-full bg-tint" />
              </div>
            ))}
          </div>
        </div>
      ) : !q.data ? (
        // Falló la primera página; si falla "Ver más", la lista ya cargada se mantiene (abajo)
        <Banner tone="error" action={<Button variant="link" size="sm" onClick={() => void q.refetch()}>Reintentar</Button>}>
          {toUserMessage(q.error)}
        </Banner>
      ) : vacio ? (
        <EmptyState pose="bitacora" title="Todavía no hay actividad">
          Aquí van a aparecer los recuerdos, planes y pelis que agreguen.
        </EmptyState>
      ) : (
        <>
          <ActividadLista rows={rows} groupId={g} members={detail.members} tz={me.profile.timezone} now={now} />
          {q.hasNextPage && (
            <div className="flex justify-center pt-2">
              <Button variant="secondary" onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage} aria-busy={q.isFetchingNextPage || undefined}>
                Ver más
              </Button>
            </div>
          )}
          {q.isFetchNextPageError && (
            <Banner tone="error" action={<Button variant="link" size="sm" onClick={() => void q.fetchNextPage()}>Reintentar</Button>}>
              {toUserMessage(q.error)}
            </Banner>
          )}
        </>
      )}
    </main>
  );
}
