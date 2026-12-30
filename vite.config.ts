import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { serwist } from "@serwist/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    // Corre el Worker (API, DO, D1, R2) dentro de workerd en `vite dev`: un solo origen para SPA y API.
    // EXTERNO_SIMULADO=1 en el proceso (lo pone Playwright) responde TMDB e IGDB con los fixtures aunque haya
    // claves en .dev.vars: el E2E no llama a las APIs reales (T-65).
    cloudflare(
      process.env.EXTERNO_SIMULADO === "1" ? { config: (config) => ({ vars: { ...config.vars, EXTERNO_SIMULADO: "1" } }) } : undefined,
    ),
    // PWA (R-PL-06..09, patrones §14). Precachea el shell de la SPA (dist/client).
    serwist({
      swSrc: "src/sw.ts",
      swDest: "sw.js",
      globDirectory: "dist/client",
      injectionPoint: "self.__SW_MANIFEST",
      rollupFormat: "iife",
      // Solo el shell: HTML, JS, CSS, fuentes woff2 y los íconos. Ni mapas de fuente ni el woff de respaldo.
      // La ilustración de /offline (Seda con la lata) también: es la única que se necesita sin red
      globPatterns: ["**/*.{html,js,css,woff2,svg,png,webmanifest}", "**/lata-*.webp"],
      globIgnores: ["sw.js", "**/*.map"],
    }),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@shared": fileURLToPath(new URL("./shared", import.meta.url)),
    },
  },
});
