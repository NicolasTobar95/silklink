// GET /api/me (spec 01): sesión, perfil y grupos por actividad reciente (R-CG-12).
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { MeResponse } from "@shared/api";
import { call, crearUsuario } from "../helpers";

describe("GET /api/me", () => {
  it("sin sesión responde 401", async () => {
    expect((await call("/api/me")).status).toBe(401);
  });

  it("devuelve perfil y grupos activos, el de actividad más reciente primero", async () => {
    const ana = await crearUsuario("ana.me@silklink.test", "Ana");
    const crear = async (name: string) =>
      (await (await call("/api/grupos", { body: { name, kind: "grupo" }, cookie: ana.cookie })).json<{ groupId: string }>()).groupId;
    const viejo = await crear("Viejo");
    const nuevo = await crear("Nuevo");
    const archivado = await crear("Archivado");
    await call(`/api/g/${archivado}/archivar`, { method: "POST", cookie: ana.cookie });
    // Renombrar deja actividad: "Viejo" pasa a ser el más reciente
    await new Promise((r) => setTimeout(r, 5));
    await call(`/api/g/${viejo}`, { method: "PATCH", body: { name: "Viejo 2" }, cookie: ana.cookie });

    const me = await (await call("/api/me", { cookie: ana.cookie })).json<MeResponse>();
    expect(me.user).toEqual({ id: ana.actor.userId, email: "ana.me@silklink.test" });
    expect(me.profile).toMatchObject({ displayName: "Ana", timezone: "America/Santiago", notifyPlanReminders: true, notifyMemoryActivity: false });
    expect(me.groups.map((g) => [g.id, g.role])).toEqual([
      [viejo, "owner"],
      [nuevo, "owner"],
    ]);
  });

  it("una cuenta desactivada recibe 403 account_deactivated", async () => {
    const beto = await crearUsuario("beto.me@silklink.test");
    await env.DB.prepare("UPDATE profiles SET deactivated_at = ?1 WHERE id = ?2").bind(Date.now(), beto.actor.userId).run();
    const res = await call("/api/me", { cookie: beto.cookie });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "account_deactivated" });
  });
});
