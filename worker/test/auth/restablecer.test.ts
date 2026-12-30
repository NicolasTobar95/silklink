// El token de scripts/enlace-restablecer.ts funciona con Better Auth (R-CG-05, D-19).
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { nuevoToken, RESET_TTL_MS, sqlBuscarUsuario, sqlInsertarToken } from "../../src/lib/restablecer";
import { call, signIn, signUp } from "../helpers";

const NUEVA = "clave-nueva-1";

async function tokenPara(email: string, now = Date.now()) {
  const usuario = await env.DB.prepare(sqlBuscarUsuario(email)).first<{ id: string }>();
  if (!usuario) throw new Error(`sin usuario ${email}`);
  const token = nuevoToken();
  await env.DB.prepare(sqlInsertarToken(usuario.id, token, now)).run();
  return token;
}

const restablecer = (token: string, newPassword = NUEVA) => call("/api/auth/reset-password", { body: { token, newPassword } });

describe("enlace de restablecer (R-CG-05)", () => {
  it("cambia la contraseña una sola vez", async () => {
    await signUp("olvido@silklink.test", "Olvido");
    const token = await tokenPara("OLVIDO@silklink.test ");
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);

    expect((await restablecer(token)).status).toBe(200);
    expect((await signIn("olvido@silklink.test", NUEVA)).ok).toBe(true);
    expect((await signIn("olvido@silklink.test")).ok).toBe(false);

    const otraVez = await restablecer(token, "otra-clave-2");
    expect(otraVez.status).toBe(400);
    expect(await otraVez.json()).toMatchObject({ code: "INVALID_TOKEN" });
  });

  it("vence a la hora", async () => {
    await signUp("tarde@silklink.test", "Tarde");
    const token = await tokenPara("tarde@silklink.test", Date.now() - RESET_TTL_MS - 1000);
    expect((await restablecer(token)).status).toBe(400);
    expect((await signIn("tarde@silklink.test")).ok).toBe(true);
  });

  it("el SQL escapa comillas", () => {
    expect(sqlBuscarUsuario("o'hara@silklink.test")).toContain("'o''hara@silklink.test'");
  });

  it("ya no se puede pedir un enlace por correo desde la app", async () => {
    const res = await call("/api/auth/request-password-reset", { body: { email: "olvido@silklink.test" } });
    expect(res.ok).toBe(false);
  });
});
