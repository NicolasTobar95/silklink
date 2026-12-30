// Fechas compartidas entre la SPA y el Worker (patrones §8). El resto de los helpers llega con las pantallas.
import { format } from "date-fns";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { es } from "date-fns/locale";
import type { DatePrecision } from "./enums";

/** Zona IANA válida para el runtime actual (R-CG-02). Intl lanza RangeError si no existe. */
export function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("es", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

let zones: Set<string> | undefined;

/** Zonas del selector de Mi cuenta (R-CG-07): la lista de Intl, la misma en el navegador y en el Worker */
export function supportedTimeZones(): string[] {
  return Intl.supportedValuesOf("timeZone");
}

export function isSupportedTimeZone(tz: string): boolean {
  zones ??= new Set([...supportedTimeZones(), "UTC"]);
  return zones.has(tz);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Fecha de un recuerdo (R-MR-02, pantallas.md C1–C3). happened_on es una fecha de calendario sin zona
 * ('YYYY-MM-DD'). NUNCA new Date("2024-02-14"): eso es medianoche UTC y en Chile se ve como el 13.
 * Larga: "Miércoles 14 de febrero, 2024" · "Febrero de 2024" · "2024". Corta: "14 feb 2024" · "Feb 2024" · "2024".
 */
export function formatMemoryDate(dateStr: string, precision: DatePrecision, style: "short" | "long" = "long") {
  const [y = 1970, m = 1, d = 1] = dateStr.split("-").map(Number);
  if (precision === "year") return String(y);
  const local = new Date(y, m - 1, d); // construida y formateada en la misma zona: no se corre de día
  if (precision === "month") return cap(format(local, style === "long" ? "MMMM 'de' yyyy" : "MMM yyyy", { locale: es }));
  return style === "long" ? cap(format(local, "EEEE d 'de' MMMM, yyyy", { locale: es })) : format(local, "d MMM yyyy", { locale: es });
}

/** Instante (ms UTC) → texto en la zona del usuario, con mayúscula inicial */
export function formatInstant(ms: number, tz: string, pattern: string) {
  return cap(formatInTimeZone(ms, tz, pattern, { locale: es }));
}

/** Fecha de calendario 'YYYY-MM-DD' de un instante en una zona */
export const localDate = (ms: number, tz: string) => formatInTimeZone(ms, tz, "yyyy-MM-dd");

/** Hora 'HH:mm' de un instante en una zona */
export const localTime = (ms: number, tz: string) => formatInTimeZone(ms, tz, "HH:mm");

/** "Sábado 4 de octubre · 21:00" (PlanTicket, patrones §8) */
export const planDate = (ms: number, tz: string) => formatInstant(ms, tz, "EEEE d 'de' MMMM '·' HH:mm");

/** Fecha y hora escritas por el usuario en SU zona → ms UTC para guardar en starts_at (R-PN-02) */
export function localToUtc(dateYYYYMMDD: string, timeHHmm: string, tz: string): number {
  return fromZonedTime(`${dateYYYYMMDD}T${timeHHmm}:00`, tz).getTime();
}

/** Ciudad de una zona IANA para la ayuda "Hora de {ciudad}": America/Santiago → "Santiago", America/Argentina/Buenos_Aires → "Buenos Aires" */
export function cityOf(tz: string): string {
  if (tz === "UTC") return "UTC";
  return (tz.split("/").pop() ?? tz).replace(/_/g, " ");
}

/**
 * Cuándo es un plan, dicho desde el día de quien lo lee (R-PN-13): "hoy a las 21:00", "mañana a las 21:00" o
 * "sábado 4 de octubre a las 21:00". Compara fechas de calendario en la zona del destinatario.
 */
export function cuandoEs(startsAt: number, now: number, tz: string): string {
  const dia = localDate(startsAt, tz);
  const hora = localTime(startsAt, tz);
  const hoy = localDate(now, tz);
  // Mañana = el día de calendario siguiente a hoy en esa zona (sumar 24 h puede fallar con cambio de horario)
  const [y = 1970, m = 1, d = 1] = hoy.split("-").map(Number);
  const manana = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  if (dia === hoy) return `hoy a las ${hora}`;
  if (dia === manana) return `mañana a las ${hora}`;
  return `${formatInTimeZone(startsAt, tz, "EEEE d 'de' MMMM", { locale: es })} a las ${hora}`;
}
