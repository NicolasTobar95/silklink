import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";

// Instalar la PWA (R-PL-08, R-PN-20, pantallas.md F4). Chrome/Edge en Android y escritorio disparan
// `beforeinstallprompt` una vez, muy temprano: se guarda aquí al cargar el módulo (main.tsx lo importa)
// para que /instalar y el banner puedan abrir el diálogo nativo más tarde.

/** No está en los tipos del DOM: solo existe en navegadores Chromium */
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    // Sin preventDefault el navegador mostraría su propia barra: usamos el banner propio
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    emit();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** La app ya corre instalada (pantalla de inicio o ventana propia) */
export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone/iPad. iPadOS se presenta como Mac: se distingue por la pantalla táctil. */
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

/** Safari de verdad: en iOS, Chrome, Firefox y Edge agregan CriOS, FxiOS y EdgiOS */
export const isSafari = () => /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS|Chrome|Chromium|Android/.test(navigator.userAgent);

export type InstallState = {
  /** Ya instalada: no hay nada que ofrecer */
  installed: boolean;
  ios: boolean;
  safari: boolean;
  /** Hay un diálogo nativo listo (Android/escritorio con Chromium) */
  canPrompt: boolean;
  /** Abre el diálogo nativo; true si la persona aceptó */
  prompt: () => Promise<boolean>;
};

const Ctx = createContext<InstallState | null>(null);

export function InstallPromptProvider({ children }: { children: ReactNode }) {
  const canPrompt = useSyncExternalStore(subscribe, () => deferred !== null);
  const justInstalled = useSyncExternalStore(subscribe, () => installed);

  const value = useMemo<InstallState>(
    () => ({
      installed: justInstalled || isStandalone(),
      ios: isIOS(),
      safari: isSafari(),
      canPrompt,
      prompt: async () => {
        const e = deferred;
        if (!e) return false;
        // Cada evento sirve una sola vez
        deferred = null;
        emit();
        await e.prompt();
        return (await e.userChoice).outcome === "accepted";
      },
    }),
    [canPrompt, justInstalled],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useInstallPrompt(): InstallState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useInstallPrompt fuera de InstallPromptProvider");
  return ctx;
}
