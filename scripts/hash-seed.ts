// Genera worker/seed.sql con los usuarios de prueba (AGENTS.md §5): ana@silklink.test y beto@silklink.test,
// contraseña silklink123, ya verificados. El hash usa el mismo formato PBKDF2 que el Worker (patrones §4.2).
// Además (Fase 2): la pareja "Ana & Beto" con 12 recuerdos conectados y 3 items manuales en su lista.
// Uso: pnpm tsx scripts/hash-seed.ts   (luego pnpm db:reset)
import { writeFileSync } from "node:fs";
import { hashPassword } from "../worker/src/lib/password";

const PASSWORD = "silklink123";
const NOW = Date.UTC(2026, 9, 1, 12, 0, 0); // fijo: el seed no cambia en cada ejecución salvo el hash

const usuarios = [
  { id: "00000000-0000-4000-8000-00000000a0a0", email: "ana@silklink.test", name: "Ana", timezone: "America/Santiago" },
  { id: "00000000-0000-4000-8000-00000000b0b0", email: "beto@silklink.test", name: "Beto", timezone: "America/Santiago" },
];

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const lineas: string[] = [
  "-- Datos de desarrollo. Generado por scripts/hash-seed.ts: no editar a mano.",
  `-- Usuarios: ${usuarios.map((u) => u.email).join(", ")} · contraseña: ${PASSWORD}`,
];
for (const u of usuarios) {
  const hash = await hashPassword(PASSWORD);
  lineas.push(
    `INSERT INTO "user" (id, name, email, email_verified, timezone, created_at, updated_at) VALUES (${q(u.id)}, ${q(u.name)}, ${q(u.email)}, 1, ${q(u.timezone)}, ${NOW}, ${NOW});`,
    `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (${q(`${u.id}-cred`)}, ${q(u.id)}, 'credential', ${q(u.id)}, ${q(hash)}, ${NOW}, ${NOW});`,
    `INSERT INTO profiles (id, display_name, timezone, created_at, updated_at) VALUES (${q(u.id)}, ${q(u.name)}, ${q(u.timezone)}, ${NOW}, ${NOW});`,
  );
}
// --- Pareja, recuerdos e items (ids fijos: las pruebas E2E y seed-grande los conocen) ---
const [ana, beto] = usuarios as [(typeof usuarios)[number], (typeof usuarios)[number]];
const GRUPO = "00000000-0000-4000-8000-0000000a0b00";
const DIA = 24 * 60 * 60 * 1000;
// UUID válido (versión 4, variante 8): el último bloque tiene 12 caracteres
const id = (prefijo: string, n: number) => `00000000-0000-4000-8000-${prefijo}${String(n).padStart(8, "0")}`;
lineas.push(
  `INSERT INTO groups (id, name, kind, created_by, created_at, updated_at) VALUES (${q(GRUPO)}, 'Ana & Beto', 'pareja', ${q(ana.id)}, ${NOW}, ${NOW});`,
  `INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (${q(GRUPO)}, ${q(ana.id)}, 'owner', ${NOW}), (${q(GRUPO)}, ${q(beto.id)}, 'member', ${NOW + 1});`,
  `UPDATE profiles SET last_group_id = ${q(GRUPO)} WHERE id IN (${q(ana.id)}, ${q(beto.id)});`,
);

