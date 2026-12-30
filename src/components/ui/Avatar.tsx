import { cn } from "@/lib/cn";

// sistema-visual.md §7.7. El color sale del orden de ingreso al grupo (joined_at); el creador es member-1.
// Clases escritas completas para que Tailwind las detecte.
const MEMBER_BG = [
  "bg-member-1", "bg-member-2", "bg-member-3", "bg-member-4",
  "bg-member-5", "bg-member-6", "bg-member-7", "bg-member-8",
] as const;

export const memberBg = (index: number) => MEMBER_BG[((index % 8) + 8) % 8] ?? MEMBER_BG[0];

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + second).toUpperCase();
}

type AvatarProps = {
  name: string;
  /** Posición del integrante por joined_at (0 = creador) */
  colorIndex: number;
  /** URL firmada de la foto, si tiene */
  src?: string | null;
  size?: number;
  deactivated?: boolean;
  /** Borde blanco de 3 px: solo dentro de una pila */
  ring?: boolean;
  className?: string;
};

export function Avatar({ name, colorIndex, src, size = 40, deactivated, ring, className }: AvatarProps) {
  const label = deactivated ? `${name} (cuenta desactivada)` : name;
  return (
    <span
      role="img"
      aria-label={label}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-display font-semibold select-none",
        deactivated ? "bg-tint text-ink-soft" : cn(memberBg(colorIndex), "text-white"),
        ring && "border-3 border-white",
        className,
      )}
    >
      {src && !deactivated ? <img src={src} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}

type StackPerson = { id: string; name: string; colorIndex: number; src?: string | null; deactivated?: boolean };

/** Pila: solape −12 px con borde blanco de 3 px */
export function AvatarStack({ people, size = 38, max = 4, className }: { people: StackPerson[]; size?: number; max?: number; className?: string }) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <span className={cn("inline-flex items-center", className)}>
      {shown.map((p, i) => (
        <Avatar key={p.id} {...p} size={size} ring className={i > 0 ? "-ml-3" : undefined} />
      ))}
      {rest > 0 && (
        <span
          style={{ width: size, height: size }}
          className="-ml-3 inline-flex items-center justify-center rounded-full border-3 border-white bg-tint text-sm font-extrabold text-navy"
          aria-label={`y ${rest} más`}
        >
          +{rest}
        </span>
      )}
    </span>
  );
}

/** Contenido de un círculo de avatar hecho a mano (barra lateral, Más, Inicio): la foto o las iniciales */
export function AvatarFace({ name, src }: { name: string; src?: string | null }) {
  return src ? <img src={src} alt="" className="size-full object-cover" /> : <>{initials(name)}</>;
}
