import { useState, type DragEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useParams, useSearchParams } from "react-router";
import { itemStatus, type ItemStatus, type MediaType } from "@shared/enums";
import { GroupSwitcher } from "@/components/shell/GroupSwitcher";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Seda, type SedaArte } from "@/components/ui/Seda";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/Toast";
import { DRAG_TYPE, ItemCard, ItemCardSkeleton, type Autor, type CardMember } from "@/features/catalogo/components/ItemCard";
import { AgregadoPorFiltro, ItemMini, ListaTabla, MINI_GRID, MiniSkeleton, VistaSelector } from "@/features/catalogo/components/Vistas";
import { useVista } from "@/features/catalogo/vista";
import { AgregarItem } from "@/features/catalogo/components/AgregarItem";
import { EstadoTabs, contarEstados } from "@/features/catalogo/components/EstadoTabs";
import { EditarEtiquetas, etiquetasDe } from "@/features/catalogo/components/Etiquetas";
import { FiltrosLista } from "@/features/catalogo/components/FiltrosLista";
import { BarraRuleta, BuscarEnLista, RuletaBoton, RuletaDialog, Seleccionable } from "@/features/catalogo/components/Ruleta";
import { coincide } from "@/features/catalogo/buscar";
import { SIN_FILTROS, cuantosFiltros, cumpleFiltros, filtrosAParams, generosDe, leerFiltros } from "@/features/catalogo/filtros";
import { ManualItemForm } from "@/features/catalogo/components/ManualItemForm";
import { SECTIONS, SINGULAR, TABS, emptySection, isMediaType, sectionTitle, statusLabel, verbo } from "@/features/catalogo/estados";
import { destinoOptions, destinoValue, useRateItem, useRemoveGroupItem, useSetItemStatus, type Destino } from "@/features/catalogo/mutations";
import { groupListQuery, type GroupItem } from "@/features/catalogo/queries";
import { cn } from "@/lib/cn";
import { toUserMessage } from "@/lib/errors";
import { useDesktop } from "@/lib/useDesktop";
import { useGroup } from "./layout";

// D1 · Lista del grupo, versión mínima de la Fase 2 (tarea 2.8): pestañas de tipo, secciones por estado
// (R-CA-17) y la píldora que cambia el estado o quita el item (R-CA-15). "Agregar" abre el buscador (D3,
// ?agregar=buscar) y desde ahí el alta manual (D4, ?agregar=manual). Cada tarjeta muestra la nota de cada
// integrante activo y el promedio; la mía se edita desde la tarjeta (R-CA-18, R-CA-19). En escritorio se
// arrastra una tarjeta entre columnas para cambiar el estado. Pestañas de estado (?estado=, T-68): "Todos" agrupa
// por secciones; cada estado muestra solo su sección, en grilla en escritorio. Filtros en la URL (T-70).
// Tres vistas (T-95): Miniaturas (principal), Detalles (ItemCard) y Lista (tabla; en escritorio las secciones
// van una debajo de otra porque la tabla no cabe en un tercio). Se ve quién agregó cada item y se filtra a la vista.
// Buscador (?q=, título, géneros y etiquetas) y ruleta (T-101): la ruleta entra en un modo de selección sobre la
// lista; "Girar" abre la rueda con los elegidos.

/** Seda sobre su ovillo en la sección vacía de cada estado (T-73) */
const SEDA_VACIA: Record<ItemStatus, SedaArte> = { in_progress: "ovillo-en-curso", pending: "ovillo-pendiente", done: "ovillo-terminado" };

const isStatus = (v: string | null): v is ItemStatus => (itemStatus as readonly string[]).includes(v ?? "");

