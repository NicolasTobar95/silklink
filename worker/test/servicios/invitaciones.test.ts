// Invitaciones (spec 01 R-CG-14..21, AC-CG-03, AC-CG-05, AC-CG-06).
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { call, crearUsuario } from "../helpers";

const DAY = 24 * 60 * 60 * 1000;

async function grupo(cookie: string, kind: "pareja" | "grupo" = "pareja") {
  const res = await call("/api/grupos", { body: { name: "G", kind }, cookie });
  return (await res.json<{ groupId: string }>()).groupId;
}

async function invitar(groupId: string, cookie: string, body: object = {}) {
  const res = await call(`/api/g/${groupId}/invitaciones`, { body, cookie });
  expect(res.status).toBe(201);
  return res.json<{ code: string; url: string }>();
}

const aceptar = (code: string, cookie: string) => call(`/api/invitaciones/${code}/aceptar`, { method: "POST", cookie });

async function fila(code: string) {
  const row = await env.DB.prepare("SELECT id, uses, max_uses, expires_at, created_at FROM group_invites WHERE code = ?1")
    .bind(code)
    .first<{ id: string; uses: number; max_uses: number; expires_at: number; created_at: number }>();
  if (!row) throw new Error(`no existe la invitación ${code}`);
  return row;
}

describe("createInvite (R-CG-14, R-CG-15, AC-CG-03)", () => {
  it("en pareja: código válido, 1 uso y 7 días, aunque pidan más", async () => {
    const ana = await crearUsuario("ana.ci@silklink.test");
    const g = await grupo(ana.cookie);
    const { code, url } = await invitar(g, ana.cookie, { maxUses: 5, expiresInDays: 30 });
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(url).toBe(`http://localhost:5173/invitar/${code}`);
    const inv = await fila(code);
    expect(inv.max_uses).toBe(1);
    expect(inv.expires_at - inv.created_at).toBe(7 * DAY);
  });

  it("en grupo: 10 usos por defecto y respeta los límites", async () => {
    const ana = await crearUsuario("ana.ci2@silklink.test");
    const g = await grupo(ana.cookie, "grupo");
    expect((await fila((await invitar(g, ana.cookie)).code)).max_uses).toBe(10);
    const elegida = await fila((await invitar(g, ana.cookie, { maxUses: 3, expiresInDays: 30 })).code);
    expect(elegida.max_uses).toBe(3);
    expect(elegida.expires_at - elegida.created_at).toBe(30 * DAY);
    for (const body of [{ maxUses: 21 }, { maxUses: 0 }, { expiresInDays: 31 }, { maxUses: 1.5 }]) {
      expect((await call(`/api/g/${g}/invitaciones`, { body, cookie: ana.cookie })).status).toBe(400);
    }
  });

  it("un grupo completo no genera invitaciones", async () => {
    const ana = await crearUsuario("ana.ci3@silklink.test");
    const beto = await crearUsuario("beto.ci3@silklink.test");
    const g = await grupo(ana.cookie);
    await aceptar((await invitar(g, ana.cookie)).code, beto.cookie);
    const res = await call(`/api/g/${g}/invitaciones`, { body: {}, cookie: beto.cookie });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "group_full" });
  });
});

describe("la base rechaza códigos fuera del alfabeto (0003)", () => {
  it("minúsculas, letras ambiguas o largo distinto de 8 fallan", async () => {
    const ana = await crearUsuario("ana.chk@silklink.test");
    const g = await grupo(ana.cookie, "grupo");
    const insertar = (code: string) =>
      env.DB.prepare(
        "INSERT INTO group_invites (id, group_id, code, created_by, expires_at, max_uses, created_at) VALUES (?1, ?2, ?3, ?4, 1, 1, 1)",
      )
        .bind(crypto.randomUUID(), g, code, ana.actor.userId)
        .run();
    for (const code of ["abcdefgh", "ABCDEFG1", "ABCDEFGO", "ABCDEFG", "ABCDEFGHJ"]) {
      await expect(insertar(code), code).rejects.toThrow(/CHECK/);
    }
    await expect(insertar("ABCDEFG2")).resolves.toBeTruthy();
  });
});

