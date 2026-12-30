// Deja todo listo para `pnpm dev` la primera vez: secretos locales al azar y base local con datos de prueba.
// No sobrescribe nada: si .dev.vars o la base ya existen, no hace nada.
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

if (!existsSync(".dev.vars")) {
  const azar = () => randomBytes(32).toString("hex");
  writeFileSync(".dev.vars", `BETTER_AUTH_SECRET=${azar()}\nTICK_SECRET=${azar()}\nALLOWED_EMAILS=*@silklink.test\n`);
  console.log(".dev.vars creado con secretos locales.");
}
if (!existsSync(".wrangler/state/v3/d1")) execSync("node scripts/db-reset.mjs", { stdio: "inherit" });
