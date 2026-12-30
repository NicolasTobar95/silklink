// Pruebas de acceso de la Fase 0 (spec 00 §9): DB-T02, DB-T03, DB-T04 y DB-T08.
// Las rutas de grupo llegan en la Fase 1; por ahora DB-T02 y DB-T03 prueban las guardas de data/
// y el bloqueo de inicio de sesión. En la Fase 1 se repiten contra la API (DB-T09).
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { requireActiveUser, requireMember, requireOwner } from "../../src/data/guards";
import { agregarIntegrante, crearGrupo, crearUsuario, signIn } from "../helpers";

describe("DB-T02: un integrante que salió pierde acceso de inmediato", () => {
  it("requireMember lo rechaza apenas tiene left_at", async () => {
    const ana = await crearUsuario("ana.t02@silklink.test");
    const beto = await crearUsuario("beto.t02@silklink.test");
    const g = await crearGrupo(ana.actor);
    await agregarIntegrante(g, beto.actor);
    await expect(requireMember(env.DB, beto.actor, g)).resolves.toBe("member");

    await env.DB.prepare("UPDATE group_members SET left_at = ?1 WHERE group_id = ?2 AND user_id = ?3").bind(Date.now(), g, beto.actor.userId).run();
    await expect(requireMember(env.DB, beto.actor, g)).rejects.toMatchObject({ code: "not_member" });
    // Ana sigue siendo owner
    await expect(requireOwner(env.DB, ana.actor, g)).resolves.toBeUndefined();
  });

  it("un grupo archivado deja fuera a todos", async () => {
    const ana = await crearUsuario("ana.t02b@silklink.test");
    const g = await crearGrupo(ana.actor);
    await env.DB.prepare("UPDATE groups SET archived_at = ?1 WHERE id = ?2").bind(Date.now(), g).run();
    await expect(requireMember(env.DB, ana.actor, g)).rejects.toMatchObject({ code: "not_member" });
  });

  it("un miembro no pasa requireOwner", async () => {
    const ana = await crearUsuario("ana.t02c@silklink.test");
    const beto = await crearUsuario("beto.t02c@silklink.test");
    const g = await crearGrupo(ana.actor);
    await agregarIntegrante(g, beto.actor);
    await expect(requireOwner(env.DB, beto.actor, g)).rejects.toMatchObject({ code: "not_owner" });
  });
});

describe("DB-T03: una cuenta desactivada no puede leer ni escribir nada", () => {
  it("las guardas la rechazan y no puede volver a iniciar sesión", async () => {
    const ana = await crearUsuario("ana.t03@silklink.test");
    const g = await crearGrupo(ana.actor);
    await env.DB.prepare("UPDATE profiles SET deactivated_at = ?1 WHERE id = ?2").bind(Date.now(), ana.actor.userId).run();

    await expect(requireActiveUser(env.DB, ana.actor)).rejects.toMatchObject({ code: "account_deactivated" });
    await expect(requireMember(env.DB, ana.actor, g)).rejects.toMatchObject({ code: "not_member" });

    // El hook session.create.before de Better Auth bloquea la entrada (R-CG-27)
    const login = await signIn("ana.t03@silklink.test");
    expect(login.ok).toBe(false);
    expect(login.headers.getSetCookie().some((c) => c.includes("session_token"))).toBe(false);
  });
});

describe("DB-T04: DELETE sobre datos de usuario falla", () => {
  // Tablas que sí se pueden purgar o que limpia Better Auth (spec 00 §3.6, §7)
  const PURGABLES = new Set(["session", "verification", "api_rate_limits", "cron_runs"]);

  it("toda tabla de datos tiene su trigger forbid_delete", async () => {
    const { results } = await env.DB.prepare(
      `SELECT name, type, tbl_name FROM sqlite_master
       WHERE type IN ('table', 'trigger') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name <> 'd1_migrations'`,
    ).all<{ name: string; type: string; tbl_name: string }>();
    const tablas = results.filter((r) => r.type === "table" && !PURGABLES.has(r.name)).map((r) => r.name).sort();
    const protegidas = new Set(results.filter((r) => r.type === "trigger" && r.name.endsWith("_forbid_delete")).map((r) => r.tbl_name));
    expect(tablas.length).toBeGreaterThan(0);
    expect(tablas.filter((t) => !protegidas.has(t))).toEqual([]);
  });

  it("borrar filas reales lanza delete_forbidden", async () => {
    const ana = await crearUsuario("ana.t04@silklink.test");
    const g = await crearGrupo(ana.actor);
    for (const sql of [
      "DELETE FROM profiles",
      'DELETE FROM "user"',
      "DELETE FROM account",
      "DELETE FROM groups",
      "DELETE FROM group_members",
    ]) {
      await expect(env.DB.prepare(sql).run(), sql).rejects.toThrow(/delete_forbidden/);
    }
    // Nada se borró
    const n = await env.DB.prepare("SELECT count(*) AS n FROM group_members WHERE group_id = ?1").bind(g).first<{ n: number }>();
    expect(n?.n).toBe(1);
  });
});

describe("DB-T08: el índice de owner único impide dos owners activos", () => {
  it("rechaza un segundo owner activo y acepta uno nuevo si el anterior salió", async () => {
    const ana = await crearUsuario("ana.t08@silklink.test");
    const beto = await crearUsuario("beto.t08@silklink.test");
    const g = await crearGrupo(ana.actor);
    const now = Date.now();

    await expect(
      env.DB.prepare("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?1, ?2, 'owner', ?3)").bind(g, beto.actor.userId, now).run(),
    ).rejects.toThrow(/UNIQUE/);

    // Traspaso en el orden de leave_group (fase 1): primero baja el anterior, después sube el nuevo
    await env.DB.batch([
      env.DB.prepare("UPDATE group_members SET role = 'member', left_at = ?1 WHERE group_id = ?2 AND user_id = ?3").bind(now, g, ana.actor.userId),
      env.DB.prepare("INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?1, ?2, 'owner', ?3)").bind(g, beto.actor.userId, now),
    ]);
    await expect(requireOwner(env.DB, beto.actor, g)).resolves.toBeUndefined();
  });
});
