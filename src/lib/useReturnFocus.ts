import { useLayoutEffect, useRef } from "react";

/**
 * Devuelve el foco a quien abrió un diálogo u hoja sin `Trigger` de Radix (los que abre la URL: ?filtros=1,
 * ?r=…). Radix solo sabe volver a su propio Trigger; sin él, el foco caía en <body> (R-PL-05).
 * El efecto de layout corre antes de que Radix mueva el foco al contenido, así que guarda el disparador.
 */
export function useReturnFocus(open: boolean | undefined, hasTrigger: boolean) {
  const origen = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!open || hasTrigger) return;
    const a = document.activeElement;
    origen.current = a instanceof HTMLElement && a !== document.body ? a : null;
  }, [open, hasTrigger]);
  return (e: Event) => {
    const el = origen.current;
    if (hasTrigger || !el?.isConnected) return;
    e.preventDefault();
    el.focus();
  };
}
