import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { es } from "date-fns/locale";

// Fechas en pantalla, siempre en la zona del perfil (AGENTS.md §4, patrones §8). En la base son ms UTC.
export * from "@shared/fechas";

/** "8 de octubre", para usar dentro de una frase */
export const dayMonth = (ms: number, tz: string) => formatInTimeZone(ms, tz, "d 'de' MMMM", { locale: es });

/** "3 nov 2026": fecha corta de un instante (T-97, fecha de terminado en la Lista) */
export const fechaCorta = (ms: number, tz: string) => formatInTimeZone(ms, tz, "d MMM yyyy", { locale: es });

/** "3 de noviembre de 2026" */
export const fechaLarga = (ms: number, tz: string) => formatInTimeZone(ms, tz, "d 'de' MMMM 'de' yyyy", { locale: es });

/** Instante → fecha de calendario 'YYYY-MM-DD' en la zona (valor de un <input type="date">) */
export const fechaDeInstante = (ms: number, tz: string) => formatInTimeZone(ms, tz, "yyyy-MM-dd");

/** 'YYYY-MM-DD' → mediodía de ese día en la zona, en ms UTC (así ningún cambio de zona lo corre de día) */
export const mediodiaEn = (fecha: string, tz: string) => fromZonedTime(`${fecha}T12:00:00`, tz).getTime();

/** Hoy en la zona del usuario, como fecha de calendario 'YYYY-MM-DD' (fecha por defecto de un recuerdo nuevo) */
export const todayIn = (tz: string) => formatInTimeZone(Date.now(), tz, "yyyy-MM-dd");
