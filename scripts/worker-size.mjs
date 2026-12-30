// Mide el tamaño comprimido del Worker que genera `vite build` y falla si pasa de 2,5 MB (R-PL-25).
// El plan gratis de Cloudflare acepta hasta 3 MB comprimido.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const LIMIT = 2.5 * 1024 * 1024;
const dist = "dist";

// @cloudflare/vite-plugin deja el Worker en dist/<nombre-del-worker>/ y la SPA en dist/client/
const workerDir = readdirSync(dist)
  .map((d) => join(dist, d))
  .find((d) => statSync(d).isDirectory() && !d.endsWith("client"));
if (!workerDir) {
  console.error("No encontré la carpeta del Worker en dist/. ¿Corrió vite build?");
  process.exit(1);
}

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(m?js|wasm)$/.test(name)) files.push(p);
  }
};
walk(workerDir);

const raw = files.reduce((n, f) => n + statSync(f).size, 0);
const gz = files.reduce((n, f) => n + gzipSync(readFileSync(f), { level: 9 }).length, 0);
const kib = (b) => `${(b / 1024).toFixed(0)} KiB`;
console.log(`Worker (${workerDir}): ${kib(raw)} sin comprimir, ${kib(gz)} comprimido (límite de aviso ${kib(LIMIT)})`);
if (gz > LIMIT) {
  console.error("El Worker pasa de 2,5 MB comprimido: revisa qué dependencia lo infló (AGENTS.md §4).");
  process.exit(1);
}
