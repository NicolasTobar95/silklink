import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, LoaderPinwheel, Search, X } from "lucide-react";
import { Link } from "react-router";
import type { ItemStatus } from "@shared/enums";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Poster } from "@/components/ui/Poster";
import { cn } from "@/lib/cn";
import { statusLabel } from "../estados";
import type { GroupItem } from "../queries";

// Buscador y ruleta de la lista del grupo (T-101). La ruleta activa un modo de selección sobre la lista: se tocan
// los items para elegirlos y "Girar" abre la rueda con los elegidos, que da uno al azar.

/** Buscador a la vista, a la izquierda de las vistas (?q=) */
export function BuscarEnLista({ value, onChange, className }: { value: string; onChange: (q: string) => void; className?: string }) {
  return (
    // El foco se ve en el borde royal del campo (sistema-visual.md §1)
    <label className={cn("flex h-12 min-w-0 items-center gap-2 rounded-full border-2 border-transparent bg-surface pr-1 pl-3.5 focus-within:border-royal", className)}>
      <Search size={19} strokeWidth={2.6} className="shrink-0 text-royal" aria-hidden="true" />
      <span className="sr-only">Buscar en la lista</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Buscar"
        maxLength={100}
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent text-[15px] font-bold text-navy outline-none! placeholder:text-ink-soft [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Borrar búsqueda"
          onClick={() => onChange("")}
          className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-sky text-navy"
        >
          <X size={16} strokeWidth={2.8} aria-hidden="true" />
        </button>
      )}
    </label>
  );
}

/** Botón de la ruleta: entra y sale del modo de selección */
export function RuletaBoton({ on, onClick, className }: { on: boolean; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label="Ruleta"
      title="Ruleta"
      onClick={onClick}
      className={cn("flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-full", on ? "bg-navy text-white" : "bg-surface text-navy", className)}
    >
      <LoaderPinwheel size={21} strokeWidth={2.4} aria-hidden="true" />
    </button>
  );
}

/**
 * En modo ruleta, cubre la tarjeta con un botón que la elige o la saca; lo de debajo queda inerte para que el
 * teclado y el lector solo encuentren el botón. Fuera del modo, deja la tarjeta como está.
 */
export function Seleccionable({
  title,
  elegido,
  onToggle,
  className,
  children,
}: {
  title: string;
  elegido: boolean | null;
  onToggle: () => void;
  /** Aire que se suma mientras dura el modo, para que el borde no toque el texto */
  className?: string;
  children: ReactNode;
}) {
  if (elegido === null) return children;
  return (
    <div className={cn("relative", className)}>
      <div inert>{children}</div>
      <MarcaSeleccion title={title} elegido={elegido} onToggle={onToggle} />
    </div>
  );
}

/**
 * El botón que elige un item para la ruleta: cubre a su contenedor posicionado y lleva el visto arriba a la
 * izquierda. `fila` (Lista): el borde va por dentro (la tabla corta lo que sale) y el visto, centrado a la izquierda.
 */
export function MarcaSeleccion({
  title,
  elegido,
  onToggle,
  fila = false,
  className,
}: {
  title: string;
  elegido: boolean;
  onToggle: () => void;
  fila?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={elegido}
      aria-label={`Elegir ${title} para la ruleta`}
      onClick={onToggle}
      className={cn(
        "absolute inset-0 z-10 cursor-pointer outline-none",
        fila ? "focus-visible:shadow-[inset_0_0_0_3px_var(--color-royal)]" : "rounded-[24px] focus-visible:shadow-[0_0_0_3px_var(--color-royal)]",
        // Anillo de selección (§1) sobre lo elegido; lo que no, apenas velado
        elegido ? (fila ? "shadow-[inset_0_0_0_3px_var(--color-royal)]" : "shadow-[0_0_0_3px_var(--color-royal)]") : "bg-surface/35",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute flex size-8 items-center justify-center rounded-full border-2",
          fila ? "top-1/2 left-2 -translate-y-1/2" : "top-2 left-2",
          elegido ? "border-royal bg-royal text-white" : "border-navy-2 bg-surface text-transparent",
        )}
      >
        <Check size={18} strokeWidth={3.2} />
      </span>
    </button>
  );
}

