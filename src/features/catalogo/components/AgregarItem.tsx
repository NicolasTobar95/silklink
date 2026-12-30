import { useEffect, useRef, useState, type ReactNode } from "react";
import * as RDialog from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, ImagePlus, Search, X } from "lucide-react";
import type { CatalogSearchResult, ImportResponse } from "@shared/api";
import type { MediaType } from "@shared/enums";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { Poster } from "@/components/ui/Poster";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Seda } from "@/components/ui/Seda";
import { Select, type SelectOption } from "@/components/ui/Select";
import { GlobalRating } from "@/components/ui/StarRating";
import { cn } from "@/lib/cn";
import { ApiError, toUserMessage } from "@/lib/errors";
import { ACCEPT, FotoError } from "@/features/mapa/fotos";
import { destinoFrom, useAddToDestino, useImportItem, type Agregado, type Destino } from "../mutations";
import { prepararPortada } from "../portada";
import { groupListQuery, itemDetailQuery, libraryQuery, searchQuery } from "../queries";
import { Atribucion } from "./Atribucion";
import { GeneroChips } from "./GeneroChips";

// D3 · Agregar al catálogo (R-CA-01..07, R-CA-09). Tipo, buscador con espera de 350 ms y 2 letras mínimo,
// resultados con "Ya está" si el item ya está activo en el destino. Al elegir uno se importa y aparecen la
// imagen (opciones de la API + "Propia") y el destino. Móvil: pantalla completa. Escritorio: diálogo con
// los resultados a la izquierda y la vista previa cream a la derecha.

const TIPOS: { value: MediaType; label: string }[] = [
  { value: "movie", label: "Peli" },
  { value: "series", label: "Serie" },
  { value: "anime", label: "Anime" },
  { value: "game", label: "Juego" },
];
const BUSCAR: Record<MediaType, string> = { movie: "Buscar peli", series: "Buscar serie", anime: "Buscar anime", game: "Buscar juego" };

export const DEBOUNCE_MS = 350;
export const MIN_LETRAS = 2;

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/** "Ya está" (D3): el destino ya tiene activo el mismo item de la API */
function useEnDestino(destino: Destino, tipo: MediaType) {
  const grupo = useQuery({ ...groupListQuery(destino.kind === "group" ? destino.groupId : "", tipo), enabled: destino.kind === "group" });
  const biblioteca = useQuery({ ...libraryQuery(tipo), enabled: destino.kind === "library" });
  const items = destino.kind === "group" ? (grupo.data?.items ?? []).map((i) => i.item) : (biblioteca.data?.items ?? []).map((i) => i.item);
  const keys = new Set(items.map((i) => `${i.source}:${i.externalId}`));
  return (r: CatalogSearchResult) => keys.has(`${r.source}:${r.externalId}`);
}

type Elegida = { kind: "api"; index: number } | { kind: "propia" };

type Props = {
  destinos: SelectOption[];
  initialDestino: string;
  initialType: MediaType;
  desktop: boolean;
  onClose: () => void;
  /** "Agregarlo a mano" (D4) con el tipo y el texto buscado */
  onManual: (mediaType: MediaType, text: string) => void;
  onAdded: (mediaType: MediaType, destino: Destino, agregado: Agregado) => void;
};

