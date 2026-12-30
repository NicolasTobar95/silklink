import { generos } from "./generos";

// Buscador de la lista del grupo (T-101): en el navegador, sobre la lista ya cargada del tipo abierto. Busca en el
// título, los géneros y las etiquetas, sin importar mayúsculas ni tildes ("accion" encuentra "Acción"). Vive en la
// URL (?q=) como los filtros.

/** Minúsculas y sin tildes, para comparar */
export const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

type Buscable = { item: { title: string; genres: string[] }; tags: { label: string }[] };

/** ¿El item coincide con el texto? Cada palabra tiene que aparecer en el título, un género o una etiqueta */
export function coincide(q: string) {
  const palabras = normalizar(q).split(/\s+/).filter(Boolean);
  if (!palabras.length) return () => true;
  return (i: Buscable) => {
    const textos = [i.item.title, ...i.item.genres, ...generos(i.item.genres).map((g) => g.label), ...i.tags.map((t) => t.label)].map(normalizar);
    return palabras.every((p) => textos.some((t) => t.includes(p)));
  };
}