/** Barra del modo ruleta: cuántos van, elegir todos los que se ven, cancelar y girar */
export function BarraRuleta({
  elegidos,
  total,
  onTodos,
  onCancelar,
  onGirar,
}: {
  elegidos: number;
  total: number;
  onTodos: () => void;
  onCancelar: () => void;
  onGirar: () => void;
}) {
  const todos = total > 0 && elegidos >= total;
  return (
    <div
      role="region"
      aria-label="Ruleta"
      className="sticky bottom-[calc(100px+env(safe-area-inset-bottom))] z-20 mx-auto flex w-full max-w-[640px] flex-wrap items-center gap-x-2 gap-y-2 rounded-[28px] bg-navy py-2.5 pr-2.5 pl-4 sm:gap-x-3 sm:pl-5 text-white shadow-dialog lg:bottom-6"
    >
      <p className="m-0 flex min-w-0 flex-1 flex-col leading-tight">
        <span className="font-display text-[15px] font-semibold whitespace-nowrap sm:text-[17px]">Elige para la ruleta</span>
        <span aria-live="polite" className="text-sm font-bold text-sky">
          {elegidos === 1 ? "1 elegido" : `${elegidos} elegidos`}
          {elegidos < 2 && " · mínimo 2"}
        </span>
      </p>
      <div className="flex items-center sm:gap-1.5">
        <button type="button" onClick={onTodos} className="h-11 cursor-pointer rounded-full px-2 text-[15px] sm:px-3 font-extrabold text-white underline-offset-4 hover:underline">
          {todos ? "Ninguno" : "Todos"}
        </button>
        <button type="button" onClick={onCancelar} className="h-11 cursor-pointer rounded-full px-2 text-[15px] sm:px-3 font-extrabold text-white underline-offset-4 hover:underline">
          Cancelar
        </button>
        <Button size="sm" disabled={elegidos < 2} onClick={onGirar}>
          Girar
        </Button>
      </div>
    </div>
  );
}

// --- La rueda ---

/** Colores claros del sistema para las porciones (texto navy encima) */
const COLORES = ["var(--color-pink)", "var(--color-cream)", "var(--color-lilac)", "var(--color-mint)", "var(--color-blue-tint)"];
const VUELTAS = 5;
const DURACION_MS = 4200;
const SIZE = 320;
const R = SIZE / 2 - 6;
const C = SIZE / 2;

/** Color de la porción i: nunca igual a la vecina, tampoco entre la última y la primera */
function colorDe(i: number, n: number) {
  const k = COLORES.length;
  if (i === n - 1 && n % k === 1) return COLORES[2] ?? "";
  return COLORES[i % k] ?? "";
}

/** Punto del borde a `deg` grados desde arriba, en sentido horario */
const punto = (deg: number, r = R) => {
  const rad = (deg * Math.PI) / 180;
  return [C + r * Math.sin(rad), C - r * Math.cos(rad)] as const;
};

function porcion(i: number, n: number) {
  const a = 360 / n;
  const [x1, y1] = punto(i * a);
  const [x2, y2] = punto((i + 1) * a);
  return `M ${C} ${C} L ${x1} ${y1} A ${R} ${R} 0 ${a > 180 ? 1 : 0} 1 ${x2} ${y2} Z`;
}

const recortar = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Índice al azar con crypto (sin Math.random) */
function alAzar(n: number) {
  const [v = 0] = crypto.getRandomValues(new Uint32Array(1));
  return v % n;
}

const sinMovimiento = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Diálogo de la ruleta: la rueda con los elegidos y "Girar". Al parar muestra el que salió con "Marcar como
 * {Viendo}", "Ver ficha", "Girar de nuevo" y "Girar sin este".
 */