describe("invitaciones vigentes (R-CG-22)", () => {
  it("lista solo las vigentes, la más nueva primero, con su link", async () => {
    const ana = await crearUsuario("ana.lista@silklink.test");
    const g = await grupo(ana.cookie, "grupo");
    const vieja = await invitar(g, ana.cookie, { maxUses: 2 });
    const revocada = await invitar(g, ana.cookie);
    await call(`/api/g/${g}/invitaciones/${(await fila(revocada.code)).id}/revocar`, { method: "POST", cookie: ana.cookie });
    const vencida = await invitar(g, ana.cookie);
    await env.DB.prepare("UPDATE group_invites SET expires_at = 1 WHERE code = ?1").bind(vencida.code).run();
    await new Promise((r) => setTimeout(r, 5));
    const nueva = await invitar(g, ana.cookie);

    const res = await call(`/api/g/${g}/invitaciones`, { cookie: ana.cookie });
    const { invites } = await res.json<{ invites: { code: string; url: string; uses: number; maxUses: number }[] }>();
    expect(invites.map((i) => i.code)).toEqual([nueva.code, vieja.code]);
    expect(invites[1]).toMatchObject({ url: `http://localhost:5173/invitar/${vieja.code}`, uses: 0, maxUses: 2 });
  });
});

describe("invitePreview (R-CG-17)", () => {
  it("a anónimos solo les dice si es válida, sin datos del grupo", async () => {
    const ana = await crearUsuario("ana.pv@silklink.test", "Ana");
    const g = await grupo(ana.cookie);
    const { code } = await invitar(g, ana.cookie);
    const res = await call(`/api/invitaciones/${code.toLowerCase().slice(0, 4)}-${code.slice(4)}`);
    expect(await res.json()).toEqual({ status: "valid" });
    expect((await (await call("/api/invitaciones/ZZZZZZZZ")).json<{ status: string }>()).status).toBe("not_found");
  });

  it("con sesión muestra grupo, tipo e invitante", async () => {
    const ana = await crearUsuario("ana.pv2@silklink.test", "Ana");
    const beto = await crearUsuario("beto.pv2@silklink.test");
    const g = await grupo(ana.cookie);
    const { code } = await invitar(g, ana.cookie);
    expect(await (await call(`/api/invitaciones/${code}`, { cookie: beto.cookie })).json()).toEqual({
      status: "valid",
      groupId: g,
      groupName: "G",
      groupKind: "pareja",
      inviterName: "Ana",
      memberCount: 1,
      expiresAt: expect.any(Number),
      alreadyMember: false,
    });
  });
});

