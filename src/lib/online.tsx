import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

// Sin conexión (pantallas.md G, R-PL-07): el MVP no guarda nada offline. Con la red caída se muestra el banner y
// se deshabilitan las acciones de guardar (Button las desactiva solo con useCanSave).

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

/** Se puede guardar: hay conexión */
export const useCanSave = useOnline;

/**
 * Banner fijo arriba, navy con texto blanco (G). Mientras se ve, deja su alto en `--offline-h` y marca
 * `data-offline` en <html>: globals.css baja el contenido para que el banner no tape la cabecera.
 */
export function OfflineBanner() {
  const online = useOnline();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    if (online || !el) {
      delete root.dataset.offline;
      root.style.removeProperty("--offline-h");
      return;
    }
    const medir = () => root.style.setProperty("--offline-h", `${el.offsetHeight}px`);
    medir();
    root.dataset.offline = "";
    // El texto puede pasar a dos líneas al girar el teléfono
    const obs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    obs?.observe(el);
    return () => {
      obs?.disconnect();
      delete root.dataset.offline;
      root.style.removeProperty("--offline-h");
    };
  }, [online]);

  return (
    <div
      ref={ref}
      role="status"
      aria-live="polite"
      className={online ? "sr-only" : "fixed inset-x-0 top-0 z-[60] bg-navy px-4 pt-[calc(10px+env(safe-area-inset-top))] pb-2.5 text-center text-[15px] font-bold text-white"}
    >
      {online ? "" : "Sin conexión. Mostramos lo último que cargaste."}
    </div>
  );
}
