// Genera un enlace para que alguien cree una contraseña nueva (R-CG-05, D-19): la app no envía correos.
// Uso: pnpm tsx scripts/enlace-restablecer.ts <correo> --env staging   (o --local para la D1 local)
// El enlace sirve una sola vez y vence en 1 hora. Mándalo por mensaje a esa persona, no lo publiques.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { nuevoToken, sqlBuscarUsuario, sqlInsertarToken } from "../worker/src/lib/restablecer";

const [correo, flag, entorno] = process.argv.slice(2);
const email = z.email().safeParse(correo);
const local = flag === "--local";
if (!email.success || (!local && (flag !== "--env" || !entorno))) {
  console.error("Uso: pnpm tsx scripts/enlace-restablecer.ts <correo> --env <staging|production>  (o --local)");
  process.exit(1);
}

// APP_URL del entorno, leída de wrangler.jsonc (los comentarios van en líneas propias)
const config = JSON.parse(
  readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n"),
) as { vars: { APP_URL: string }; env?: Record<string, { vars?: { APP_URL?: string } }> };
const appUrl = local ? config.vars.APP_URL : config.env?.[entorno ?? ""]?.vars?.APP_URL;
if (!appUrl) {
  console.error(`No existe el entorno "${entorno}" en wrangler.jsonc.`);
  process.exit(1);
}

const WRANGLER = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));

function d1(sql: string): Array<Record<string, unknown>> {
  const destino = local ? ["--local"] : ["--remote", "--env", entorno ?? ""];
  // wrangler con el mismo node y sin shell: en Windows la shell rompería las comillas del SQL
  const out = execFileSync(process.execPath, [WRANGLER, "d1", "execute", "DB", ...destino, "--json", "--command", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  const parsed = JSON.parse(out) as Array<{ results: Array<Record<string, unknown>> }>;
  return parsed[0]?.results ?? [];
}

const usuario = d1(sqlBuscarUsuario(email.data))[0];
if (typeof usuario?.id !== "string") {
  console.error(`No hay ninguna cuenta con el correo ${email.data}.`);
  process.exit(1);
}
const token = nuevoToken();
d1(sqlInsertarToken(usuario.id, token));
console.log(`\nEnlace para ${email.data} (sirve una vez, vence en 1 hora):\n${appUrl}/restablecer?token=${token}\n`);