export function Catalogo() {
  const groupId = useParams().groupId ?? "";
  const { detail, me } = useGroup();
  const desktop = useDesktop();
  const [params, setParams] = useSearchParams();
  const tipoParam = params.get("tipo");
  const tipo: MediaType = isMediaType(tipoParam) ? tipoParam : "movie";
  const agregar = params.get("agregar");
  const estadoParam = params.get("estado");
  const estado = isStatus(estadoParam) ? estadoParam : null;
  const secciones = estado ? [estado] : SECTIONS;
  const filtros = leerFiltros(params);
  const destinos = destinoOptions(me.groups);
  const destinoInicial = destinoValue({ kind: "group", groupId });
  const agregado = (t: MediaType, destino: Destino) => {
    setParam({ agregar: null, texto: null, ...(destino.kind === "group" && destino.groupId === groupId ? { tipo: t } : {}) });
    toast(destino.kind === "library" ? "Agregado a tu biblioteca" : "Agregado a la lista");
  };
  const list = useQuery(groupListQuery(groupId, tipo));
  const setStatus = useSetItemStatus(groupId, tipo);
  const remove = useRemoveGroupItem(groupId, tipo);
  const rate = useRateItem(groupId, tipo, me.user.id);
  // Integrantes activos con su color por orden de ingreso (§7.7); una cuenta desactivada no se muestra (R-CA-24)
  const todosMiembros: Autor[] = detail.members.map((m, i) => ({ userId: m.userId, name: m.displayName, avatarUrl: m.avatarUrl, colorIndex: i, deactivated: m.deactivated }));
  const members: CardMember[] = todosMiembros.filter((m) => !m.deactivated);
  // Quién agregó cada item (T-95): cualquier integrante, aunque su cuenta esté desactivada; si ya salió del grupo no hay avatar
  const autores = new Map(todosMiembros.map((m) => [m.userId, m]));
  const [vista, setVista] = useVista();
  // Escritorio: columna sobre la que se arrastra una tarjeta (D1)
  const [dropOn, setDropOn] = useState<ItemStatus | null>(null);
  // Modo ruleta (T-101): null fuera del modo; los elegidos se conservan aunque cambie la búsqueda
  // Se guarda con su tipo: cambiar de tipo sale del modo, porque la rueda es de un solo tipo
  const [modo, setModo] = useState<{ tipo: MediaType; ids: Set<string> } | null>(null);
  const elegidos = modo?.tipo === tipo ? modo.ids : null;
  const setElegidos = (ids: Set<string> | null) => setModo(ids ? { tipo, ids } : null);
  const [ruletaAbierta, setRuleta] = useState(false);
  const ruleta = ruletaAbierta && elegidos !== null;
  const seleccionando = elegidos !== null;
  const alternar = (id: string) => {
    const next = new Set(elegidos);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setElegidos(next);
  };

  function soltar(e: DragEvent, status: ItemStatus) {
    setDropOn(null);
    const id = e.dataTransfer.getData(DRAG_TYPE);
    const entry = list.data?.items.find((i) => i.id === id);
    if (entry && entry.status !== status) setStatus.mutate({ id, status });
  }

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

  const todos = list.data?.items ?? [];
  const q = params.get("q") ?? "";
  const buscando = q.trim() !== "";
  const busca = coincide(q);
  const visibles = todos.filter(
    (i) => busca(i) && cumpleFiltros(filtros)({ genres: i.item.genres, myRating: i.myRating, groupAvg: i.groupAvg, addedBy: i.addedBy, tags: i.tags }),
  );
  // Diálogo de etiquetas (R-CA-31): se guarda el id y el item sale de la lista, así se ve lo último guardado
  const [etiquetando, setEtiquetando] = useState<string | null>(null);
  const enEtiquetas = todos.find((i) => i.id === etiquetando) ?? null;
  const filtrando = cuantosFiltros(filtros) > 0;
  const filtrosLista = (
    <FiltrosLista filtros={filtros} onChange={(f) => setParam(filtrosAParams(f))} generos={generosDe(todos.map((i) => i.item))} enGrupo etiquetas={etiquetasDe(todos)} />
  );
  const bySection = (status: ItemStatus) => visibles.filter((i) => i.status === status);
  // Lo que se ve ahora (con la pestaña de estado): "Todos" de la barra de la ruleta elige esto
  const aLaVista = secciones.flatMap(bySection).map((i) => i.id);
  const enRueda = todos.filter((i) => elegidos?.has(i.id));
  const elegido = (id: string) => (elegidos ? elegidos.has(id) : null);
  const acciones = (entry: GroupItem) => ({
    onStatus: (status: ItemStatus) => setStatus.mutate({ id: entry.id, status }),
    onRemove: () => remove.mutate(entry.id),
    onTags: () => setEtiquetando(entry.id),
  });
  const mini = (entry: GroupItem) => (
    <li key={entry.id} className="min-w-0">
      <Seleccionable title={entry.item.title} elegido={elegido(entry.id)} onToggle={() => alternar(entry.id)} className="pb-2">
        <ItemMini entry={entry} autor={autores.get(entry.addedBy) ?? null} draggable={desktop && !seleccionando} {...acciones(entry)} />
      </Seleccionable>
    </li>
  );
  const card = (entry: GroupItem) => (
    <li key={entry.id}>
      <Seleccionable title={entry.item.title} elegido={elegido(entry.id)} onToggle={() => alternar(entry.id)}>
      <ItemCard
        entry={entry}
        autor={autores.get(entry.addedBy) ?? null}
        members={members}
        meId={me.user.id}
        draggable={desktop && !seleccionando}
        onRate={(rating) => rate.mutate({ catalogItemId: entry.item.id, rating })}
        onStatus={(status) => setStatus.mutate({ id: entry.id, status })}
        onRemove={() => remove.mutate(entry.id)}
        onTags={() => setEtiquetando(entry.id)}
      />
      </Seleccionable>
    </li>
  );

  return (
    <main className="relative mx-auto flex max-w-3xl flex-col gap-3.5 overflow-x-clip px-3.5 pt-3.5 pb-[calc(184px+env(safe-area-inset-bottom))] lg:max-w-none lg:gap-5 lg:px-7 lg:pt-7 lg:pb-7">
      <div aria-hidden="true" className="pointer-events-none absolute -top-12 -right-[70px] h-[220px] w-[240px] rounded-[52%_48%_44%_56%/50%_58%_42%_50%] bg-cream lg:hidden" />
      <div className="relative lg:hidden">
        <GroupSwitcher detail={detail} groups={me.groups} variant="mobile" />
      </div>
      <header className="relative flex flex-col gap-3.5 lg:flex-row lg:items-center lg:gap-6">
        <h1 className="m-0 mx-1 font-display text-[30px] leading-[1.1] font-semibold whitespace-nowrap lg:mx-0 lg:text-[32px]">
          Lo que queremos <em className="font-accent font-normal text-coral">{verbo(tipo)}</em>
        </h1>
        <SegmentedControl
          role="tablist"
          label="Tipo"
          segments={TABS}
          value={tipo}
          onChange={(t) => setParam({ tipo: t })}
          className="grid w-full grid-cols-4 shadow-card lg:w-[420px]"
        />
        {/* Button ya trae inline-flex y relative: la visibilidad y la posición van en un contenedor */}
        <div className="ml-auto hidden lg:block">
          <Button size="lg" icon={<Plus size={20} strokeWidth={2.8} aria-hidden="true" />} onClick={() => setParam({ agregar: "buscar" })}>
            Agregar {SINGULAR[tipo]}
          </Button>
        </div>
      </header>
      {/* Móvil: estados; ruleta, buscador y vista; Filtros y "Agregado por". Escritorio: estados y Filtros; "Agregado
          por", ruleta, buscador y vista (T-95, T-101). Filtros y "Agregado por" se dibujan una vez por tamaño. */}
      <div className="relative flex flex-col gap-2 lg:gap-2.5">
        <div className="flex flex-wrap items-center gap-2 lg:gap-2.5">
          <div className="w-full lg:w-auto">
            <EstadoTabs tipo={tipo} value={estado} onChange={(s) => setParam({ estado: s })} counts={list.data ? contarEstados(visibles) : undefined} />
          </div>
          <div className="max-lg:hidden">{filtrosLista}</div>
        </div>
        <div className="flex items-center gap-2 lg:gap-2.5">
          <AgregadoPorFiltro members={members} value={filtros.por} onChange={(por) => setParam({ por })} className="min-w-0 flex-1 max-lg:hidden" />
          <RuletaBoton on={seleccionando} onClick={() => setElegidos(seleccionando ? null : new Set())} />
          <BuscarEnLista value={q} onChange={(v) => setParam({ q: v || null })} className="flex-1 lg:w-[260px] lg:flex-none" />
          <VistaSelector value={vista} onChange={setVista} />
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          {filtrosLista}
          <AgregadoPorFiltro members={members} value={filtros.por} onChange={(por) => setParam({ por })} className="min-w-0 flex-1 max-lg:ml-0 max-lg:pl-0" />
        </div>
      </div>
      <EditarEtiquetas groupId={groupId} entry={enEtiquetas} sugerencias={etiquetasDe(todos)} onClose={() => setEtiquetando(null)} />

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
      ) : (filtrando || buscando) && list.data && !visibles.length ? (
        <div className="relative flex flex-col items-center gap-2 py-6 text-center">
          <p className="m-0 text-[15px] font-semibold text-ink-soft">{buscando ? `Nada coincide con “${q.trim()}”.` : "No hay nada con estos filtros."}</p>
          {buscando ? (
            <Button variant="link" size="sm" onClick={() => setParam({ q: null })}>
              Borrar búsqueda
            </Button>
          ) : (
            <Button variant="link" size="sm" onClick={() => setParam(filtrosAParams(SIN_FILTROS))}>
              Limpiar filtros
            </Button>
          )}
        </div>
      ) : (
        <div role="tabpanel" aria-label={TABS.find((t) => t.value === tipo)?.label} className={cn("relative grid gap-3 lg:gap-5", !estado && vista !== "lista" && "lg:grid-cols-3")}>
          {secciones.map((status) => {
            const items = bySection(status);
            const empty = emptySection(status, tipo);
            const title = sectionTitle(status, tipo);
            return (
              <section
                key={status}
                aria-label={title}
                onDragOver={(e) => {
                  if (!desktop || !e.dataTransfer.types.includes(DRAG_TYPE)) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dropOn !== status) setDropOn(status);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropOn(null);
                }}
                onDrop={(e) => soltar(e, status)}
                className={cn(
                  "flex min-w-0 flex-col gap-3 rounded-[32px] lg:gap-3.5",
                  // Anillo de selección (§1) en la columna de destino
                  dropOn === status && "shadow-[0_0_0_3px_var(--color-royal)]",
                )}
              >
                {/* En móvil una sección vacía es solo su aviso; en escritorio la columna conserva su título */}
                <h2 className={cn("m-0 mx-1 mt-1.5 font-display text-xl font-semibold lg:mt-0 lg:text-[21px]", ((!items.length && list.data) || estado) && "max-lg:sr-only", estado && "sr-only")}>
                  {title} <span className="font-sans text-[15px] font-bold text-ink-soft">{list.data ? items.length : ""}</span>
                </h2>
                {list.isPending ? (
                  status !== "done" && (vista === "miniaturas" ? <MiniSkeleton /> : <ItemCardSkeleton />)
                ) : items.length ? (
                  vista === "miniaturas" ? (
                    <ul className={MINI_GRID}>{items.map(mini)}</ul>
                  ) : vista === "lista" ? (
                    <ListaTabla
                      items={items}
                      tz={me.profile.timezone}
                      members={members}
                      meId={me.user.id}
                      autores={autores}
                      draggable={desktop && !seleccionando}
                      seleccion={elegidos ? { elegidos, onToggle: alternar } : null}
                      onRate={(entry, rating) => rate.mutate({ catalogItemId: entry.item.id, rating })}
                      onStatus={(entry, status) => setStatus.mutate({ id: entry.id, status })}
                      onRemove={(entry) => remove.mutate(entry.id)}
                      onTags={(entry) => setEtiquetando(entry.id)}
                    />
                  ) : (
                    <ul className={cn("m-0 flex list-none flex-col gap-3 p-0 lg:gap-3.5", estado && "lg:grid lg:grid-cols-[repeat(auto-fill,minmax(360px,1fr))]")}>{items.map(card)}</ul>
                  )
                ) : (
                  <div
                    className={cn(
                      "flex items-center gap-3 rounded-[28px] bg-pink py-3.5 pr-4 pl-2.5",
                      // En Lista las secciones van a todo el ancho: el aviso queda en una fila, como en el celular
                      vista !== "lista" && "lg:flex-col lg:gap-2 lg:rounded-[30px] lg:px-[18px] lg:py-[26px] lg:text-center",
                      estado && vista !== "lista" && "lg:mx-auto lg:w-full lg:max-w-[420px]",
                    )}
                  >
                    {/* Una pose de Seda sobre su ovillo por estado (T-73) */}
                    <Seda pose={SEDA_VACIA[status]} size={desktop && vista !== "lista" ? 160 : 86} className="shrink-0" />
                    <div className="flex flex-col gap-1">
                      <span className="font-display text-lg font-semibold lg:text-[19px]">{empty.title}</span>
                      <span className="text-sm font-semibold text-navy-2 lg:text-[15px]">{empty.text}</span>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {elegidos ? (
        <BarraRuleta
          elegidos={elegidos.size}
          total={aLaVista.length}
          onTodos={() => setElegidos(aLaVista.every((id) => elegidos.has(id)) ? new Set() : new Set([...elegidos, ...aLaVista]))}
          onCancelar={() => setElegidos(null)}
          onGirar={() => setRuleta(true)}
        />
      ) : (
        <div className="fixed right-3.5 bottom-[calc(108px+env(safe-area-inset-bottom))] z-20 lg:hidden">
          <Button size="lg" icon={<Plus size={20} strokeWidth={2.8} aria-hidden="true" />} onClick={() => setParam({ agregar: "buscar" })}>
            Agregar
          </Button>
        </div>
      )}
      <RuletaDialog
        open={ruleta}
        items={enRueda}
        onOpenChange={setRuleta}
        onQuitar={alternar}
        onMarcar={(entry, status) => {
          setStatus.mutate({ id: entry.id, status });
          toast(`Marcado como ${statusLabel(status, entry.item.mediaType)}`);
          setRuleta(false);
          setElegidos(null);
        }}
      />

      {agregar === "buscar" && (
        <AgregarItem
          destinos={destinos}
          initialDestino={destinoInicial}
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
          initialDestino={destinoInicial}
          initialType={tipo}
          initialTitle={params.get("texto") ?? ""}
          desktop={desktop}
          onClose={() => setParam({ agregar: null, texto: null })}
          onAdded={agregado}
        />
      )}
    </main>
  );
}
