import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, List, Plus, Search, SlidersHorizontal } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { GroupSwitcher } from "@/components/shell/GroupSwitcher";
import { Banner } from "@/components/ui/Banner";
import { Blob } from "@/components/ui/Blob";
import { Button } from "@/components/ui/Button";
import { Seda, type SedaPose } from "@/components/ui/Seda";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ConnectDialog } from "@/features/mapa/components/ConnectDialog";
import { FiltroChips, quienTexto } from "@/features/mapa/components/FiltroChips";
import { FiltrosSheet } from "@/features/mapa/components/FiltrosSheet";
import { emptyDraft, memoryToDraft } from "@/features/mapa/components/draft";
import { MemoryDetail } from "@/features/mapa/components/MemoryDetail";
import { MemoryForm } from "@/features/mapa/components/MemoryForm";
import { MemoryList } from "@/features/mapa/components/MemoryList";
import { Presence } from "@/features/mapa/components/Presence";
import { useRemoteDrags } from "@/features/grupos/realtime";
import { SIN_FILTROS, cuandoTexto, cumplen, escribirFiltros, hayFiltros, itemsVinculados, leerFiltros, type Filtros } from "@/features/mapa/filtros";
import { nearestByDate, placeNewNode, toPlaced } from "@/features/mapa/mapa";
import { useConnect, useCreateMemory, useDeleteMemory, useMoveMemory, useDeletePhoto, useMovePhoto, useRestoreMemory, useUpdateEdge, useUpdateMemory, type MemoryDraft } from "@/features/mapa/mutations";
import { useMapData, type Memory } from "@/features/mapa/queries";
import { ApiError } from "@/lib/errors";
import { cn } from "@/lib/cn";
import { useDesktop } from "@/lib/useDesktop";
import { todayIn } from "@/lib/fechas";
import { useGroup } from "./layout";

// C1 · Mapa, C2 · Lista, C3 · Detalle, C4 · Formulario y C7 · Filtros (spec 02). Todo vive en la URL para poder
// volver atrás y compartir: ?r= abre un recuerdo, ?vista=lista, ?nuevo=1 (con &x=&y= si fue doble clic), ?editar=1,
// ?conectar=1 (C6 sobre el recuerdo abierto), ?filtros=1 (C7) y los filtros (?quien=&desde=&hasta=&item=&q=).

const MapCanvas = lazy(() => import("@/features/mapa/components/MapCanvas"));


type Vista = "mapa" | "lista";
const VISTAS = [
  { value: "mapa", label: "Mapa" },
  { value: "lista", label: "Lista" },
] satisfies { value: Vista; label: string }[];

// Seda sobre el "+" (sistema-visual §8): con menos de 3 recuerdos o la primera vez en la sesión
const SEDA_KEY = "silklink:seda-mapa";
function useSedaOnce() {
  const [show] = useState(() => {
    try {
      if (sessionStorage.getItem(SEDA_KEY)) return false;
      sessionStorage.setItem(SEDA_KEY, "1");
      return true;
    } catch {
      return false;
    }
  });
  return show;
}

