// Agrega 300 recuerdos y 400 conexiones a un grupo para medir el mapa (R-MR-28, tarea 2.10).
// Uso: pnpm db:seed:grande                                         (D1 local, grupo "Ana & Beto" del seed)
//      pnpm db:seed:grande --env staging --grupo <groupId>         (staging; el autor es el owner del grupo)
// Siempre es el mismo conjunto (generador con semilla fija): correrlo dos veces falla por ids repetidos.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const RECUERDOS = 300;
const CONEXIONES = 400;
const GRUPO_SEED = "00000000-0000-4000-8000-0000000a0b00";

const args = process.argv.slice(2);
const opcion = (nombre: string) => {
  const i = args.indexOf(nombre);
  return i >= 0 ? args[i + 1] : undefined;
};
const entorno = opcion("--env");
const grupo = z.uuid().safeParse(opcion("--grupo") ?? (entorno ? undefined : GRUPO_SEED));
if ((entorno && entorno !== "staging") || !grupo.success) {
  console.error("Uso: pnpm db:seed:grande   o   pnpm db:seed:grande --env staging --grupo <groupId>");
  process.exit(1);
}
const g = grupo.data;

// mulberry32: el mismo mapa en cada ejecución (nada de Math.random, errores comunes 30)
let estado = 20240216;
const azar = () => {
  estado = (estado + 0x6d2b79f5) | 0;
  let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// UUID válido (versión 4, variante 9): el último bloque tiene 12 caracteres
const id = (prefijo: string, n: number) => `00000000-0000-4000-9000-${prefijo}${String(n).padStart(10, "0")}`;
const autor = `(SELECT user_id FROM group_members WHERE group_id = '${g}' AND role = 'owner' AND left_at IS NULL)`;
const ahora = Date.now();
const lineas: string[] = [];

// Espiral: separación parecida a la del acomodo automático (R-MR-10), fechas de 2015 a 2025
for (let i = 0; i < RECUERDOS; i++) {
  const angulo = i * 0.5;
  const radio = 260 * Math.sqrt(i + 1);
  const x = Math.round(radio * Math.cos(angulo));
  const y = Math.round(radio * Math.sin(angulo));
  const dia = new Date(Date.UTC(2015, 0, 1) + Math.floor(azar() * 11 * 365) * 86_400_000).toISOString().slice(0, 10);
  lineas.push(
    `INSERT INTO memories (id, group_id, title, body, happened_on, happened_precision, pos_x, pos_y, created_by, updated_by, created_at, updated_at) VALUES ('${id("01", i)}', '${g}', 'Recuerdo ${i + 1}', 'Texto de prueba para medir el mapa.', '${dia}', 'day', ${x}, ${y}, ${autor}, ${autor}, ${ahora + i}, ${ahora + i});`,
  );
}

// Cada recuerdo con su vecino en la espiral y el resto al azar, sin repetir pares
const pares = new Set<string>();
for (let i = 1; pares.size < CONEXIONES; i++) {
  const a = i < RECUERDOS ? i - 1 : Math.floor(azar() * RECUERDOS);
  const b = i < RECUERDOS ? i : Math.floor(azar() * RECUERDOS);
  if (a === b) continue;
  const [x, y] = [id("01", a), id("01", b)].sort() as [string, string];
  const par = `${x}|${y}`;
  if (pares.has(par)) continue;
  pares.add(par);
  lineas.push(
    `INSERT INTO memory_edges (id, group_id, memory_a, memory_b, created_by, created_at) VALUES ('${id("02", pares.size)}', '${g}', '${x}', '${y}', ${autor}, ${ahora});`,
  );
}

const archivo = join(tmpdir(), "silklink-seed-grande.sql");
writeFileSync(archivo, `${lineas.join("\n")}\n`);
const WRANGLER = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const destino = entorno ? ["--remote", "--env", entorno] : ["--local"];
execFileSync(process.execPath, [WRANGLER, "d1", "execute", "DB", ...destino, "--file", archivo], { stdio: "inherit" });
console.log(`Listo: ${RECUERDOS} recuerdos y ${CONEXIONES} conexiones en el grupo ${g}${entorno ? ` (${entorno})` : ""}.`);
