import { cn } from "@/lib/cn";
import { generos, type Genero } from "../generos";

// Etiquetas de género con su color (T-69): el mismo color para el mismo género en toda la app.

export function GeneroChip({ genero, size = "sm", className }: { genero: Genero; size?: "sm" | "md"; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full font-bold whitespace-nowrap text-navy",
        size === "sm" ? "h-6 px-2.5 text-xs" : "h-8 px-3 text-sm",
        genero.className,
        className,
      )}
    >
      {genero.label}
    </span>
  );
}

/** Los géneros de un item; `max` corta la lista (las tarjetas muestran 2) */
export function GeneroChips({ names, max, size, className }: { names: string[]; max?: number; size?: "sm" | "md"; className?: string }) {
  const lista = generos(names).slice(0, max);
  if (!lista.length) return null;
  return (
    <ul aria-label="Géneros" className={cn("m-0 flex list-none flex-wrap gap-1.5 p-0", className)}>
      {lista.map((g) => (
        <li key={g.key} className="flex">
          <GeneroChip genero={g} size={size} />
        </li>
      ))}
    </ul>
  );
}
