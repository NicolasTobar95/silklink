import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { QueryClientProvider } from "@tanstack/react-query";
// Fuentes autoalojadas, solo el subconjunto latino (cubre tildes y ñ)
import "@fontsource/fredoka/latin-500.css";
import "@fontsource/fredoka/latin-600.css";
import "@fontsource/nunito/latin-400.css";
import "@fontsource/nunito/latin-600.css";
import "@fontsource/nunito/latin-700.css";
import "@fontsource/nunito/latin-800.css";
import "@fontsource/dm-serif-display/latin-400-italic.css";
import "./styles/globals.css";
import { InstallPromptProvider } from "./components/pwa/InstallPromptProvider";
import { Toaster } from "./components/ui/Toast";
import { OfflineBanner } from "./lib/online";
import { registerServiceWorker } from "./lib/pwa";
import { queryClient } from "./lib/query";
import { router } from "./routes";
import { Offline } from "./routes/estados";

const root = document.getElementById("root");
if (!root) throw new Error("Falta #root en index.html");

// R-PL-07: sin conexión al abrir, el service worker entrega el shell y aquí se muestra solo el aviso.
// No hay lectura ni edición offline en el MVP. "Reintentar" recarga la misma URL.
const offlineAlAbrir = !navigator.onLine;

createRoot(root).render(
  <StrictMode>
    {offlineAlAbrir ? (
      <Offline />
    ) : (
      <QueryClientProvider client={queryClient}>
        <InstallPromptProvider>
          <RouterProvider router={router} />
          <OfflineBanner />
          <Toaster />
        </InstallPromptProvider>
      </QueryClientProvider>
    )}
  </StrictMode>,
);

void registerServiceWorker();
