// Registro y entrada con Better Auth, sin correos (R-CG-01..04, AC-CG-01, D-19).
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { emailPermitido } from "../../src/lib/acceso";
import { call, cookieFrom, PASSWORD, signIn, signUp } from "../helpers";

const filas = async (email: string) => ({
  user: await env.DB.prepare('SELECT count(*) AS n FROM "user" WHERE email = ?1').bind(email).first<{ n: number }>(),
  account: await env.DB.prepare('SELECT count(*) AS n FROM account a JOIN "user" u ON u.id = a.user_id WHERE u.email = ?1').bind(email).first<{ n: number }>(),
});

describe("registro con lista cerrada (R-CG-03, AC-CG-01)", () => {
  it("un correo permitido crea el perfil y entra directo, sin verificar", async () => {
    const res = await signUp("vera@silklink.test", "Vera", "America/Santiago");
    expect(res.ok).toBe(true);
    expect(cookieFrom(res)).toContain("session_token");

    const perfil = await env.DB.prepare(
      'SELECT p.display_name, p.timezone, p.deactivated_at FROM profiles p JOIN "user" u ON u.id = p.id WHERE u.email = ?1',
    ).bind("vera@silklink.test").first();
    expect(perfil).toEqual({ display_name: "Vera", timezone: "America/Santiago", deactivated_at: null });

    const me = await call("/api/me", { cookie: cookieFrom(res) });
    expect(me.status).toBe(200);
  });

  it("un correo fuera de la lista no crea nada", async () => {
    const res = await signUp("intruso@otro.test", "Intruso");
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ message: "registration_closed" });
    expect(await filas("intruso@otro.test")).toEqual({ user: { n: 0 }, account: { n: 0 } });
    expect(cookieFrom(res)).not.toContain("session_token");
  });

  it("emailPermitido: correos completos, *@dominio, mayúsculas y lista vacía", () => {
    const lista = " Ana@Correo.cl , *@silklink.test ";
    expect(emailPermitido(lista, "ana@correo.cl")).toBe(true);
    expect(emailPermitido(lista, "ANA@correo.cl")).toBe(true);
    expect(emailPermitido(lista, "beto@silklink.test")).toBe(true);
    expect(emailPermitido(lista, "beto@correo.cl")).toBe(false);
    expect(emailPermitido(lista, "x@sub.silklink.test")).toBe(false);
    expect(emailPermitido("", "ana@correo.cl")).toBe(false);
    expect(emailPermitido(undefined, "ana@correo.cl")).toBe(false);
  });

  it("una zona horaria inválida queda en UTC (R-CG-02)", async () => {
    await signUp("tz@silklink.test", "Tz", "Marte/Olympus");
    const perfil = await env.DB.prepare('SELECT p.timezone FROM profiles p JOIN "user" u ON u.id = p.id WHERE u.email = ?1').bind("tz@silklink.test").first();
    expect(perfil).toEqual({ timezone: "UTC" });
  });
});

describe("entrada (R-CG-04)", () => {
  it("la contraseña se guarda con PBKDF2 y el error no revela si el correo existe", async () => {
    await signUp("marti@silklink.test", "Marti");
    const cuenta = await env.DB.prepare('SELECT a.password FROM account a JOIN "user" u ON u.id = a.user_id WHERE u.email = ?1').bind("marti@silklink.test").first<{ password: string }>();
    expect(cuenta?.password).toMatch(/^pbkdf2-sha256\$100000\$/);
    expect(cuenta?.password).not.toContain(PASSWORD);

    const malaClave = await signIn("marti@silklink.test", "otra-clave-1");
    const noExiste = await signIn("nadie@silklink.test", "otra-clave-1");
    expect(malaClave.status).toBe(noExiste.status);
    expect(await malaClave.json()).toEqual(await noExiste.json());
    expect(malaClave.ok).toBe(false);
  });

  it("la sesión dura 30 días (T-25)", async () => {
    await signUp("larga@silklink.test", "Larga");
    const antes = Date.now();
    await signIn("larga@silklink.test");
    const s = await env.DB.prepare('SELECT max(s.expires_at) AS expires_at FROM session s JOIN "user" u ON u.id = s.user_id WHERE u.email = ?1').bind("larga@silklink.test").first<{ expires_at: number }>();
    const dias = ((s?.expires_at ?? 0) - antes) / 86_400_000;
    expect(dias).toBeGreaterThan(29.9);
    expect(dias).toBeLessThan(30.1);
  });
});
