// Comprueba que todo código de error tenga mensaje en español (R-PL-23, tarea 5.6). Corre en `pnpm verify`.
// Fuentes: `RAISE(ABORT, '…')` de worker/migrations/*.sql y ERROR_CODES de shared/errors.ts.
// Destino: las llaves de MESSAGES en src/lib/errors.ts. Un código de un trigger que no esté en ERROR_CODES
// también falla: la API no podría devolverlo con su nombre y la SPA mostraría el mensaje genérico.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ERROR_CODES } from "../shared/errors";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const leer = (ruta: string) => readFileSync(join(raiz, ruta), "utf8");

const migraciones = readdirSync(join(raiz, "worker/migrations")).filter((f) => f.endsWith(".sql"));
const deTriggers = new Set<string>();
for (const f of migraciones) {
  for (const m of leer(`worker/migrations/${f}`).matchAll(/RAISE\s*\(\s*ABORT\s*,\s*'([^']+)'\s*\)/gi)) {
    if (m[1]) deTriggers.add(m[1]);
  }
}

// Llaves del objeto MESSAGES: `clave:` o `"clave:con:dos-puntos":`
const spa = leer("src/lib/errors.ts");
const bloque = /const MESSAGES[^{]*\{([\s\S]*?)\n\};/.exec(spa)?.[1];
if (!bloque) {
  console.error("No encontré `const MESSAGES = { … };` en src/lib/errors.ts");
  process.exit(1);
}
const conMensaje = new Set([...bloque.matchAll(/^\s*(?:"([^"]+)"|([a-z_]+))\s*:/gm)].map((m) => m[1] ?? m[2]));

const conocidos = new Set<string>(ERROR_CODES);
const fallas: string[] = [];
for (const c of deTriggers) if (!conocidos.has(c)) fallas.push(`'${c}' de un RAISE en las migraciones no está en shared/errors.ts`);
for (const c of new Set([...ERROR_CODES, ...deTriggers])) if (!conMensaje.has(c)) fallas.push(`'${c}' no tiene mensaje en src/lib/errors.ts`);

if (fallas.length) {
  console.error(`Códigos de error sin mensaje (R-PL-23):\n- ${fallas.join("\n- ")}`);
  process.exit(1);
}
console.log(`Códigos de error: ${conocidos.size} en shared/errors.ts y ${deTriggers.size} de triggers, todos con mensaje.`);
