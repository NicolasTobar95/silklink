// Reactiva una cuenta desactivada (R-CG-29). Solo quita deactivated_at: si era owner, el rol ya pasó a otra
// persona y queda como member; los grupos que se archivaron siguen archivados.
// Uso: pnpm tsx scripts/reactivate-user.ts <correo> --env <staging|production>   (o --local para la D1 local)
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { sqlReactivar } from "../worker/src/lib/reactivar";

const [correo, flag, entorno] = process.argv.slice(2);
const email = z.email().safeParse(correo?.trim().toLowerCase());
const local = flag === "--local";
if (!email.success || (!local && (flag !== "--env" || !entorno))) {
  console.error("Uso: pnpm tsx scripts/reactivate-user.ts <correo> --env <staging|production>  (o --local)");
  process.exit(1);
}

const WRANGLER = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
const destino = local ? ["--local"] : ["--remote", "--env", entorno ?? ""];
// wrangler con el mismo node y sin shell: en Windows la shell rompería las comillas del SQL
const out = execFileSync(process.execPath, [WRANGLER, "d1", "execute", "DB", ...destino, "--json", "--command", sqlReactivar(email.data)], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
});
const filas = (JSON.parse(out) as Array<{ results: unknown[] }>)[0]?.results ?? [];
if (filas.length === 0) {
  console.error(`No hay ninguna cuenta desactivada con el correo ${email.data}.`);
  process.exit(1);
}
console.log(`Listo: ${email.data} puede volver a entrar. Si administraba un grupo, ahora es integrante.`);
