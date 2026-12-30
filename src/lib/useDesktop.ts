import { useSyncExternalStore } from "react";

// Escritorio desde 1024 px (pantallas.md: en móvil < 1024 px va la barra inferior)
const DESKTOP = "(min-width: 1024px)";

const subscribe = (cb: () => void) => {
  const mq = window.matchMedia(DESKTOP);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

export const useDesktop = () => useSyncExternalStore(subscribe, () => window.matchMedia(DESKTOP).matches);