export function Mapa() {
  const { detail, me, realtime } = useGroup();
  const groupId = detail.group.id;
  const desktop = useDesktop();
  const [params, setSearchParams] = useSearchParams();
  // Siempre desde la URL actual: el callback de setSearchParams ve los parámetros del render en que se creó
  // (al terminar de guardar, eso ya no es la URL de ahora)
  const setParams = (fn: (p: URLSearchParams) => URLSearchParams, opts?: { replace?: boolean }) =>
    setSearchParams(() => fn(new URLSearchParams(window.location.search)), opts);
  const vista: Vista = params.get("vista") === "lista" ? "lista" : "mapa";
  const selectedId = params.get("r");
  const map = useMapData(groupId);
  const sedaOnce = useSedaOnce();

  // not_member lo resuelve el layout; cualquier otro error va a la pantalla "Algo se enredó"
  if (map.error && !(map.error instanceof ApiError && map.error.code === "not_member")) throw map.error;

  const setVista = (v: Vista) =>
    setParams((p) => {
      if (v === "lista") p.set("vista", "lista");
      else p.delete("vista");
      return p;
    });
  const open = (memoryId: string) =>
    setParams((p) => {
      p.set("r", memoryId);
      return p;
    });
  const nuevo = () =>
    setParams((p) => {
      p.set("nuevo", "1");
      return p;
    });
  const nuevoEn = (x: number, y: number) =>
    setParams((p) => {
      p.set("nuevo", "1");
      p.set("x", String(x));
      p.set("y", String(y));
      return p;
    });
  const cerrar = (...keys: string[]) =>
    setParams((p) => {
      for (const k of keys) p.delete(k);
      return p;
    });
  const hrefFor = (memoryId: string) => `?r=${encodeURIComponent(memoryId)}`;

  const data = map.data;
  const empty = data !== undefined && data.memories.length === 0;

  // Filtros (C7, R-MR-25): en el lienzo se atenúan, en la lista se ocultan
  const search = params.toString();
  const filtros = useMemo(() => leerFiltros(new URLSearchParams(search)), [search]);
  const matching = useMemo(() => (data ? cumplen(data.memories, data.linksByMemory, filtros) : null), [data, filtros]);
  const items = useMemo(() => (data ? itemsVinculados(data.linksByMemory) : []), [data]);
  const aplicar = (f: Filtros, extra?: (p: URLSearchParams) => void) =>
    setParams(
      (p) => {
        escribirFiltros(p, f);
        extra?.(p);
        return p;
      },
      { replace: true },
    );
  const abrirFiltros = () =>
    setParams((p) => {
      p.set("filtros", "1");
      return p;
    });
  const filtrosSheet =
    data && params.get("filtros") === "1" ? (
      <FiltrosSheet
        value={filtros}
        members={detail.members}
        items={items}
        desktop={desktop}
        contar={(f) => cumplen(data.memories, data.linksByMemory, f)?.size ?? data.memories.length}
        onOpenChange={(o) => !o && cerrar("filtros")}
        onApply={(f) => aplicar(f, (p) => p.delete("filtros"))}
      />
    ) : null;
  const chips = (soloActivos: boolean) => (
    <FiltroChips value={filtros} members={detail.members} items={items} onOpen={abrirFiltros} onChange={(f) => aplicar(f)} soloActivos={soloActivos} />
  );
  const selected = (selectedId && data?.memories.find((m) => m.id === selectedId)) || null;

  // Tiempo real (R-MR-23): nodos que arrastran los demás. Cuando llega el mapa nuevo ya trae la posición
  // guardada y se sueltan los que ya terminaron.
  const remoteDrags = useRemoteDrags(realtime);
  useEffect(() => realtime.releaseDropped(), [map.dataUpdatedAt, realtime]);
  const draggerOf = useCallback(
    (userId: string) => {
      const u = realtime.getPresence().find((p) => p.userId === userId);
      return u ? { name: u.displayName, colorIndex: u.colorIndex, src: detail.members.find((m) => m.userId === userId)?.avatarUrl ?? null } : null;
    },
    [realtime, detail.members],
  );

  const userId = me.user.id;
  const create = useCreateMemory(groupId, userId);
  const update = useUpdateMemory(groupId, userId);
  const move = useMoveMemory(groupId);
  const remove = useDeleteMemory(groupId);
  const restore = useRestoreMemory(groupId);
  const movePhoto = useMovePhoto(groupId);
  const trashPhoto = useDeletePhoto(groupId);
  const connect = useConnect(groupId);
  const updateEdge = useUpdateEdge(groupId);
  const celebrate = useCelebrate();

  // Formulario C4: ?nuevo=1 (con posición si vino de un doble clic) o ?editar=1 sobre el recuerdo abierto
  const creando = params.get("nuevo") === "1";
  const editando = params.get("editar") === "1" && selected !== null;
  const at = coords(params.get("x"), params.get("y"));
  const names = new Map(detail.members.map((m) => [m.userId, m.displayName]));
  const nameOf = (id: string | null) => (id && names.get(id)) || "Alguien";

  // R-MR-22: versión del recuerdo cuando se abrió el formulario de edición. Si llega una más nueva de otra
  // persona, aviso sin pisar el formulario; "Ver cambios" lo vuelve a armar (rev) con los valores nuevos.
  const editKey = editando && selected ? selected.id : null;
  const [base, setBase] = useState<{ id: string; updatedAt: number; rev: number } | null>(null);
  if ((base?.id ?? null) !== editKey) setBase(editKey && selected ? { id: editKey, updatedAt: selected.updatedAt, rev: 0 } : null);
  const remoteEdit = base !== null && selected !== null && selected.updatedAt > base.updatedAt && selected.updatedBy !== userId;

  // Recuerdo abierto que otra persona envió a la papelera: se sigue mostrando con el aviso (C3)
  const [last, setLast] = useState<Memory | null>(null);
  if (selected && selected !== last) setLast(selected);
  const [ownDelete, setOwnDelete] = useState<string | null>(null);
  const removed = data && selectedId && !selected && last?.id === selectedId && ownDelete !== selectedId ? last : null;

  /** C4: vuelve al mapa con el nodo nuevo seleccionado; Seda celebra el primero del grupo */
  const [firstSave, setFirstSave] = useState(false);
  function mostrarNuevo(id: string, first: boolean) {
    setParams(
      (p) => {
        p.delete("nuevo");
        p.delete("x");
        p.delete("y");
        p.set("r", id);
        return p;
      },
      { replace: true },
    );
    if (first) celebrate.start("celebrando");
  }

  async function guardarNuevo(draft: MemoryDraft, { keepOpen }: { keepOpen: boolean }): Promise<string> {
    if (!data) throw new Error("sin_mapa");
    const first = data.memories.length === 0;
    const pos = at ?? placeNewNode(draft.happenedOn, toPlaced(data.memories));
    const tempId = `tmp-${crypto.randomUUID()}`;
    // Sin fotos se cierra al tiro (optimista); con fotos el formulario espera a que suban
    if (!keepOpen) cerrar("nuevo", "x", "y");
    else setFirstSave(first);
    const id = await create.mutateAsync({ draft, x: pos.x, y: pos.y, tempId });
    if (!keepOpen) mostrarNuevo(id, first);
    return id;
  }

  async function guardarCambios(draft: MemoryDraft, { keepOpen }: { keepOpen: boolean }): Promise<string> {
    if (!selected || !data) throw new Error("sin_recuerdo");
    const id = selected.id;
    const before = memoryToDraft(selected, data.linksByMemory.get(id) ?? []);
    if (!keepOpen) cerrar("editar");
    await update.mutateAsync({ id, draft, before });
    return id;
  }

  // Seda tejiendo 1 s al unir (C6); arrastrando en el lienzo el hilo nuevo ya es la respuesta
  const conectar = (a: string, b: string, label: string | null = null, seda = false) => {
    connect.mutate({ a, b, ...(label ? { label } : {}) });
    if (seda) celebrate.start("tejiendo");
  };

  const anchorFor = (date: string) => (at || !data ? null : (nearestByDate(date, toPlaced(data.memories))?.id ?? null));
  const anchorTitle = (date: string) => {
    const id = anchorFor(date);
    return (id && data?.memories.find((m) => m.id === id)?.title) || null;
  };

  const form =
    data && (creando || editando) ? (
      <MemoryForm
        key={editando && selected ? `editar-${selected.id}-${base?.rev ?? 0}` : "nuevo"}
        open
        onOpenChange={(o) => !o && cerrar("nuevo", "x", "y", "editar")}
        mode={editando ? "edit" : "create"}
        groupId={groupId}
        initial={editando && selected ? memoryToDraft(selected, data.linksByMemory.get(selected.id) ?? []) : emptyDraft(todayIn(me.profile.timezone))}
        desktop={desktop}
        anchorFor={anchorTitle}
        photos={editando && selected ? (data.photosByMemory.get(selected.id) ?? []) : []}
        onSave={editando ? guardarCambios : guardarNuevo}
        onDone={(id) => (editando ? cerrar("editar") : mostrarNuevo(id, firstSave))}
        notice={
          remoteEdit && selected ? (
            <Banner
              tone="warning"
              action={
                <span className="flex flex-wrap justify-end gap-x-3">
                  <button
                    type="button"
                    className="min-h-11 cursor-pointer font-extrabold text-royal"
                    onClick={() => setBase({ id: selected.id, updatedAt: selected.updatedAt, rev: (base?.rev ?? 0) + 1 })}
                  >
                    Ver cambios
                  </button>
                  <button
                    type="button"
                    className="min-h-11 cursor-pointer font-extrabold text-royal"
                    onClick={() => setBase({ id: selected.id, updatedAt: selected.updatedAt, rev: base?.rev ?? 0 })}
                  >
                    Mantener lo mío
                  </button>
                </span>
              }
            >
              {nameOf(selected.updatedBy)} modificó este recuerdo
            </Banner>
          ) : undefined
        }
      />
    ) : null;

  const shown = selected ?? removed;
  const panel =
    data && shown ? (
      <MemoryDetail
        key={`detalle-${shown.id}`}
        groupId={groupId}
        memory={shown}
        onMovePhoto={(id, position) => movePhoto.mutate({ id, position })}
        onTrashPhoto={(id) => trashPhoto.mutate(id)}
        data={data}
        nameOf={nameOf}
        desktop={desktop}
        hrefFor={hrefFor}
        onClose={() => cerrar("r", "editar", "conectar")}
        onEdit={() =>
          setParams((p) => {
            p.set("editar", "1");
            return p;
          })
        }
        onConnect={() =>
          setParams((p) => {
            p.set("conectar", "1");
            return p;
          })
        }
        onDelete={async () => {
          setOwnDelete(shown.id);
          await remove.mutateAsync(shown.id);
          cerrar("r", "editar");
        }}
        removed={
          removed ? (
            <Banner
              tone="warning"
              action={
                <button
                  type="button"
                  className="min-h-11 cursor-pointer font-extrabold text-royal"
                  disabled={restore.isPending}
                  onClick={() => restore.mutate(removed.id)}
                >
                  Restaurar
                </button>
              }
            >
              Este recuerdo fue enviado a la papelera
            </Banner>
          ) : undefined
        }
      />
    ) : null;

  const connector =
    data && selected && params.get("conectar") === "1" ? (
      <ConnectDialog
        key={`conectar-${selected.id}`}
        memory={selected}
        data={data}
        desktop={desktop}
        onOpenChange={(o) => !o && cerrar("conectar")}
        onConnect={(other, label) => {
          cerrar("conectar");
          conectar(selected.id, other, label, true);
        }}
      />
    ) : null;

  if (vista === "lista") {
    return (
      <main className="mx-auto flex max-w-[720px] flex-col gap-3 px-3.5 pt-3.5 pb-6 lg:px-8 lg:pt-[26px]">
        <header className="flex items-center justify-between gap-3">
          <h1 className="m-0 mx-1 font-display text-[28px] leading-tight font-semibold">Recuerdos</h1>
          <SegmentedControl label="Vista" role="tablist" segments={VISTAS} value={vista} onChange={setVista} />
        </header>
        {!data ? (
          <ListSkeleton />
        ) : empty ? (
          <Empty onNew={nuevo} />
        ) : (
          <MemoryList
            data={data}
            hrefFor={(id) => `${hrefFor(id)}&vista=lista`}
            query={filtros.q}
            onQuery={(q) => aplicar({ ...filtros, q })}
            matching={matching}
            chips={chips(false)}
            onLimpiar={() => aplicar(SIN_FILTROS)}
          />
        )}
        {form}
        {filtrosSheet}
        {connector}
        {panel && !desktop && panel}
        {panel && desktop && <ListPanel>{panel}</ListPanel>}
        {celebrate.node}
      </main>
    );
  }

  const canvas = !data ? (
    <MapSkeleton compact={!desktop} />
  ) : empty ? (
    <div className="absolute inset-0 flex items-center justify-center px-6 pb-[120px] lg:pb-0">
      <Empty onNew={nuevo} />
    </div>
  ) : (
    <Suspense fallback={<MapSkeleton compact={!desktop} />}>
      <MapCanvas
        groupId={groupId}
        data={data}
        selectedId={selectedId}
        compact={!desktop}
        onOpen={open}
        onMove={(id, x, y) => move.mutate({ id, x, y })}
        onCreateAt={nuevoEn}
        onConnect={(a, b) => conectar(a, b)}
        onEdgeLabel={(id, label) => updateEdge.mutate({ id, label })}
        onEdgeCut={(id) => updateEdge.mutate({ id, deleted: true })}
        remoteDrags={remoteDrags}
        draggerOf={draggerOf}
        onDrag={(id, x, y) => realtime.sendDrag(id, x, y)}
        onDrop={(id) => realtime.sendDrop(id)}
        matching={matching}
      />
    </Suspense>
  );

  if (desktop) {
    return (
      <main className="flex h-dvh min-w-0 flex-col">
        <header className="flex items-center gap-3.5 px-7 pt-6 pb-3">
          <h1 className="m-0 min-w-0 font-display text-[26px] leading-tight font-semibold xl:text-[32px]">
            Nuestro mapa de <em className="font-accent font-normal text-coral">recuerdos</em>
          </h1>
          <div className="flex flex-1 items-center justify-end gap-3.5">
            <BotonFiltro activo={filtros.quien.length > 0} onClick={abrirFiltros}>
              Quién: {quienTexto(filtros.quien, detail.members) ?? "todos"}
            </BotonFiltro>
            <BotonFiltro activo={filtros.desde !== null || filtros.hasta !== null} onClick={abrirFiltros}>
              {cuandoTexto(filtros) ?? "Cuándo"}
            </BotonFiltro>
            <Link
              to="?vista=lista"
              aria-label="Buscar en los recuerdos"
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface text-navy shadow-card"
            >
              <Search size={20} strokeWidth={2.6} aria-hidden="true" />
            </Link>
            <Presence realtime={realtime} detail={detail} myId={userId} variant="desktop" />
            <SegmentedControl label="Vista" role="tablist" segments={VISTAS} value={vista} onChange={setVista} />
          </div>
          <Button size="lg" icon={<Plus size={20} strokeWidth={3} aria-hidden="true" />} onClick={nuevo}>
            Nuevo recuerdo
          </Button>
        </header>
        <div className={cn("mr-3.5 mb-3.5 grid min-h-0 flex-1 gap-3.5", panel ? "grid-cols-[minmax(0,1fr)_430px]" : "grid-cols-1")}>
          <div className="relative min-h-0 overflow-hidden">
            <Decoracion />
            {canvas}
          </div>
          {panel}
        </div>
        {form}
        {connector}
        {filtrosSheet}
        {celebrate.node}
      </main>
    );
  }

  const seda = sedaOnce || (data !== undefined && data.memories.length < 3);
  return (
    // Móvil: el lienzo ocupa toda la pantalla, debajo de los botones flotantes y de la barra inferior
    <main className="fixed inset-0 overflow-hidden">
      <Decoracion />
      {canvas}
      <header className="pointer-events-none absolute inset-x-3.5 top-3.5 flex items-center justify-between gap-3">
        <div className="pointer-events-auto flex min-w-0 flex-col items-start gap-2.5">
          <GroupSwitcher detail={detail} groups={me.groups} variant="mobile" />
          <Presence realtime={realtime} detail={detail} myId={userId} variant="mobile" />
          {chips(true)}
        </div>
        <button
          type="button"
          onClick={abrirFiltros}
          aria-label={hayFiltros(filtros) ? "Filtrar recuerdos (hay filtros activos)" : "Filtrar recuerdos"}
          className="pointer-events-auto relative flex size-[54px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface text-navy shadow-float"
        >
          <SlidersHorizontal size={22} strokeWidth={2.6} aria-hidden="true" />
          {hayFiltros(filtros) && <span aria-hidden="true" className="absolute top-2.5 right-2.5 size-3 rounded-full border-2 border-surface bg-coral" />}
        </button>
      </header>
      {!empty && (
        <>
          <button
            type="button"
            onClick={() => setVista("lista")}
            className="absolute bottom-[calc(112px+env(safe-area-inset-bottom))] left-3.5 flex h-[50px] cursor-pointer items-center gap-2 rounded-full bg-surface px-[18px] text-[15px] font-bold text-navy shadow-float"
          >
            <List size={20} strokeWidth={2.6} aria-hidden="true" />
            Lista
          </button>
          <div className="absolute right-3.5 bottom-[calc(112px+env(safe-area-inset-bottom))] flex items-end gap-1">
            {seda && (
              <div aria-hidden="true" className="mb-[52px] rounded-[20px_20px_4px_20px] bg-surface px-3.5 py-2.5 font-display text-[15px] font-medium whitespace-nowrap shadow-float">
                ¿Qué vivieron hoy?
              </div>
            )}
            <div className="flex flex-col items-center">
              {seda && <Seda pose="hola" size={78} />}
              <button
                type="button"
                aria-label="Nuevo recuerdo"
                onClick={nuevo}
                className={cn(
                  "flex size-16 cursor-pointer items-center justify-center rounded-full bg-mustard text-navy shadow-primary",
                  seda && "-mt-1.5",
                )}
              >
                <Plus size={28} strokeWidth={3} aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
      {panel}
      {form}
      {connector}
      {filtrosSheet}
      {celebrate.node}
    </main>
  );
}

/** Botones "Quién: todos" y "Cuándo" de la cabecera de escritorio (C1); activos en navy */
function BotonFiltro({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className={cn(
        "flex h-12 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 text-[15px] font-extrabold whitespace-nowrap shadow-card",
        activo ? "bg-navy text-white" : "bg-surface text-navy",
      )}
    >
      {children}
      <ChevronDown size={16} strokeWidth={2.6} aria-hidden="true" />
    </button>
  );
}

function coords(x: string | null, y: string | null): { x: number; y: number } | null {
  const px = Number(x);
  const py = Number(y);
  return x !== null && y !== null && Number.isFinite(px) && Number.isFinite(py) ? { x: px, y: py } : null;
}

/** Seda 1 s al centro: celebrando con el primer recuerdo del grupo (C4), tejiendo al conectar (C6) */
function useCelebrate() {
  const [pose, setPose] = useState<SedaPose | null>(null);
  useEffect(() => {
    if (!pose) return;
    const t = setTimeout(() => setPose(null), 1000);
    return () => clearTimeout(t);
  }, [pose]);
  return {
    start: setPose,
    node: pose ? (
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
        <Seda pose={pose} size={200} eager />
      </div>
    ) : null,
  };
}

/** En la lista de escritorio el detalle se abre como panel fijo a la derecha */
function ListPanel({ children }: { children: ReactNode }) {
  return <div className="fixed top-3.5 right-3.5 bottom-3.5 z-30 flex w-[430px] flex-col">{children}</div>;
}

/** Manchas decorativas del lienzo (máximo 3, sistema-visual §2) */
function Decoracion() {
  return (
    <>
      <Blob tone="pink" shape={0} width={270} height={240} className="top-[70px] -right-20 lg:top-2.5 lg:right-auto lg:left-40 lg:h-[300px] lg:w-[380px]" />
      <Blob tone="cream" shape={1} width={290} height={270} className="top-[360px] -left-[100px] lg:top-[420px] lg:-left-[60px]" />
      <Blob tone="lilac" width={150} height={150} className="top-[520px] right-5 rounded-full! lg:top-[430px] lg:right-[20%]" />
    </>
  );
}

/** C1 vacío: Seda celebrando grande al centro */
function Empty({ onNew }: { onNew: () => void }) {
  return (
    <section className="flex max-w-sm flex-col items-center gap-3 text-center">
      <Seda pose="caja-recuerdos" size={180} />
      <h2 className="m-0 font-display text-[26px] leading-tight font-semibold">
        Su primer recuerdo empieza <em className="font-accent font-normal text-coral">aquí</em>
      </h2>
      <p className="m-0 text-base leading-[1.55] text-navy-2">Puede ser el día en que se conocieron o algo de esta semana.</p>
      <Button size="lg" icon={<Plus size={20} strokeWidth={3} aria-hidden="true" />} onClick={onNew} className="mt-1">
        Agregar el primero
      </Button>
    </section>
  );
}

// C1 carga: 4 polaroids esqueleto en posiciones fijas (en % para que quepan en cualquier pantalla)
const SKELETON = [
  { left: "8%", top: "18%", rot: -4 },
  { left: "58%", top: "20%", rot: 4 },
  { left: "32%", top: "42%", rot: -2 },
  { left: "10%", top: "62%", rot: 3 },
];

function MapSkeleton({ compact }: { compact: boolean }) {
  return (
    <div role="status" aria-busy="true" aria-label="Cargando el mapa" className="absolute inset-0">
      {SKELETON.map((s, i) => (
        <div
          key={i}
          className={cn("absolute flex flex-col gap-2 bg-surface shadow-polaroid", compact ? "w-32 rounded-[22px] p-2 pb-3" : "w-[156px] rounded-[26px] p-[9px] pb-3.5")}
          style={{ left: s.left, top: s.top, transform: `rotate(${s.rot}deg)` }}
        >
          <div className={cn("animate-pulso bg-tint", compact ? "h-[88px] rounded-2xl" : "h-[104px] rounded-[18px]")} />
          <div className="h-4 w-3/4 animate-pulso rounded-full bg-tint" />
          <div className="h-3 w-1/2 animate-pulso rounded-full bg-tint" />
        </div>
      ))}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Cargando recuerdos" className="flex flex-col gap-2.5">
      <div className="h-[52px] rounded-full bg-surface shadow-card" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3.5 rounded-[26px] bg-surface p-2 shadow-card">
          <div className="size-[68px] animate-pulso rounded-poster bg-tint" />
          <div className="flex flex-1 flex-col gap-2">
            <div className="h-4 w-2/3 animate-pulso rounded-full bg-tint" />
            <div className="h-3 w-1/3 animate-pulso rounded-full bg-tint" />
          </div>
        </div>
      ))}
    </div>
  );
}
