import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Lock, Plus } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import type { LibraryResponse } from "@shared/api";
import { itemStatus, type ItemStatus, type MediaType } from "@shared/enums";
import { Sidebar } from "@/components/shell/Sidebar";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/Toast";
import { AgregarItem } from "@/features/catalogo/components/AgregarItem";
import { Ficha } from "@/features/catalogo/components/Ficha";
import { ManualItemForm } from "@/features/catalogo/components/ManualItemForm";
import { PosterCard } from "@/features/catalogo/components/PosterCard";
import { EstadoTabs, contarEstados } from "@/features/catalogo/components/EstadoTabs";
import { FiltrosLista } from "@/features/catalogo/components/FiltrosLista";
import { cumpleFiltros, filtrosAParams, generosDe, leerFiltros, type Filtros } from "@/features/catalogo/filtros";
import { SINGULAR, TABS, isMediaType } from "@/features/catalogo/estados";
import { destinoOptions, destinoValue, type Destino } from "@/features/catalogo/mutations";
import { libraryQuery } from "@/features/catalogo/queries";
import { groupDetailQuery } from "@/features/grupos/queries";
import { cn } from "@/lib/cn";
import { toUserMessage } from "@/lib/errors";
import { qk } from "@/lib/query";
import { fetchMe } from "@/lib/session";
import { useDesktop } from "@/lib/useDesktop";

// D5 · Mi biblioteca (R-CA-11..13). Privada: solo lo mío, nada pasa por el GroupRoom. Tipo, pestaña de estado y
// filtros van en la URL (?tipo=&estado=&g=&mia=, T-70). En móvil cada tarjeta abre la ficha (/item/:id); en escritorio la ficha se abre en el
// panel derecho (?item=). Como Mi cuenta, en escritorio va con la barra lateral del último grupo.

const isStatus = (v: string | null): v is ItemStatus => (itemStatus as readonly string[]).includes(v ?? "");

type LibraryItem = LibraryResponse["items"][number];

/** Pestaña de estado (null = Todos, también los sin estado) y filtros; "Evaluadas" = con nota, tenga o no estado (R-CA-12, T-68, T-70) */
export const cumple = (estado: ItemStatus | null, filtros: Filtros) => (i: LibraryItem) =>
  (estado === null || i.status === estado) && cumpleFiltros(filtros)({ genres: i.item.genres, myRating: i.rating });

const DESTINO_BIBLIOTECA = destinoValue({ kind: "library" });