export function AgregarItem({ destinos, initialDestino, initialType, desktop, onClose, onManual, onAdded }: Props) {
  const [tipo, setTipo] = useState(initialType);
  const [text, setText] = useState("");
  const q = useDebounced(text.trim(), DEBOUNCE_MS);
  const [destinoValue, setDestinoValue] = useState(initialDestino);
  const destino = destinoFrom(destinoValue);
  const [elegido, setElegido] = useState<CatalogSearchResult | null>(null);
  const [importado, setImportado] = useState<ImportResponse | null>(null);
  const [imagen, setImagen] = useState<Elegida>({ kind: "api", index: 0 });
  const [propia, setPropia] = useState<{ blob: Blob; url: string } | null>(null);
  const [preparando, setPreparando] = useState(false);
  const [errorPropia, setErrorPropia] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const actual = useRef<CatalogSearchResult | null>(null);

  const listo = q.length >= MIN_LETRAS && text.trim().length >= MIN_LETRAS;
  const search = useQuery({ ...searchQuery(tipo, q), enabled: q.length >= MIN_LETRAS });
  const enDestino = useEnDestino(destino, tipo);
  const importar = useImportItem();
  const add = useAddToDestino();
  const detalle = useQuery({ ...itemDetailQuery(importado?.catalogItemId ?? ""), enabled: desktop && importado !== null });

  useEffect(
    () => () => {
      if (propia) URL.revokeObjectURL(propia.url);
    },
    [propia],
  );

  function limpiarEleccion() {
    setElegido(null);
    actual.current = null;
    setImportado(null);
    setImagen({ kind: "api", index: 0 });
    importar.reset();
  }

  function cambiarTipo(t: MediaType) {
    setTipo(t);
    limpiarEleccion();
  }

  function elegir(r: CatalogSearchResult) {
    if (elegido?.externalId === r.externalId && elegido.source === r.source) return;
    setElegido(r);
    actual.current = r;
    setImportado(null);
    setImagen({ kind: "api", index: 0 });
    importar.mutate(
      { source: r.source, externalId: r.externalId, mediaType: tipo },
      // Solo si sigue elegido el mismo resultado (se puede tocar otro mientras importa)
      { onSuccess: (data) => actual.current === r && setImportado(data) },
    );
  }

  async function elegirPropia(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    setPreparando(true);
    setErrorPropia(undefined);
    try {
      const blob = await prepararPortada(file);
      setPropia({ blob, url: URL.createObjectURL(blob) });
      setImagen({ kind: "propia" });
    } catch (error) {
      setErrorPropia(error instanceof FotoError && error.code === "muy_pesada" ? "Esa imagen es muy pesada." : "No pudimos leer esa imagen.");
    } finally {
      setPreparando(false);
    }
  }

  function agregar() {
    if (!importado || !elegido) return;
    const opciones = importado.imageOptions;
    const imageUrl = imagen.kind === "api" && imagen.index > 0 ? (opciones[imagen.index]?.url ?? null) : null;
    const cover = imagen.kind === "propia" ? (propia?.blob ?? null) : null;
    add.mutate(
      { destino, catalogItemId: importado.catalogItemId, imageUrl, cover, yaEnBiblioteca: destino.kind === "library" && enDestino(elegido) },
      { onSuccess: (groupItemId) => onAdded(tipo, destino, { groupItemId, title: elegido.title }) },
    );
  }

  const manual = () => onManual(tipo, text.trim());
  const yaEsta = desktop && destino.kind === "group" ? "Ya está en la lista" : "Ya está";

  // --- Piezas ---
  const tipos = (
    <SegmentedControl label="Tipo" segments={TIPOS} value={tipo} onChange={cambiarTipo} onSurface={desktop} className="grid w-full grid-cols-4" />
  );

  const buscador = (
    // El foco se ve en el borde royal del campo (sistema-visual.md §1), no con el contorno del input
    <label className="flex h-14 shrink-0 items-center gap-2.5 rounded-[28px] border-2 border-transparent bg-surface pr-2 pl-[18px] focus-within:border-royal">
      <Search size={22} strokeWidth={2.6} className="shrink-0 text-royal" aria-hidden="true" />
      <span className="sr-only">{BUSCAR[tipo]}</span>
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={100}
        autoFocus
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent text-[17px] font-bold text-navy outline-none! [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          aria-label="Borrar búsqueda"
          onClick={() => setText("")}
          className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-sky text-navy"
        >
          <X size={18} strokeWidth={2.8} aria-hidden="true" />
        </button>
      )}
    </label>
  );

  // Error de TMDB/IGDB al buscar o importar (D3): banner y, salvo por exceso de búsquedas, el alta manual
  const errorApi = (error: unknown) => {
    const limite = error instanceof ApiError && error.code === "rate_limited";
    return (
      <Banner
        tone="error"
        action={
          limite ? undefined : (
            <Button variant="link" size="sm" onClick={manual}>
              Agregarlo a mano
            </Button>
          )
        }
      >
        {limite ? "Vas muy rápido. Espera un momento." : "No pudimos buscar ahora."}
      </Banner>
    );
  };

  const resultados = (() => {
    if (!listo) return <p className="m-0 px-1 text-[15px] font-semibold text-ink-soft">Escribe al menos 2 letras</p>;
    if (search.isError) return errorApi(search.error);
    if (search.isPending) {
      return (
        <ul aria-label="Buscando" aria-busy="true" className="m-0 flex list-none flex-col gap-2 p-0">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex animate-pulse items-center gap-3 rounded-[24px] bg-surface p-[7px] pr-3.5">
              <div className="h-[58px] w-10 rounded-[12px] bg-tint" />
              <div className="flex flex-1 flex-col gap-2">
                <div className="h-4 w-2/3 rounded-full bg-tint" />
                <div className="h-3.5 w-1/4 rounded-full bg-tint" />
              </div>
            </li>
          ))}
        </ul>
      );
    }
    if (search.data.length === 0) {
      return (
        <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
          <Seda pose="lupa" size={120} />
          <p className="m-0 font-display text-lg font-semibold text-navy">No encontramos “{q}”.</p>
          <Button variant="secondary" size="md" onSurface={!desktop} onClick={manual}>
            Agregarlo a mano
          </Button>
        </div>
      );
    }
    return (
      <ul aria-label="Resultados" className="m-0 flex list-none flex-col gap-2 p-0">
        {search.data.map((r) => {
          const on = elegido?.externalId === r.externalId && elegido.source === r.source;
          const esta = enDestino(r);
          return (
            <li key={`${r.source}:${r.externalId}`}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => elegir(r)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-3 rounded-[24px] p-[7px] pr-3.5 text-left text-navy outline-none focus-visible:ring-[3px] focus-visible:ring-royal",
                  desktop && on ? "bg-cream" : "bg-surface",
                  desktop && !on && "bg-sky",
                  on && "shadow-[0_0_0_3px_var(--color-royal)]",
                )}
              >
                <Poster title={r.title} src={r.posterUrl} width={40} height={58} className="h-[58px] w-10 rounded-[12px]" titleClassName="hidden" />
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="font-display text-[17px] leading-tight font-semibold break-words">{r.title}</span>
                  {(r.year || r.originalTitle) && (
                    <span className="text-sm font-bold text-ink-soft">{[r.year, r.originalTitle].filter(Boolean).join(" · ")}</span>
                  )}
                </span>
                {esta && <span className="shrink-0 rounded-[12px] bg-mint px-2.5 py-[5px] text-xs font-extrabold text-success">{yaEsta}</span>}
                {on && !desktop && (
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-royal text-white">
                    <Check size={16} strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    );
  })();

  const opciones = importado?.imageOptions ?? [];
  const imagenes = elegido && (
    <div className="flex flex-col gap-2">
      <span id="ag-imagen" className="text-[15px] font-extrabold text-navy">
        Elige la imagen
      </span>
      {importar.isError ? (
        errorApi(importar.error)
      ) : (
        <div
          role="radiogroup"
          aria-labelledby="ag-imagen"
          aria-busy={!importado || undefined}
          // Margen para que el anillo de la elegida no se corte en el borde del carrusel
          className={cn(desktop ? "grid grid-cols-6 gap-2.5 p-1" : "-mx-1 flex gap-2.5 overflow-x-auto p-1")}
        >
          {!importado
            ? [0, 1, 2].map((i) => <div key={i} className={cn("shrink-0 animate-pulse rounded-[16px] bg-tint", desktop ? "aspect-[2/3]" : "h-[90px] w-[60px]")} />)
            : opciones.map((o, i) => {
                const on = imagen.kind === "api" && imagen.index === i;
                return (
                  <button
                    key={o.url}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={i === 0 ? "Imagen por defecto" : `Imagen ${i + 1}`}
                    onClick={() => setImagen({ kind: "api", index: i })}
                    className={cn(
                      "shrink-0 cursor-pointer overflow-hidden rounded-[16px] bg-tint p-0 outline-none focus-visible:ring-[3px] focus-visible:ring-royal",
                      desktop ? "aspect-[2/3] rounded-[14px]" : "h-[90px] w-[60px]",
                      on && "shadow-[0_0_0_3px_var(--color-royal)]",
                    )}
                  >
                    <img
                      src={o.url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      width={60}
                      height={90}
                      // Si no carga queda el fondo tint, sin el ícono de imagen rota
                      onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                      className="block size-full object-cover"
                    />
                  </button>
                );
              })}
          {importado && (
            <button
              type="button"
              role="radio"
              aria-checked={imagen.kind === "propia"}
              aria-label={propia ? "Imagen propia" : "Subir una propia"}
              aria-busy={preparando || undefined}
              onClick={() => (propia && imagen.kind !== "propia" ? setImagen({ kind: "propia" }) : fileInput.current?.click())}
              className={cn(
                "relative flex shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 overflow-hidden rounded-[16px] bg-surface p-0 text-xs font-extrabold text-navy outline-none focus-visible:ring-[3px] focus-visible:ring-royal",
                desktop ? "aspect-[2/3] rounded-[14px]" : "h-[90px] w-[60px]",
                propia ? "bg-tint" : cn("border-[2.5px] border-dashed", desktop ? "border-mustard-line" : "border-dash"),
                imagen.kind === "propia" && "shadow-[0_0_0_3px_var(--color-royal)]",
              )}
            >
              {propia ? (
                <img src={propia.url} alt="" className="block size-full object-cover" />
              ) : (
                <>
                  <ImagePlus size={20} strokeWidth={2.4} className="text-royal" aria-hidden="true" />
                  {preparando ? "…" : "Propia"}
                </>
              )}
            </button>
          )}
        </div>
      )}
      <FieldError>{errorPropia}</FieldError>
      <input ref={fileInput} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void elegirPropia(e.target.files?.[0])} />
    </div>
  );

  const destinoSelect = (
    <div className="flex flex-col gap-1.5">
      <Select label="Agregar a" value={destinoValue} onValueChange={setDestinoValue} options={destinos} onSurface={!desktop} className={desktop ? "max-w-[380px]" : undefined} />
      {desktop && <span className="text-sm font-semibold text-navy-2">Entra como pendiente. Si ya la viste, evalúala después.</span>}
    </div>
  );

  const aMano = (
    <button type="button" onClick={manual} className="flex h-10 shrink-0 cursor-pointer items-center self-start bg-transparent p-0 text-[15px] font-extrabold text-royal underline-offset-2 hover:underline">
      ¿No está? Agrégalo a mano
    </button>
  );
  const fuente = tipo === "game" ? "igdb" : "tmdb";

  const errorAgregar = add.error && <Banner tone="error">{toUserMessage(add.error)}</Banner>;
  const puedeAgregar = importado !== null && !preparando;
  const titulo = elegido ? `${elegido.title}${elegido.year ? ` (${elegido.year})` : ""}` : "";
  const textoBoton = desktop ? (destino.kind === "library" ? "Agregar a mi biblioteca" : "Agregar a la lista") : elegido ? `Agregar ${titulo}` : "Agregar";

  if (desktop) {
    const d = detalle.data?.item;
    return (
      <Shell onClose={onClose} desktop>
        <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="flex min-h-0 flex-col gap-3.5 pt-2 pr-6 pb-5 pl-7">
            {tipos}
            {buscador}
            <div className="min-h-0 flex-1 overflow-y-auto p-1">{resultados}</div>
            {aMano}
          </div>
          {/* "Agregar a" queda fijo abajo, fuera del scroll de la vista previa: siempre se ve a dónde va (T-67) */}
          <div className="mr-5 mb-5 flex min-h-0 flex-col overflow-hidden rounded-[32px] bg-cream">
          <div className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto px-6 pt-[22px] pb-3">
            {elegido ? (
              <>
                <div className="flex gap-[18px]">
                  <Poster
                    title={elegido.title}
                    src={opciones[0]?.url ?? elegido.posterUrl}
                    width={130}
                    height={195}
                    className="h-[195px] w-[130px] -rotate-3 rounded-[22px] shadow-polaroid"
                    titleClassName="text-lg"
                  />
                  <div className="flex min-w-0 flex-col gap-2">
                    <h3 className="m-0 font-display text-[30px] leading-tight font-semibold text-navy">{elegido.title}</h3>
                    {elegido.year && <span className="text-[15px] font-bold text-navy-2">{elegido.year}</span>}
                    {d && <GeneroChips names={d.genres} max={3} />}
                    {d?.globalRating5 != null && <GlobalRating value={d.globalRating5} className="text-[15px] font-extrabold text-navy" />}
                    {d?.overview && <p className="m-0 line-clamp-4 text-[15px] leading-normal text-navy-2">{d.overview}</p>}
                  </div>
                </div>
                {imagenes}
              </>
            ) : (
              <div className="m-auto flex flex-col items-center gap-3 text-center">
                <Seda pose="tejiendo" size={110} />
                <p className="m-0 max-w-[280px] text-[15px] font-semibold text-navy-2">Elige un resultado para ver su imagen y a dónde agregarlo.</p>
              </div>
            )}
            {errorAgregar}
          </div>
          <div className="shrink-0 border-t-2 border-sky px-6 pt-3.5 pb-[22px]">{destinoSelect}</div>
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-between gap-4 px-7 pt-3.5 pb-[22px]">
          <Atribucion source={fuente} completa className="text-[13px]" />
          <div className="flex shrink-0 gap-2.5">
            <RDialog.Close asChild>
              <Button variant="secondary" size="lg" onSurface>
                Cancelar
              </Button>
            </RDialog.Close>
            <Button size="lg" disabled={!puedeAgregar} loading={add.isPending} onClick={agregar}>
              {textoBoton}
            </Button>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell onClose={onClose}>
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 pt-3 pb-2">
        {tipos}
        {buscador}
        {resultados}
        {imagenes}
        {errorAgregar}
      </div>
      {/* "Agregar a" va en el pie, fuera del scroll: siempre se ve a dónde va (T-67) */}
      <div className="flex shrink-0 flex-col gap-2.5 px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))]">
        {destinoSelect}
        <Button size="lg" disabled={!puedeAgregar} loading={add.isPending} onClick={agregar} className="w-full">
          <span className="truncate">{textoBoton}</span>
        </Button>
        <div className="flex items-center justify-between gap-3">
          {aMano}
          <Atribucion source={fuente} className="text-[13px] font-bold" />
        </div>
      </div>
    </Shell>
  );
}

/** Móvil: pantalla completa con "Agregar" arriba. Escritorio: diálogo de 1000 px con "Agregar al catálogo". */
function Shell({ desktop, onClose, children }: { desktop?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <RDialog.Root open onOpenChange={(o) => !o && onClose()}>
      <RDialog.Portal>
        {desktop && <RDialog.Overlay className="fixed inset-0 z-40 bg-(--overlay)" />}
        <RDialog.Content
          aria-describedby={undefined}
          // Al abrir, el foco va al buscador (no al primer botón, que es Cerrar)
          onOpenAutoFocus={(e) => {
            const campo = e.currentTarget instanceof HTMLElement ? e.currentTarget.querySelector<HTMLInputElement>('input[type="search"]') : null;
            if (!campo) return;
            e.preventDefault();
            campo.focus();
          }}
          className={cn(
            "fixed z-50 flex flex-col text-navy outline-none",
            desktop
              ? "top-1/2 left-1/2 h-[calc(100dvh-48px)] max-h-[740px] w-[calc(100vw-48px)] max-w-[1000px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-dialog bg-surface shadow-dialog"
              : "inset-0 bg-sky",
          )}
        >
          {desktop ? (
            <header className="flex shrink-0 items-center justify-between px-7 pt-6 pb-3.5">
              <RDialog.Title className="m-0 font-display text-[30px] font-semibold">
                Agregar al <em className="font-accent font-normal text-coral">catálogo</em>
              </RDialog.Title>
              <RDialog.Close aria-label="Cerrar" className="flex size-[50px] cursor-pointer items-center justify-center rounded-full bg-sky text-navy">
                <X size={22} strokeWidth={2.6} aria-hidden="true" />
              </RDialog.Close>
            </header>
          ) : (
            <header className="grid shrink-0 grid-cols-[64px_1fr_64px] items-center px-1.5 pt-3 pb-1">
              <RDialog.Close aria-label="Cerrar" className="flex size-[52px] cursor-pointer items-center justify-center justify-self-center rounded-full bg-surface text-navy shadow-card">
                <ArrowLeft size={22} strokeWidth={2.8} aria-hidden="true" />
              </RDialog.Close>
              <RDialog.Title className="m-0 text-center font-display text-[22px] font-semibold">Agregar</RDialog.Title>
            </header>
          )}
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