describe("acceptInvite (R-CG-16..20, AC-CG-05, AC-CG-06)", () => {
  it("válida: entra como member, consume un uso y registra actividad", async () => {
    const ana = await crearUsuario("ana.ac@silklink.test");
    const beto = await crearUsuario("beto.ac@silklink.test");
    const g = await grupo(ana.cookie);
    const { code } = await invitar(g, ana.cookie);
    const res = await aceptar(code, beto.cookie);
    expect(await res.json()).toEqual({ groupId: g });
    expect((await fila(code)).uses).toBe(1);
    const m = await env.DB.prepare("SELECT role FROM group_members WHERE group_id = ?1 AND user_id = ?2").bind(g, beto.actor.userId).first();
    expect(m).toEqual({ role: "member" });
    const p = await env.DB.prepare("SELECT last_group_id FROM profiles WHERE id = ?1").bind(beto.actor.userId).first();
    expect(p).toEqual({ last_group_id: g });
    const act = await env.DB.prepare("SELECT actor_id FROM activity_log WHERE group_id = ?1 AND action = 'member.joined'").bind(g).all();
    expect(act.results).toEqual([{ actor_id: beto.actor.userId }]);
  });

  it("vencida, revocada, sin usos y de grupo archivado dan su motivo (AC-CG-06)", async () => {
    const ana = await crearUsuario("ana.ac2@silklink.test");
    const beto = await crearUsuario("beto.ac2@silklink.test");
    const caro = await crearUsuario("caro.ac2@silklink.test");
    const g = await grupo(ana.cookie, "grupo");

    const vencida = await invitar(g, ana.cookie);
    await env.DB.prepare("UPDATE group_invites SET expires_at = ?1 WHERE code = ?2").bind(Date.now() - 1, vencida.code).run();
    expect(await (await aceptar(vencida.code, beto.cookie)).json()).toEqual({ error: "invite_invalid:expired" });

    const revocada = await invitar(g, ana.cookie);
    const { id } = await fila(revocada.code);
    expect((await call(`/api/g/${g}/invitaciones/${id}/revocar`, { method: "POST", cookie: ana.cookie })).status).toBe(204);
    expect(await (await aceptar(revocada.code, beto.cookie)).json()).toEqual({ error: "invite_invalid:revoked" });

    const unUso = await invitar(g, ana.cookie, { maxUses: 1 });
    await aceptar(unUso.code, beto.cookie);
    expect(await (await aceptar(unUso.code, caro.cookie)).json()).toEqual({ error: "invite_invalid:used_up" });

    expect(await (await aceptar("ZZZZZZZZ", caro.cookie)).json()).toEqual({ error: "invite_invalid:not_found" });

    const otra = await invitar(g, ana.cookie);
    await call(`/api/g/${g}/archivar`, { method: "POST", cookie: ana.cookie });
    expect(await (await aceptar(otra.code, caro.cookie)).json()).toEqual({ error: "invite_invalid:archived" });
    expect(await (await call(`/api/invitaciones/${otra.code}`)).json()).toEqual({ status: "archived" });
  });

  it("grupo lleno: group_full y no consume el uso (AC-CG-05)", async () => {
    const ana = await crearUsuario("ana.ac3@silklink.test");
    const beto = await crearUsuario("beto.ac3@silklink.test");
    const caro = await crearUsuario("caro.ac3@silklink.test");
    const g = await grupo(ana.cookie);
    const primera = await invitar(g, ana.cookie);
    const segunda = await invitar(g, ana.cookie);
    await aceptar(primera.code, beto.cookie);
    const res = await aceptar(segunda.code, caro.cookie);
    expect(await res.json()).toEqual({ error: "group_full" });
    expect((await fila(segunda.code)).uses).toBe(0);
  });

  it("ya integrante: redirige sin consumir uso (R-CG-19)", async () => {
    const ana = await crearUsuario("ana.ac4@silklink.test");
    const beto = await crearUsuario("beto.ac4@silklink.test");
    const g = await grupo(ana.cookie, "grupo");
    const { code } = await invitar(g, ana.cookie);
    await aceptar(code, beto.cookie);
    expect(await (await aceptar(code, beto.cookie)).json()).toEqual({ groupId: g });
    expect(await (await aceptar(code, ana.cookie)).json()).toEqual({ groupId: g });
    expect((await fila(code)).uses).toBe(1);
  });

  it("reingreso tras salir: vuelve como member y consume un uso (R-CG-20)", async () => {
    const ana = await crearUsuario("ana.ac5@silklink.test");
    const beto = await crearUsuario("beto.ac5@silklink.test");
    const g = await grupo(ana.cookie, "grupo");
    const { code } = await invitar(g, ana.cookie);
    await aceptar(code, beto.cookie);
    await call(`/api/g/${g}/salir`, { method: "POST", cookie: beto.cookie });
    expect(await (await aceptar(code, beto.cookie)).json()).toEqual({ groupId: g });
    expect((await fila(code)).uses).toBe(2);
    const m = await env.DB.prepare("SELECT role, left_at FROM group_members WHERE group_id = ?1 AND user_id = ?2").bind(g, beto.actor.userId).first();
    expect(m).toEqual({ role: "member", left_at: null });
  });

  it("dos personas sobre la última plaza a la vez: entra una sola", async () => {
    const ana = await crearUsuario("ana.ac6@silklink.test");
    const beto = await crearUsuario("beto.ac6@silklink.test");
    const caro = await crearUsuario("caro.ac6@silklink.test");
    const g = await grupo(ana.cookie);
    const a = await invitar(g, ana.cookie);
    const b = await invitar(g, ana.cookie);

    const [r1, r2] = await Promise.all([aceptar(a.code, beto.cookie), aceptar(b.code, caro.cookie)]);
    const cuerpos = [await r1.json(), await r2.json()];
    expect(cuerpos).toContainEqual({ groupId: g });
    expect(cuerpos).toContainEqual({ error: "group_full" });
    const activos = await env.DB.prepare("SELECT count(*) AS n FROM group_members WHERE group_id = ?1 AND left_at IS NULL").bind(g).first();
    expect(activos).toEqual({ n: 2 });
    const usos = await env.DB.prepare("SELECT sum(uses) AS n FROM group_invites WHERE group_id = ?1").bind(g).first();
    expect(usos).toEqual({ n: 1 });
  });

  it("sin sesión no se puede aceptar", async () => {
    const res = await aceptar("ABCDEFGH", "");
    expect(res.status).toBe(401);
  });
});