export function RuletaDialog({
  open,
  items,
  onOpenChange,
  onQuitar,
  onMarcar,
}: {
  open: boolean;
  items: GroupItem[];
  onOpenChange: (open: boolean) => void;
  /** "Girar sin este": lo saca de los elegidos */
  onQuitar: (id: string) => void;
  onMarcar: (entry: GroupItem, status: ItemStatus) => void;
}) {
  const [giro, setGiro] = useState(0);
  const [girando, setGirando] = useState(false);
  const [ganador, setGanador] = useState<string | null>(null);
  const [duracion, setDuracion] = useState(DURACION_MS);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // El giro acumulado también en una ref: "Girar sin este" vuelve a girar antes de que React actualice el estado
  const giroRef = useRef(0);
  const mover = (deg: number) => {
    giroRef.current = deg;
    setGiro(deg);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const n = items.length;
  const a = n ? 360 / n : 360;
  const sale = items.find((i) => i.id === ganador) ?? null;
  const etiqueta = n <= 8 ? { size: 13, max: 18 } : n <= 16 ? { size: 11, max: 14 } : { size: 9, max: 11 };

  function girar(lista = items) {
    if (lista.length < 2) return;
    const w = alAzar(lista.length);
    const paso = 360 / lista.length;
    const centro = (w + 0.5) * paso;
    // Un poco corrido dentro de la porción, para que no caiga siempre en el medio
    const ajuste = (alAzar(1000) / 1000 - 0.5) * paso * 0.6;
    const actual = ((giroRef.current % 360) + 360) % 360;
    const falta = (((-centro - ajuste - actual) % 360) + 360) % 360;
    const ms = sinMovimiento() ? 0 : DURACION_MS;
    setDuracion(ms);
    setGanador(null);
    setGirando(true);
    mover(giroRef.current + VUELTAS * 360 + falta);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setGirando(false);
      setGanador(lista[w]?.id ?? null);
    }, ms + 50);
  }

  function sinEste() {
    if (!sale) return;
    const resto = items.filter((i) => i.id !== sale.id);
    onQuitar(sale.id);
    setGanador(null);
    // La rueda se vuelve a dibujar con una porción menos: se arranca desde arriba
    setDuracion(0);
    mover(0);
    if (resto.length >= 2) timer.current = setTimeout(() => girar(resto), 30);
  }

  const cerrar = (o: boolean) => {
    if (!o) {
      clearTimeout(timer.current);
      setGirando(false);
      setGanador(null);
      setDuracion(0);
      mover(0);
    }
    onOpenChange(o);
  };

  const tipo = sale?.item.mediaType ?? items[0]?.item.mediaType ?? "movie";
  const enCurso = statusLabel("in_progress", tipo);

  return (
    <Dialog open={open} onOpenChange={cerrar} title="Ruleta" description={`${n} en la rueda`} width="sm">
      <div className="flex flex-col items-center gap-5">
        <div className="relative w-full max-w-[320px]">
          {/* El puntero, arriba */}
          <svg aria-hidden="true" viewBox="0 0 28 26" className="absolute -top-2 left-1/2 z-10 w-7 -translate-x-1/2 drop-shadow">
            <path d="M14 26 L2 4 Q0 0 4 0 L24 0 Q28 0 26 4 Z" className="fill-coral" />
          </svg>
          <div
            className="aspect-square w-full"
            style={{ transform: `rotate(${giro}deg)`, transition: `transform ${duracion}ms cubic-bezier(0.17, 0.67, 0.12, 0.99)` }}
          >
            <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Rueda con ${items.map((i) => i.item.title).join(", ")}`} className="block size-full">
              <circle cx={C} cy={C} r={R + 4} className="fill-navy" />
              {items.map((entry, i) => {
                const medio = (i + 0.5) * a;
                const [tx, ty] = punto(medio, R * 0.58);
                return (
                  <g key={entry.id}>
                    <path d={porcion(i, n)} style={{ fill: colorDe(i, n) }} className="stroke-surface" strokeWidth={2} />
                    {n <= 30 && (
                      <text
                        x={tx}
                        y={ty}
                        transform={`rotate(${medio > 180 ? medio + 90 : medio - 90} ${tx} ${ty})`}
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="fill-navy font-sans font-extrabold"
                        style={{ fontSize: etiqueta.size }}
                      >
                        {recortar(entry.item.title, etiqueta.max)}
                      </text>
                    )}
                  </g>
                );
              })}
              <circle cx={C} cy={C} r={22} className="fill-surface stroke-navy" strokeWidth={4} />
            </svg>
          </div>
        </div>

        <div aria-live="polite" className="flex w-full flex-col items-center gap-3">
          {sale ? (
            <>
              <div className="flex w-full items-center gap-3.5 rounded-[24px] bg-sky p-2.5 pr-4">
                <Poster title={sale.item.title} src={sale.customImageUrl ?? sale.item.imageUrl} width={60} height={90} className="h-[90px] w-[60px] shrink-0 rounded-[10px]" titleClassName="text-[9px]" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-bold text-navy-2">¡Salió!</span>
                  <span className="line-clamp-2 font-display text-xl leading-tight font-semibold text-navy">{sale.item.title}</span>
                  {sale.item.year && <span className="text-sm font-semibold text-ink-soft">{sale.item.year}</span>}
                </div>
              </div>
              <div className="flex w-full flex-wrap justify-center gap-2">
                {sale.status !== "in_progress" && (
                  <Button size="sm" onClick={() => onMarcar(sale, "in_progress")}>
                    Marcar como {enCurso}
                  </Button>
                )}
                <Link to={`/item/${sale.item.id}`} className="flex h-11 items-center rounded-full bg-surface px-4 font-display text-[15px] text-navy no-underline shadow-float">
                  Ver ficha
                </Link>
              </div>
              <div className="flex flex-wrap justify-center gap-1">
                <Button variant="link" size="sm" onClick={() => girar()}>
                  Girar de nuevo
                </Button>
                {n > 2 && (
                  <Button variant="link" size="sm" onClick={sinEste}>
                    Girar sin este
                  </Button>
                )}
              </div>
            </>
          ) : (
            <Button size="lg" loading={girando} disabled={girando || n < 2} onClick={() => girar()} className="min-w-[180px]">
              {girando ? "Girando…" : "Girar"}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
