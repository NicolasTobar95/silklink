// Genera los íconos de la PWA (R-PL-06) desde docs/diseno/assets/logo.svg sobre fondo sky (#EAF2FC).
// Uso: pnpm tsx scripts/generar-iconos.ts   (requiere `pnpm exec playwright install chromium`)
// Sin dependencias nuevas: dibuja el SVG con el Chromium de Playwright y guarda capturas PNG.
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const SKY = "#EAF2FC"; // --color-sky de tokens.css
const logo = readFileSync("docs/diseno/assets/logo.svg", "utf8");
const out = "public/icons";
mkdirSync(out, { recursive: true });

// maskable: el sistema recorta hasta un círculo del 80 % central, así que el logo ocupa menos
const ICONS = [
  { file: "icon-192.png", size: 192, logoRatio: 0.72 },
  { file: "icon-512.png", size: 512, logoRatio: 0.72 },
  { file: "icon-512-maskable.png", size: 512, logoRatio: 0.52 },
  { file: "apple-touch-icon.png", size: 180, logoRatio: 0.68 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const { file, size, logoRatio } of ICONS) {
  const logoPx = Math.round(size * logoRatio);
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;width:${size}px;height:${size}px;background:${SKY};display:flex;align-items:center;justify-content:center">
       <div style="width:${logoPx}px;height:${logoPx}px">${logo.replace("<svg", '<svg width="100%" height="100%"')}</div>
     </body></html>`,
  );
  await page.screenshot({ path: `${out}/${file}`, omitBackground: false });
  console.log(`${out}/${file} (${size}×${size})`);
}
await browser.close();
