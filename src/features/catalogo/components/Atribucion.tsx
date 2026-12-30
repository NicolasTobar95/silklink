import type { CatalogSource } from "@shared/enums";
import { cn } from "@/lib/cn";

// Atribución de las APIs (R-CA-10). Corta ("Datos de TMDB") en el pie del agregar; completa en la ficha de
// items de TMDB y en "Acerca de". Los items manuales no llevan.

const NOMBRE: Partial<Record<CatalogSource, string>> = { tmdb: "TMDB", igdb: "IGDB" };

export function Atribucion({ source, completa, className }: { source: CatalogSource; completa?: boolean; className?: string }) {
  const nombre = NOMBRE[source];
  if (!nombre) return null;
  return (
    <p className={cn("m-0 text-xs font-semibold text-ink-soft", className)}>
      {completa ? `Este producto usa la API de ${nombre} pero no está respaldado ni certificado por ${nombre}.` : `Datos de ${nombre}`}
    </p>
  );
}
