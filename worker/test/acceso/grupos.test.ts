// Pruebas de acceso de grupos (spec 01, spec 00 §9): DB-T01, DB-T02, DB-T09 y las reglas R-CG-09..13, R-CG-23..25.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { app } from "../../src/index";
import { call, crearUsuario } from "../helpers";

async function crearGrupoApi(cookie: string, kind: "pareja" | "grupo" = "pareja", name = "Nosotros") {
  const res = await call("/api/grupos", { body: { name, kind }, cookie });
  expect(res.status).toBe(201);
  return (await res.json<{ groupId: string }>()).groupId;
}

async function invitarYAceptar(groupId: string, owner: string, invitado: string) {
  const inv = await call(`/api/g/${groupId}/invitaciones`, { body: {}, cookie: owner });
  const { code } = await inv.json<{ code: string }>();
  const res = await call(`/api/invitaciones/${code}/aceptar`, { method: "POST", cookie: invitado });
  expect(res.status).toBe(200);
}

const miembros = (groupId: string) =>
  env.DB.prepare("SELECT user_id, role, left_at FROM group_members WHERE group_id = ?1 ORDER BY joined_at").bind(groupId).all<{
    user_id: string;
    role: string;
    left_at: number | null;
  }>();

describe("createGroup (R-CG-09)", () => {
  it("deja exactamente un owner y actualiza last_group_id", async () => {
    const ana = await crearUsuario("ana.cg@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie);

    const { results } = await miembros(groupId);
    expect(results).toEqual([{ user_id: ana.actor.userId, role: "owner", left_at: null }]);
    const perfil = await env.DB.prepare("SELECT last_group_id FROM profiles WHERE id = ?1").bind(ana.actor.userId).first();
    expect(perfil).toEqual({ last_group_id: groupId });
  });

  it("valida nombre y tipo", async () => {
    const ana = await crearUsuario("ana.cg2@silklink.test");
    for (const body of [{ name: "  ", kind: "pareja" }, { name: "x".repeat(51), kind: "grupo" }, { name: "A", kind: "trio" }]) {
      const res = await call("/api/grupos", { body, cookie: ana.cookie });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_input" });
    }
  });

  it("sin sesión responde 401", async () => {
    const res = await call("/api/grupos", { body: { name: "A", kind: "pareja" } });
    expect(res.status).toBe(401);
  });
});

describe("DB-T01: un no integrante no lee ni escribe el grupo", () => {
  it("GET y PATCH responden 403 not_member", async () => {
    const ana = await crearUsuario("ana.t01@silklink.test");
    const beto = await crearUsuario("beto.t01@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie);

    const get = await call(`/api/g/${groupId}`, { cookie: beto.cookie });
    expect(get.status).toBe(403);
    expect(await get.json()).toEqual({ error: "not_member" });
    const patch = await call(`/api/g/${groupId}`, { method: "PATCH", body: { name: "Mío" }, cookie: beto.cookie });
    expect(patch.status).toBe(403);
    const nombre = await env.DB.prepare("SELECT name FROM groups WHERE id = ?1").bind(groupId).first();
    expect(nombre).toEqual({ name: "Nosotros" });
  });
});

describe("renombrar (R-CG-11)", () => {
  it("cualquier integrante renombra y queda en la actividad", async () => {
    const ana = await crearUsuario("ana.ren@silklink.test");
    const beto = await crearUsuario("beto.ren@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie);
    await invitarYAceptar(groupId, ana.cookie, beto.cookie);

    const res = await call(`/api/g/${groupId}`, { method: "PATCH", body: { name: "  Casa  " }, cookie: beto.cookie });
    expect(res.status).toBe(204);
    const get = await call(`/api/g/${groupId}`, { cookie: ana.cookie });
    const body = await get.json<{ group: { name: string }; members: { userId: string; role: string }[] }>();
    expect(body.group.name).toBe("Casa");
    expect(body.members.map((m) => m.role)).toEqual(["owner", "member"]);
    const act = await env.DB.prepare("SELECT action FROM activity_log WHERE group_id = ?1 AND action = 'group.renamed'").bind(groupId).all();
    expect(act.results).toHaveLength(1);
  });
});

describe("salir (R-CG-23, AC-CG-07)", () => {
  it("el owner de un grupo de 3 traspasa al integrante activo más antiguo", async () => {
    const ana = await crearUsuario("ana.sal@silklink.test");
    const beto = await crearUsuario("beto.sal@silklink.test");
    const caro = await crearUsuario("caro.sal@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie, "grupo");
    await invitarYAceptar(groupId, ana.cookie, beto.cookie);
    await invitarYAceptar(groupId, ana.cookie, caro.cookie);

    const res = await call(`/api/g/${groupId}/salir`, { method: "POST", cookie: ana.cookie });
    expect(res.status).toBe(204);
    const { results } = await miembros(groupId);
    const rol = Object.fromEntries(results.map((m) => [m.user_id, [m.role, m.left_at === null]]));
    expect(rol[ana.actor.userId]).toEqual(["member", false]);
    expect(rol[beto.actor.userId]).toEqual(["owner", true]);
    expect(rol[caro.actor.userId]).toEqual(["member", true]);
    expect((await call(`/api/g/${groupId}`, { cookie: ana.cookie })).status).toBe(403);
    const perfil = await env.DB.prepare("SELECT last_group_id FROM profiles WHERE id = ?1").bind(ana.actor.userId).first();
    expect(perfil).toEqual({ last_group_id: null });
  });

  it("el traspaso salta a integrantes con la cuenta desactivada", async () => {
    const ana = await crearUsuario("ana.sal2@silklink.test");
    const beto = await crearUsuario("beto.sal2@silklink.test");
    const caro = await crearUsuario("caro.sal2@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie, "grupo");
    await invitarYAceptar(groupId, ana.cookie, beto.cookie);
    await invitarYAceptar(groupId, ana.cookie, caro.cookie);
    await env.DB.prepare("UPDATE profiles SET deactivated_at = ?1 WHERE id = ?2").bind(Date.now(), beto.actor.userId).run();

    await call(`/api/g/${groupId}/salir`, { method: "POST", cookie: ana.cookie });
    const owner = await env.DB.prepare("SELECT user_id FROM group_members WHERE group_id = ?1 AND role = 'owner' AND left_at IS NULL").bind(groupId).first();
    expect(owner).toEqual({ user_id: caro.actor.userId });
  });

  it("si sale el único integrante, el grupo se archiva", async () => {
    const ana = await crearUsuario("ana.sal3@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie);
    await call(`/api/g/${groupId}/salir`, { method: "POST", cookie: ana.cookie });
    const g = await env.DB.prepare("SELECT archived_at FROM groups WHERE id = ?1").bind(groupId).first<{ archived_at: number | null }>();
    expect(g?.archived_at).not.toBeNull();
  });

  it("un miembro que sale no cambia al owner", async () => {
    const ana = await crearUsuario("ana.sal4@silklink.test");
    const beto = await crearUsuario("beto.sal4@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie);
    await invitarYAceptar(groupId, ana.cookie, beto.cookie);
    await call(`/api/g/${groupId}/salir`, { method: "POST", cookie: beto.cookie });
    const { results } = await miembros(groupId);
    expect(results.map((m) => [m.role, m.left_at === null])).toEqual([
      ["owner", true],
      ["member", false],
    ]);
  });
});

describe("quitar (R-CG-24, DB-T02)", () => {
  it("un no owner no puede quitar", async () => {
    const ana = await crearUsuario("ana.qui@silklink.test");
    const beto = await crearUsuario("beto.qui@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie);
    await invitarYAceptar(groupId, ana.cookie, beto.cookie);
    const res = await call(`/api/g/${groupId}/integrantes/${ana.actor.userId}/quitar`, { method: "POST", cookie: beto.cookie });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "not_owner" });
  });

  it("el quitado pierde acceso de inmediato y su contenido queda", async () => {
    const ana = await crearUsuario("ana.qui2@silklink.test");
    const beto = await crearUsuario("beto.qui2@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie);
    await invitarYAceptar(groupId, ana.cookie, beto.cookie);
    const res = await call(`/api/g/${groupId}/integrantes/${beto.actor.userId}/quitar`, { method: "POST", cookie: ana.cookie });
    expect(res.status).toBe(204);
    expect((await call(`/api/g/${groupId}`, { cookie: beto.cookie })).status).toBe(403);
    const act = await env.DB.prepare("SELECT actor_id, entity_id FROM activity_log WHERE group_id = ?1 AND action = 'member.removed'").bind(groupId).all();
    expect(act.results).toEqual([{ actor_id: ana.actor.userId, entity_id: beto.actor.userId }]);
  });

  it("el owner no puede quitarse a sí mismo ni quitar a alguien ajeno", async () => {
    const ana = await crearUsuario("ana.qui3@silklink.test");
    const caro = await crearUsuario("caro.qui3@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie);
    const yo = await call(`/api/g/${groupId}/integrantes/${ana.actor.userId}/quitar`, { method: "POST", cookie: ana.cookie });
    expect(yo.status).toBe(400);
    const ajeno = await call(`/api/g/${groupId}/integrantes/${caro.actor.userId}/quitar`, { method: "POST", cookie: ana.cookie });
    expect(ajeno.status).toBe(404);
    expect(await env.DB.prepare("SELECT count(*) AS n FROM activity_log WHERE group_id = ?1").bind(groupId).first()).toEqual({ n: 0 });
  });
});

describe("archivar (R-CG-13)", () => {
  it("solo el owner archiva y el grupo desaparece para todos", async () => {
    const ana = await crearUsuario("ana.arc@silklink.test");
    const beto = await crearUsuario("beto.arc@silklink.test");
    const groupId = await crearGrupoApi(ana.cookie);
    await invitarYAceptar(groupId, ana.cookie, beto.cookie);

    expect((await call(`/api/g/${groupId}/archivar`, { method: "POST", cookie: beto.cookie })).status).toBe(403);
    expect((await call(`/api/g/${groupId}/archivar`, { method: "POST", cookie: ana.cookie })).status).toBe(204);
    expect((await call(`/api/g/${groupId}`, { cookie: ana.cookie })).status).toBe(403);
    expect((await call(`/api/g/${groupId}`, { cookie: beto.cookie })).status).toBe(403);
    // Los datos se conservan
    expect(await env.DB.prepare("SELECT count(*) AS n FROM group_members WHERE group_id = ?1").bind(groupId).first()).toEqual({ n: 2 });
  });
});

describe("DB-T09: toda ruta de grupo exige integrante", () => {
  it("un ajeno recibe 403 en todas, antes de cualquier validación", async () => {
    const duena = await crearUsuario("duena.t09@silklink.test");
    const ajeno = await crearUsuario("ajeno.t09@silklink.test");
    const groupId = await crearGrupoApi(duena.cookie);
    const rutas = app.routes.filter((r) => r.path.startsWith("/api/g/:groupId") && r.method !== "ALL");
    expect(rutas.length).toBeGreaterThan(0);
    for (const r of rutas) {
      const path = r.path.replace(":groupId", groupId).replace(/:(\w+)/g, () => crypto.randomUUID());
      const res = await call(path, { method: r.method, body: r.method === "GET" ? undefined : {}, cookie: ajeno.cookie });
      expect(res.status, `${r.method} ${r.path}`).toBe(403);
    }
  });
});
