/// <reference lib="webworker" />
// Service worker (R-PL-07, R-PL-09, patrones §14). Lo compila @serwist/vite a /sw.js.
// MVP sin lectura ni edición offline: se precachea el shell de la app y se guardan las miniaturas de R2 (T-89);
// /api y /ws nunca se cachean.
import { NetworkOnly, Serwist, type PrecacheEntry } from "serwist";
import { CACHE_PORTADAS, esPortada, servirPortada } from "./lib/portadas";

declare const self: ServiceWorkerGlobalScope & { __SW_MANIFEST: Array<PrecacheEntry | string> };

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  // R-PL-09: la versión nueva espera hasta que la persona toca "Actualizar"
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: false,
  // Sin red, cualquier navegación recibe el shell; la SPA detecta que no hay conexión y muestra /offline
  fallbacks: {
    entries: [{ url: "/index.html", matcher: ({ request }) => request.mode === "navigate" }],
  },
  // R-PL-07: /api y /ws nunca se cachean. Las navegaciones van siempre a la red y no se guardan; la estrategia
  // existe solo para que el fallback de arriba tenga dónde engancharse.
  runtimeCaching: [
    { matcher: ({ request }) => request.mode === "navigate", handler: new NetworkOnly() },
    // T-89: las miniaturas de R2 se guardan por su clave, sin la firma que cambia cada hora (src/lib/portadas.ts).
    // Si algo falla (cuota llena, CORS), la foto se pide como siempre.
    {
      matcher: ({ url }) => esPortada(url),
      handler: async ({ url, request }) => {
        try {
          const cache = await caches.open(CACHE_PORTADAS);
          // cache "reload": si un <img> ya bajó esta URL sin CORS, la copia de la caché HTTP no trae
          // Access-Control-Allow-Origin (R2 no manda Vary: Origin) y la petición CORS fallaría
          return await servirPortada(url, cache, (href) => fetch(href, { mode: "cors", credentials: "omit", cache: "reload" }));
        } catch {
          return fetch(request);
        }
      },
    },
  ],
});

// La SPA pide activar la versión nueva cuando la persona toca "Actualizar" (R-PL-09)
self.addEventListener("message", (event) => {
  if ((event.data as { type?: string } | null)?.type === "SKIP_WAITING") void self.skipWaiting();
});

// Push (R-PN-17, patrones §14): el payload es {title, body, url, tag} del outbox
type PushData = { title?: string; body?: string; url?: string; tag?: string | null };

self.addEventListener("push", (event) => {
  let data: PushData;
  try {
    data = (event.data?.json() ?? {}) as PushData;
  } catch {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(data.title ?? "SilkLink", {
      body: data.body ?? "",
      // Un recordatorio nuevo del mismo plan reemplaza al anterior en el celular (R-PN-13)
      ...(data.tag ? { tag: data.tag } : {}),
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-72.png",
      data: { url: data.url ?? "/inicio" },
    }),
  );
});

// Tocar la notificación: enfoca una ventana abierta de la app y navega; si no hay, abre una nueva (R-PN-17)
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const raw = (event.notification.data as { url?: unknown } | null)?.url;
  const url = new URL(typeof raw === "string" && raw.startsWith("/") ? raw : "/inicio", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const win = wins.find((w) => w.url.startsWith(self.location.origin));
      if (win) {
        await win.focus();
        await win.navigate(url).catch(() => null);
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});

serwist.addEventListeners();