export function Biblioteca() {
  const desktop = useDesktop();
  const [params, setParams] = useSearchParams();
  const tipoParam = params.get("tipo");
  const tipo: MediaType = isMediaType(tipoParam) ? tipoParam : "movie";
  const estadoParam = params.get("estado");
  const estado = isStatus(estadoParam) ? estadoParam : null;
  const filtros = leerFiltros(params);
  const agregar = params.get("agregar");

  const me = useQuery({ queryKey: qk.me, queryFn: fetchMe });
  const grupo = me.data && (me.data.groups.find((g) => g.id === me.data.profile.lastGroupId) ?? me.data.groups[0]);
  const detail = useQuery({ ...groupDetailQuery(grupo?.id ?? ""), enabled: Boolean(grupo) });
  const list = useQuery(libraryQuery(tipo));
  const todos = list.data?.items ?? [];
  const items = todos.filter(cumple(estado, filtros));
  // Escritorio: la ficha elegida o, si no eligió ninguna, la primera; "Cerrar ficha" deja el panel cerrado
  const elegido = desktop
    ? (items.find((i) => i.catalogItemId === params.get("item")) ?? (params.has("cerrada") ? undefined : items[0]))
    : undefined;

  const setParam = (changes: Record<string, string | null>) =>
    setParams(
      (p) => {
        for (const [k, v] of Object.entries(changes)) {
          if (v === null) p.delete(k);
          else p.set(k, v);
        }
        return p;
      },
      { replace: true },
    );

  const agregado = (t: MediaType, destino: Destino) => {
    setParam({ agregar: null, texto: null, ...(destino.kind === "library" ? { tipo: t } : {}) });
    toast(destino.kind === "library" ? "Agregado a tu biblioteca" : "Agregado a la lista");
  };
  const destinos = destinoOptions(me.data?.groups ?? []);
  const abrirAgregar = () => setParam({ agregar: "buscar" });

  return (
    <div className="min-h-dvh bg-sky lg:flex lg:h-dvh lg:overflow-hidden">
      {detail.data && me.data && <Sidebar detail={detail.data} me={me.data} />}
      <div className={cn("flex min-w-0 flex-1 lg:grid lg:min-h-0", elegido && "lg:grid-cols-[minmax(0,1fr)_440px]")}>
        <main className="relative flex min-w-0 flex-1 flex-col gap-3 overflow-x-clip px-3.5 pt-3.5 pb-28 lg:min-h-0 lg:gap-4 lg:overflow-y-auto lg:pt-6 lg:pr-6 lg:pb-6 lg:pl-7">
          <div aria-hidden="true" className="pointer-events-none absolute -top-[60px] -left-[70px] h-[210px] w-[230px] rounded-full bg-lilac lg:hidden" />
          <header className="relative flex items-center gap-2.5 lg:gap-3.5">
            <Link
              to={grupo ? `/g/${grupo.id}/mas` : "/inicio"}
              aria-label="Volver"
              className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-surface text-navy shadow-card lg:hidden"
            >
              <ArrowLeft size={22} strokeWidth={2.6} aria-hidden="true" />
            </Link>
            <div className="flex flex-col lg:flex-row lg:items-center lg:gap-3.5">
              <h1 className="m-0 font-display text-[28px] leading-[1.1] font-semibold lg:text-[32px]">
                Mi <em className="font-accent font-normal text-coral">biblioteca</em>
              </h1>
              <span className="flex items-center gap-1 text-[13px] font-extrabold text-navy-2 lg:gap-1.5 lg:rounded-[14px] lg:bg-surface lg:px-3 lg:py-1.5 lg:text-ink-soft">
                <Lock size={14} strokeWidth={2.6} aria-hidden="true" />
                <span className="lg:hidden">Privada: solo tú la ves</span>
                <span className="hidden lg:inline">Solo tú la ves</span>
              </span>
            </div>
            {/* Como en la lista del grupo; aquí el destino por defecto es Mi biblioteca (T-67) */}
            <div className="ml-auto hidden lg:block">
              <Button size="lg" icon={<Plus size={20} strokeWidth={2.8} aria-hidden="true" />} onClick={abrirAgregar}>
                Agregar {SINGULAR[tipo]}
              </Button>
            </div>
          </header>

          <div className="relative flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:gap-2.5">
            <SegmentedControl
              role="tablist"
              label="Tipo"
              segments={TABS}
              value={tipo}
              onChange={(t) => setParam({ tipo: t, item: null, cerrada: null })}
              className="grid w-full grid-cols-4 lg:w-[380px]"
            />
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-2.5">
              <EstadoTabs
                tipo={tipo}
                value={estado}
                onChange={(s) => setParam({ estado: s, item: null, cerrada: null })}
                counts={list.data ? contarEstados(todos.filter(cumple(null, filtros))) : undefined}
              />
              <FiltrosLista filtros={filtros} onChange={(f) => setParam({ ...filtrosAParams(f), item: null, cerrada: null })} generos={generosDe(todos.map((i) => i.item))} />
            </div>
          </div>

          {list.isError ? (
            <Banner
              tone="error"
              action={
                <Button variant="link" size="sm" onClick={() => void list.refetch()}>
                  Reintentar
                </Button>
              }
            >
              {toUserMessage(list.error)}
            </Banner>
          ) : list.isPending ? (
            <Grilla>
              {[0, 1, 2, 3].map((i) => (
                <li key={i} aria-hidden="true" className="h-[290px] animate-pulse rounded-[26px] bg-surface" />
              ))}
            </Grilla>
          ) : todos.length === 0 ? (
            <EmptyState
              pose="sonadora"
              title="Tu biblioteca está vacía"
              action={
                <Button size="lg" icon={<Plus size={20} strokeWidth={2.8} aria-hidden="true" />} onClick={abrirAgregar}>
                  Agregar algo
                </Button>
              }
            >
              Lo que evalúes o guardes para ti aparecerá aquí.
            </EmptyState>
          ) : items.length === 0 ? (
            <p className="m-0 px-1.5 py-6 text-center text-[15px] font-semibold text-ink-soft">No hay nada con estos filtros.</p>
          ) : (
            <Grilla>
              {items.map((i) => (
                <li key={i.catalogItemId} className="flex">
                  <PosterCard
                    to={desktop ? `?${conItem(params, i.catalogItemId)}` : `/item/${i.catalogItemId}`}
                    replace={desktop}
                    current={elegido?.catalogItemId === i.catalogItemId}
                    title={i.item.title}
                    mediaType={i.item.mediaType}
                    imageUrl={i.customImageUrl ?? i.item.imageUrl}
                    status={i.status}
                    rating={i.rating}
                    ratingCustom={i.ratingCustom}
                  />
                </li>
              ))}
            </Grilla>
          )}
        </main>

        {todos.length > 0 && (
          <div className="fixed right-3.5 bottom-[calc(20px+env(safe-area-inset-bottom))] z-20 lg:hidden">
            <Button size="lg" icon={<Plus size={20} strokeWidth={2.8} aria-hidden="true" />} onClick={abrirAgregar}>
              Agregar
            </Button>
          </div>
        )}

        {elegido && (
          <aside aria-label="Ficha" className="m-3.5 ml-0 hidden min-h-0 overflow-hidden rounded-[34px] bg-surface shadow-card lg:block">
            <Ficha key={elegido.catalogItemId} catalogItemId={elegido.catalogItemId} variant="panel" onClose={() => setParam({ item: null, cerrada: "1" })} />
          </aside>
        )}
      </div>

      {agregar === "buscar" && (
        <AgregarItem
          destinos={destinos}
          initialDestino={DESTINO_BIBLIOTECA}
          initialType={tipo}
          desktop={desktop}
          onClose={() => setParam({ agregar: null })}
          onManual={(t, texto) => setParam({ agregar: "manual", tipo: t, texto: texto || null })}
          onAdded={agregado}
        />
      )}
      {agregar === "manual" && (
        <ManualItemForm
          destinos={destinos}
          initialDestino={DESTINO_BIBLIOTECA}
          initialType={tipo}
          initialTitle={params.get("texto") ?? ""}
          desktop={desktop}
          onClose={() => setParam({ agregar: null, texto: null })}
          onAdded={agregado}
        />
      )}
    </div>
  );
}

function conItem(params: URLSearchParams, id: string) {
  const p = new URLSearchParams(params);
  p.set("item", id);
  return p.toString();
}

function Grilla({ children }: { children: ReactNode }) {
  return <ul className="relative m-0 grid list-none grid-cols-2 gap-3 p-0 lg:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] lg:gap-3.5">{children}</ul>;
}
