import { cn } from "@/lib/cn";

// Logo de docs/diseno/assets/logo.svg y logo-sobre-azul.svg: el hilo cambia de color según el fondo.
// Los puntos son mustard y coral-light (tokens).
type Props = {
  /** Sobre la barra lateral royal el hilo va en blanco */
  onRoyal?: boolean;
  size?: number;
  /** Muestra la palabra "SilkLink" al lado */
  withName?: boolean;
  nameSize?: number;
  className?: string;
};

export function Logo({ onRoyal, size = 40, withName, nameSize = 26, className }: Props) {
  const mark = (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden={withName ? true : undefined} role={withName ? undefined : "img"} aria-label={withName ? undefined : "SilkLink"}>
      <path d="M6 20 C 10 4, 18 26, 22 8" className={onRoyal ? "stroke-white" : "stroke-navy"} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="6" cy="20" r="4" className="fill-mustard" />
      <circle cx="22" cy="8" r="4" className="fill-coral-light" />
    </svg>
  );
  if (!withName) return <span className={cn("inline-flex", className)}>{mark}</span>;
  return (
    <span className={cn("inline-flex items-center gap-2.5", onRoyal ? "text-white" : "text-navy", className)}>
      {mark}
      <span className="font-display leading-none font-semibold" style={{ fontSize: nameSize }}>
        SilkLink
      </span>
    </span>
  );
}
