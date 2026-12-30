import { toast } from "@/components/ui/Toast";

// Registro del service worker y aviso de versión nueva (R-PL-09, pantallas.md G, patrones §14).
// Solo en producción: en `pnpm dev` un service worker cachearía módulos de Vite y confundiría la recarga.

const UPDATE_TOAST_ID = "actualizacion";

// Solo se recarga si la persona tocó "Actualizar". Con clientsClaim, la PRIMERA instalación también
// dispara controllerchange: sin esta marca, un visitante nuevo vería una recarga inesperada.
let actualizacionPedida = false;

function avisarVersionNueva(waiting: ServiceWorker) {
  toast("Hay una versión nueva", {
    id: UPDATE_TOAST_ID,
    duration: Infinity, // persistente hasta que la persona decida
    action: {
      label: "Actualizar",
      onClick: () => {
        actualizacionPedida = true;
        waiting.postMessage({ type: "SKIP_WAITING" });
      },
    },
  });
}

export async function registerServiceWorker(): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!actualizacionPedida) return;
    actualizacionPedida = false;
    window.location.reload();
  });

  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });

  // Ya había una versión esperando (se descargó en una visita anterior)
  if (registration.waiting && navigator.serviceWorker.controller) avisarVersionNueva(registration.waiting);

  registration.addEventListener("updatefound", () => {
    const installing = registration.installing;
    installing?.addEventListener("statechange", () => {
      // Solo hay "versión nueva" si ya había una controlando la página (no en la primera instalación)
      if (installing.state === "installed" && navigator.serviceWorker.controller) avisarVersionNueva(installing);
    });
  });

  // Revisa si hay versión nueva al volver a la app (una petición liviana al servidor)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void registration.update().catch(() => undefined);
  });
}
