// Borra la D1 local, aplica todas las migraciones y carga los datos de worker/seed.sql y worker/demo.sql.
import { existsSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";

const d1State = ".wrangler/state/v3/d1";
try {
  if (existsSync(d1State)) rmSync(d1State, { recursive: true, force: true });
} catch (err) {
  // En Windows, `pnpm dev` deja el archivo de la base abierto
  if (err && typeof err === "object" && "code" in err && (err.code === "EPERM" || err.code === "EBUSY")) {
    console.error("No pude borrar la base local: está en uso. Detén `pnpm dev` (y Playwright) y vuelve a correr `pnpm db:reset`.");
    process.exit(1);
  }
  throw err;
}

const run = (cmd) => execSync(cmd, { stdio: "inherit" });
run("pnpm exec wrangler d1 migrations apply DB --local");
for (const datos of ["worker/seed.sql", "worker/demo.sql"]) run(`pnpm exec wrangler d1 execute DB --local --file ${datos}`);
console.log("D1 local lista.");
