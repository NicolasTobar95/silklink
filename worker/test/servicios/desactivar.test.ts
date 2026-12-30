// Desactivar la cuenta (spec 01 R-CG-26..29).
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { GroupDetail } from "@shared/api";
import { sqlReactivar } from "../../src/lib/reactivar";
import { PASSWORD, agregarIntegrante, call, crearGrupo, crearUsuario, signIn } from "../helpers";

const desactivar = (cookie: string, password = PASSWORD) => call("/api/cuenta/desactivar", { body: { password }, cookie });

const rol = (groupId: string, userId: string) =>
  env.DB.prepare("SELECT role, left_at FROM group_members WHERE group_id = ?1 AND user_id = ?2")
    .bind(groupId, userId)
    .first<{ role: string; left_at: number | null }>();

const archivado = async (groupId: string) =>
  (await env.DB.prepare("SELECT archived_at FROM groups WHERE id = ?1").bind(groupId).first<{ archived_at: number | null }>())?.archived_at != null;

describe("POST /api/cuenta/desactivar (R-CG-27)", () => {
  it("con otra contraseña responde wrong_password y no cambia nada", async () => {
    const ana = await crearUsuario("ana.de@silklink.test");
    const res = await desactivar(ana.cookie, "otraclave123");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "wrong_password" });
    expect((await call("/api/me", { cookie: ana.cookie })).status).toBe(200);
  });

  it("marca la cuenta, revoca sus sesiones y ya no deja entrar", async () => {
    const ana = await crearUsuario("ana.de2@silklink.test");
    // Una segunda sesión (otro dispositivo) también se revoca
    const otra = await signIn("ana.de2@silklink.test");
    const cookieOtra = otra.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

    expect((await desactivar(ana.cookie)).status).toBe(204);
    const perfil = await env.DB.prepare("SELECT deactivated_at FROM profiles WHERE id = ?1").bind(ana.actor.userId).first<{ deactivated_at: number | null }>();
    expect(perfil?.deactivated_at).not.toBeNull();
    // Con la sesión en caché (cookie de 5 min, T-51) la guarda ya la rechaza: account_deactivated
    for (const cookie of [ana.cookie, cookieOtra]) {
      const res = await call("/api/me", { cookie });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "account_deactivated" });
    }
    // Sin la caché se ve que las sesiones quedaron revocadas en la base
    const sinCache = (cookie: string) => cookie.split("; ").filter((c) => !c.includes("session_data")).join("; ");
    expect((await call("/api/me", { cookie: sinCache(ana.cookie) })).status).toBe(401);
    expect((await call("/api/me", { cookie: sinCache(cookieOtra) })).status).toBe(401);
    expect((await signIn("ana.de2@silklink.test")).ok).toBe(false);
  });

  it("traspasa el rol al integrante activo más antiguo y no marca left_at (R-CG-23, R-CG-28)", async () => {
    const ana = await crearUsuario("ana.de3@silklink.test");
    const beto = await crearUsuario("beto.de3@silklink.test");
    const caro = await crearUsuario("caro.de3@silklink.test");
    const dani = await crearUsuario("dani.de3@silklink.test");
    const g = await crearGrupo(ana.actor, "grupo", 1000);
    await agregarIntegrante(g, beto.actor, 2000);
    await agregarIntegrante(g, caro.actor, 3000);
    await agregarIntegrante(g, dani.actor, 4000);
    // Beto es el más antiguo, pero su cuenta ya está desactivada: el rol pasa a Caro
    await env.DB.prepare("UPDATE profiles SET deactivated_at = 1 WHERE id = ?1").bind(beto.actor.userId).run();

    expect((await desactivar(ana.cookie)).status).toBe(204);
    expect(await rol(g, ana.actor.userId)).toEqual({ role: "member", left_at: null });
    expect((await rol(g, caro.actor.userId))?.role).toBe("owner");
    expect((await rol(g, dani.actor.userId))?.role).toBe("member");
    expect(await archivado(g)).toBe(false);

    // Los demás la siguen viendo, con la etiqueta de cuenta desactivada
    const detail = await (await call(`/api/g/${g}`, { cookie: caro.cookie })).json<GroupDetail>();
    expect(detail.members.find((m) => m.userId === ana.actor.userId)?.deactivated).toBe(true);
  });

  it("archiva los grupos donde no queda otro integrante activo", async () => {
    const ana = await crearUsuario("ana.de4@silklink.test");
    const beto = await crearUsuario("beto.de4@silklink.test");
    const sola = await crearGrupo(ana.actor, "grupo");
    const pareja = await crearGrupo(ana.actor, "pareja");
    await agregarIntegrante(pareja, beto.actor);
    await env.DB.prepare("UPDATE profiles SET deactivated_at = 1 WHERE id = ?1").bind(beto.actor.userId).run();
    const conBeto = await crearGrupo(beto.actor, "grupo");
    await agregarIntegrante(conBeto, ana.actor);

    expect((await desactivar(ana.cookie)).status).toBe(204);
    expect(await archivado(sola)).toBe(true);
    expect(await archivado(pareja)).toBe(true);
    // Un grupo donde no era owner no cambia de rol ni se toca su owner
    expect((await rol(conBeto, beto.actor.userId))?.role).toBe("owner");
  });

  it("sin sesión 401", async () => {
    expect((await desactivar("")).status).toBe(401);
  });
});

describe("reactivar (R-CG-29)", () => {
  it("el SQL del script deja entrar de nuevo y el rol queda como member", async () => {
    const ana = await crearUsuario("ana.re@silklink.test");
    const beto = await crearUsuario("beto.re@silklink.test");
    const g = await crearGrupo(ana.actor, "pareja");
    await agregarIntegrante(g, beto.actor);
    await desactivar(ana.cookie);

    // El script recibe el correo como lo escriba quien lo ejecuta
    const { results } = await env.DB.prepare(sqlReactivar(" ANA.re@silklink.test")).all();
    expect(results).toHaveLength(1);
    expect((await signIn("ana.re@silklink.test")).ok).toBe(true);
    expect((await rol(g, ana.actor.userId))?.role).toBe("member");
    expect((await rol(g, beto.actor.userId))?.role).toBe("owner");
  });
});