// [título, fecha, precisión, x, y, autor]
const recuerdos: [string, string, "day" | "month" | "year", number, number, string][] = [
  ["Nos conocimos", "2019-01-01", "year", 0, 0, ana.id],
  ["Primera cita en el cerro", "2019-03-16", "day", 300, -120, beto.id],
  ["Concierto en el Movistar", "2019-08-01", "month", 560, 40, ana.id],
  ["Viaje a Pucón", "2020-02-10", "day", 260, 260, beto.id],
  ["Cuarentena con pan casero", "2020-05-01", "month", -40, 380, ana.id],
  ["Adoptamos a Mora", "2021-07-24", "day", -320, 220, ana.id],
  ["Mudanza a Ñuñoa", "2022-01-01", "year", -360, -100, beto.id],
  ["Maratón de Ghibli", "2022-09-03", "day", -120, -340, beto.id],
  ["Valparaíso con lluvia", "2023-06-18", "day", 200, -420, ana.id],
  ["Cumpleaños sorpresa", "2023-11-04", "day", 520, -300, beto.id],
  ["Torres del Paine", "2024-02-01", "month", 820, -80, ana.id],
  ["Aniversario en casa", "2025-03-16", "day", 760, 220, beto.id],
];
recuerdos.forEach(([titulo, fecha, precision, x, y, autor], i) => {
  const t = NOW + i * DIA;
  lineas.push(
    `INSERT INTO memories (id, group_id, title, body, happened_on, happened_precision, pos_x, pos_y, created_by, updated_by, created_at, updated_at) VALUES (${q(id("0001", i + 1))}, ${q(GRUPO)}, ${q(titulo)}, '', ${q(fecha)}, ${q(precision)}, ${x}, ${y}, ${q(autor)}, ${q(autor)}, ${t}, ${t});`,
  );
});

// Pares por índice (1..12) con etiqueta opcional; se normalizan a memory_a < memory_b
const conexiones: [number, number, string | null][] = [
  [1, 2, "el comienzo"], [2, 3, null], [2, 4, null], [4, 5, null], [5, 6, null], [6, 7, "nuestra casa"],
  [7, 8, null], [8, 9, null], [9, 10, null], [10, 11, null], [11, 12, null], [4, 11, "viajes"], [1, 12, "siempre"],
];
conexiones.forEach(([x, y, etiqueta], i) => {
  const [a, b] = [id("0001", x), id("0001", y)].sort() as [string, string];
  lineas.push(
    `INSERT INTO memory_edges (id, group_id, memory_a, memory_b, label, created_by, created_at) VALUES (${q(id("0002", i + 1))}, ${q(GRUPO)}, ${q(a)}, ${q(b)}, ${etiqueta ? q(etiqueta) : "NULL"}, ${q(ana.id)}, ${NOW + i});`,
  );
});

// [título, tipo, año, estado en el grupo]
const items: [string, "movie" | "series" | "game", number, "pending" | "in_progress" | "done"][] = [
  ["El viaje de Chihiro", "movie", 2001, "done"],
  ["Dark", "series", 2017, "in_progress"],
  ["Stardew Valley", "game", 2016, "pending"],
];
items.forEach(([titulo, tipo, anio, estado], i) => {
  const item = id("0003", i + 1);
  lineas.push(
    `INSERT INTO catalog_items (id, source, external_id, media_type, title, year, created_by, fetched_at) VALUES (${q(item)}, 'manual', ${q(id("0004", i + 1))}, ${q(tipo)}, ${q(titulo)}, ${anio}, ${q(ana.id)}, ${NOW});`,
    `INSERT INTO group_items (id, group_id, catalog_item_id, status, added_by, created_at, updated_at, updated_by) VALUES (${q(id("0005", i + 1))}, ${q(GRUPO)}, ${q(item)}, ${q(estado)}, ${q(ana.id)}, ${NOW + i}, ${NOW + i}, ${q(ana.id)});`,
  );
});
// La Maratón de Ghibli vincula la peli; Valparaíso, un lugar
lineas.push(
  `INSERT INTO memory_links (id, group_id, memory_id, group_item_id, created_by, created_at) VALUES (${q(id("0006", 1))}, ${q(GRUPO)}, ${q(id("0001", 8))}, ${q(id("0005", 1))}, ${q(beto.id)}, ${NOW});`,
  `INSERT INTO memory_links (id, group_id, memory_id, place_text, created_by, created_at) VALUES (${q(id("0006", 2))}, ${q(GRUPO)}, ${q(id("0001", 9))}, 'Cerro Alegre', ${q(ana.id)}, ${NOW});`,
);

writeFileSync("worker/seed.sql", `${lineas.join("\n")}\n`);
console.log(`worker/seed.sql listo (${usuarios.length} usuarios, ${recuerdos.length} recuerdos, ${conexiones.length} conexiones, ${items.length} items)`);
