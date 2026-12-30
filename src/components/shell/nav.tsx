import type { ReactNode } from "react";
import { Bookmark, CalendarDays, Clapperboard, Clock, Download, Ellipsis, Trash2, Users } from "lucide-react";

// Secciones del grupo y accesos (pantallas.md F1, sistema visual §7.9 y §7.10). Íconos de 24 px, trazo 2,4.

/** Ícono del mapa: tres nodos unidos por hilos (docs/diseno/assets/icono-mapa.svg) */
export function MapIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 6a2 2 0 1 1-4 0a2 2 0 1 1 4 0M20 5a2 2 0 1 1-4 0a2 2 0 1 1 4 0M14 18a2 2 0 1 1-4 0a2 2 0 1 1 4 0M6.8 6.7l3.9 9.5M16.6 6.5l-3.6 9.7M7 6l9-1" />
    </svg>
  );
}

const icon = (Cmp: typeof Clock, size = 24) => <Cmp size={size} strokeWidth={2.4} aria-hidden="true" />;

export type NavItem = { to: string; label: string; icon: ReactNode; hint?: string; blob?: string };

export const groupSections = (g: string, size = 24): NavItem[] => [
  { to: `/g/${g}/mapa`, label: "Mapa", icon: <MapIcon size={size} /> },
  { to: `/g/${g}/catalogo`, label: "Catálogo", icon: icon(Clapperboard, size) },
  { to: `/g/${g}/planes`, label: "Planes", icon: icon(CalendarDays, size) },
];

export const moreIcon = icon(Ellipsis);

const biblioteca = (size: number): NavItem => ({ to: "/biblioteca", label: "Mi biblioteca", hint: "Privada, solo tú", blob: "bg-lilac", icon: icon(Bookmark, size) });
const papelera = (g: string, size: number): NavItem => ({ to: `/g/${g}/papelera`, label: "Papelera", hint: "Recupera lo borrado", blob: "bg-pink", icon: icon(Trash2, size) });
const ajustes = (g: string, size: number): NavItem => ({ to: `/g/${g}/ajustes`, label: "Ajustes del grupo", hint: "Integrantes e invitaciones", blob: "bg-cream", icon: icon(Users, size) });
export const activityItem = (g: string, size = 24): NavItem => ({ to: `/g/${g}/actividad`, label: "Actividad", hint: "Lo último del grupo", blob: "bg-blue-tint", icon: icon(Clock, size) });

/** Accesos de la barra lateral (§7.10) */
export const sidebarShortcuts = (g: string): NavItem[] => [biblioteca(20), papelera(g, 20), ajustes(g, 20)];

/** Filas de "Más" (F1), con su mancha de color y ayuda */
export const moreItems = (g: string): NavItem[] => [biblioteca(22), activityItem(g, 22), papelera(g, 22), ajustes(g, 22)];

export const installShortcut: NavItem = {
  to: "/instalar",
  label: "Instalar la app",
  hint: "Para recibir recordatorios",
  blob: "bg-mint",
  icon: icon(Download, 22),
};
