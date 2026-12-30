// Zonas horarias para el selector de Mi cuenta (R-CG-07): la lista de Intl, con nombre legible y desfase.
import { supportedTimeZones } from "@/lib/fechas";

export type Zona = { id: string; ciudad: string; desfase: string; region: string; busqueda: string };

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
export const normalizar = sinTildes;

function parte(tz: string, timeZoneName: "shortOffset" | "longGeneric", now: Date) {
  return new Intl.DateTimeFormat("es", { timeZone: tz, timeZoneName }).formatToParts(now).find((p) => p.type === "timeZoneName")?.value ?? "";
}

/** "America/Santiago" → { ciudad: "Santiago", desfase: "GMT−3", region: "hora de Chile" } */
export function zona(id: string, now = new Date()): Zona {
  const ciudad = id === "UTC" ? "UTC" : (id.split("/").pop() ?? id).replace(/_/g, " ");
  const desfase = parte(id, "shortOffset", now).replace("-", "−");
  const region = parte(id, "longGeneric", now);
  return { id, ciudad, desfase, region, busqueda: sinTildes(`${id} ${ciudad} ${region} ${desfase}`) };
}

/** "Santiago (GMT−3)", como en el mockup */
export const etiquetaZona = (z: Zona) => `${z.ciudad} (${z.desfase})`;

let cache: Zona[] | undefined;

export function todasLasZonas(): Zona[] {
  cache ??= supportedTimeZones()
    .map((id) => zona(id))
    .sort((a, b) => a.ciudad.localeCompare(b.ciudad, "es"));
  return cache;
}
