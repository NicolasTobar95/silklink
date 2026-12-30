import { generos, type Genero } from "./generos";

// Filtros de la lista del grupo y de Mi biblioteca (T-70). Todo en el navegador sobre la lista ya cargada; los
// valores viven en la URL para que el botón atrás y recargar los conserven:
//   ?g=accion,drama  géneros (cualquiera de ellos)
//   ?mia=si|no       evaluadas por mí / sin evaluar por mí
//   ?juntos=4        promedio del grupo de al menos 4 (solo grupo)
//   ?por=<userId>    lo puso en la lista esa persona (solo grupo)
//   ?et=solos,remote play  etiquetas del grupo, en minúsculas (cualquiera de ellas; solo grupo, R-CA-33)

export type Filtros = { generos: string[]; mia: "si" | "no" | null; juntos: number | null; por: string | null; etiquetas: string[] };

export const JUNTOS_OPCIONES = [3, 4, 4.5] as const;

export function leerFiltros(params: URLSearchParams): Filtros {
  const mia = params.get("mia");
  const juntos = Number(params.get("juntos"));
  return {
    generos: (params.get("g") ?? "").split(",").filter(Boolean),
    mia: mia === "si" || mia === "no" ? mia : null,
    juntos: (JUNTOS_OPCIONES as readonly number[]).includes(juntos) ? juntos : null,
    por: params.get("por") || null,
    etiquetas: (params.get("et") ?? "").split(",").filter(Boolean),
  };
}

/** Cambios de URL para escribir los filtros (null borra el parámetro) */
export function filtrosAParams(f: Filtros): Record<string, string | null> {
  return {
    g: f.generos.length ? f.generos.join(",") : null,
    mia: f.mia,
    juntos: f.juntos === null ? null : String(f.juntos),
    por: f.por,
    et: f.etiquetas.length ? f.etiquetas.join(",") : null,
  };
}

export const SIN_FILTROS: Filtros = { generos: [], mia: null, juntos: null, por: null, etiquetas: [] };

export const cuantosFiltros = (f: Filtros) =>
  (f.generos.length ? 1 : 0) + (f.mia ? 1 : 0) + (f.juntos !== null ? 1 : 0) + (f.por ? 1 : 0) + (f.etiquetas.length ? 1 : 0);

/** Lo mínimo que un item necesita para filtrarse, en la lista del grupo o en la biblioteca */
export type Filtrable = { genres: string[]; myRating: number | null; groupAvg?: number | null; addedBy?: string | null; tags?: { label: string }[] };

export function cumpleFiltros(f: Filtros) {
  return (i: Filtrable) => {
    if (f.generos.length) {
      const keys = new Set(generos(i.genres).map((g) => g.key));
      if (!f.generos.some((k) => keys.has(k))) return false;
    }
    if (f.mia === "si" && i.myRating === null) return false;
    if (f.mia === "no" && i.myRating !== null) return false;
    if (f.juntos !== null && (i.groupAvg ?? null) === null) return false;
    if (f.juntos !== null && (i.groupAvg ?? 0) < f.juntos) return false;
    if (f.por && i.addedBy !== f.por) return false;
    if (f.etiquetas.length) {
      const propias = new Set((i.tags ?? []).map((t) => t.label.toLowerCase()));
      if (!f.etiquetas.some((e) => propias.has(e))) return false;
    }
    return true;
  };
}

/** Géneros presentes en una lista, ordenados por nombre, para ofrecerlos en el filtro */
export function generosDe(items: { genres: string[] }[]): Genero[] {
  const porKey = new Map<string, Genero>();
  for (const i of items) for (const g of generos(i.genres)) porKey.set(g.key, g);
  return [...porKey.values()].sort((a, b) => a.label.localeCompare(b.label, "es"));
}
