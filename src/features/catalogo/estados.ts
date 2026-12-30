import { itemStatus, mediaType, type ItemStatus, type MediaType } from "@shared/enums";

// Textos del catálogo que dependen del tipo (spec 03 "Etiquetas visibles", pantallas.md D1)

export const TABS: { value: MediaType; label: string }[] = [
  { value: "movie", label: "Pelis" },
  { value: "series", label: "Series" },
  { value: "anime", label: "Anime" },
  { value: "game", label: "Juegos" },
];

export const isMediaType = (v: string | null): v is MediaType => (mediaType as readonly string[]).includes(v ?? "");

/** "Agregar {peli|serie|anime|juego}" */
export const SINGULAR: Record<MediaType, string> = { movie: "peli", series: "serie", anime: "anime", game: "juego" };

/** "Lo que queremos *ver*" / "*jugar*" */
export const verbo = (t: MediaType) => (t === "game" ? "jugar" : "ver");

const DONE: Record<MediaType, string> = { movie: "Vista", series: "Vista", anime: "Visto", game: "Jugado" };

export function statusLabel(status: ItemStatus, t: MediaType): string {
  if (status === "pending") return "Pendiente";
  if (status === "in_progress") return t === "game" ? "Jugando" : "Viendo";
  return DONE[t];
}

/** En la biblioteca un item puede no tener estado (solo nota o notas privadas): "Sin estado" (R-CA-12) */
export const libraryStatusLabel = (status: ItemStatus | null, t: MediaType) => (status === null ? "Sin estado" : statusLabel(status, t));

/** Secciones en orden R-CA-17: en curso → pendiente → terminado */
export const SECTIONS: ItemStatus[] = ["in_progress", "pending", "done"];
/** Opciones del menú de estado, en el orden del ciclo de vida */
export const STATUS_OPTIONS: ItemStatus[] = [...itemStatus];

export function sectionTitle(status: ItemStatus, t: MediaType): string {
  if (status === "pending") return "Pendientes";
  return status === "in_progress" ? statusLabel(status, t) : `${DONE[t]}s`;
}

/** Sección vacía (pantallas.md D1). Los juegos cambian "ver/visto" por "jugar/jugado" (T-48). */
export function emptySection(status: ItemStatus, t: MediaType): { title: string; text: string } {
  const juego = t === "game";
  if (status === "in_progress") return { title: "Nada en curso", text: "¿Empezamos algo de la lista?" };
  if (status === "pending") return { title: "Nada pendiente", text: `Agreguen algo para ${verbo(t)} juntos.` };
  return juego
    ? { title: "Todavía nada jugado", text: "Lo que marquen como jugado aparecerá aquí." }
    : { title: "Todavía nada visto", text: "Lo que marquen como visto aparecerá aquí." };
}
