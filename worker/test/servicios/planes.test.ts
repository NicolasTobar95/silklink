// Planes (spec 04): savePlan, recordatorios (R-PN-08..11), outbox de "nuevo plan" y "nuevo recuerdo" (R-PN-14..16),
// convertPlanToMemory (R-PN-06) y AC-PN-01, AC-PN-02, AC-PN-04, AC-PN-05.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { PlanDto, PlansResponse } from "@shared/api";
import { createPlan, updatePlan } from "../../src/data/planes";
import { agregarIntegrante, call, crearGrupo, crearUsuario } from "../helpers";

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

type Plan = { title?: string; startsAt?: number; groupItemId?: string | null; notes?: string | null; reminderOffsets?: number[] };

async function plan(groupId: string, cookie: string, datos: Plan = {}) {
  const body = { title: "Cine", startsAt: Date.now() + 2 * DIA, reminderOffsets: [1440, 60], ...datos };
  const res = await call(`/api/g/${groupId}/planes`, { body, cookie });
  expect(res.status, await res.clone().text()).toBe(201);
  return (await res.json<{ planId: string }>()).planId;
}

const patch = (groupId: string, planId: string, body: unknown, cookie: string) => call(`/api/g/${groupId}/planes/${planId}`, { method: "PATCH", body, cookie });

type Recordatorio = { user_id: string; offset_minutes: number; remind_at: number; sent_at: number | null; skipped_at: number | null };

const recordatorios = (planId: string) =>
  env.DB.prepare("SELECT user_id, offset_minutes, remind_at, sent_at, skipped_at FROM plan_reminders WHERE plan_id = ?1 ORDER BY user_id, offset_minutes")
    .bind(planId)
    .all<Recordatorio>()
    .then((r) => r.results);

const pendientes = async (planId: string) => (await recordatorios(planId)).filter((r) => r.sent_at === null && r.skipped_at === null);

const outbox = (kind: string) =>
  env.DB.prepare("SELECT user_id, title, body, url, tag FROM notification_outbox WHERE kind = ?1 ORDER BY created_at")
    .bind(kind)
    .all<{ user_id: string; title: string; body: string; url: string; tag: string | null }>()
    .then((r) => r.results);

async function pareja(prefijo: string) {
  const ana = await crearUsuario(`ana.${prefijo}@silklink.test`, "Ana");
  const beto = await crearUsuario(`beto.${prefijo}@silklink.test`, "Beto");
  const g = await crearGrupo(ana.actor);
  await agregarIntegrante(g, beto.actor);
  return { ana, beto, g };
}

describe("crear un plan (R-PN-01..03, R-PN-08)", () => {
  it("AC-PN-01: 2 recordatorios por integrante activo con la hora correcta en UTC", async () => {
    const { ana, beto, g } = await pareja("p1");
    const startsAt = Date.now() + 30 * HORA;
    const id = await plan(g, ana.cookie, { startsAt });
    const filas = await recordatorios(id);
    expect(filas).toHaveLength(4);
    for (const u of [ana.actor.userId, beto.actor.userId]) {
      const mias = filas.filter((f) => f.user_id === u);
      expect(mias.map((f) => [f.offset_minutes, f.remind_at])).toEqual([
        [60, startsAt - HORA],
        [1440, startsAt - DIA],
      ]);
    }
  });

  it("plan para dentro de 30 min con 1 h y 15 min: solo se crea el de 15 min", async () => {
    const { ana, g } = await pareja("p2");
    const id = await plan(g, ana.cookie, { startsAt: Date.now() + 30 * MIN, reminderOffsets: [60, 15] });
    expect((await recordatorios(id)).map((f) => f.offset_minutes)).toEqual([15, 15]);
  });

  it("un integrante que salió o tiene la cuenta desactivada no recibe recordatorios", async () => {
    const { ana, beto, g } = await pareja("p3");
    const caro = await crearUsuario("caro.p3@silklink.test");
    await agregarIntegrante(g, caro.actor);
    await env.DB.prepare("UPDATE group_members SET left_at = ?1 WHERE group_id = ?2 AND user_id = ?3").bind(Date.now(), g, beto.actor.userId).run();
    await env.DB.prepare("UPDATE profiles SET deactivated_at = ?1 WHERE id = ?2").bind(Date.now(), caro.actor.userId).run();
    const id = await plan(g, ana.cookie);
    expect(new Set((await recordatorios(id)).map((f) => f.user_id))).toEqual(new Set([ana.actor.userId]));
  });

  it("valida título, anticipaciones y notas", async () => {
    const { ana, g } = await pareja("p4");
    const base = { title: "Cine", startsAt: Date.now() + DIA, reminderOffsets: [60] };
    for (const body of [
      { ...base, title: "" },
      { ...base, title: "x".repeat(81) },
      { ...base, reminderOffsets: [] },
      { ...base, reminderOffsets: [30] },
      { ...base, reminderOffsets: [60, 60] },
      { ...base, notes: "x".repeat(2001) },
      { ...base, extra: 1 },
    ]) {
      expect((await call(`/api/g/${g}/planes`, { body, cookie: ana.cookie })).status, JSON.stringify(body).slice(0, 80)).toBe(400);
    }
  });

  it("la base rechaza anticipaciones inválidas aunque se salten la validación", async () => {
    const { ana, g } = await pareja("p5");
    const id = await plan(g, ana.cookie);
    for (const v of ["[]", "[30]", "[60,60]", "[1.5]"]) {
      await expect(env.DB.prepare("UPDATE plans SET reminder_offsets = ?1 WHERE id = ?2").bind(v, id).run()).rejects.toThrow(/invalid_input/);
    }
  });

  it("un item de otro grupo no se puede vincular", async () => {
    const { ana, g } = await pareja("p6");
    const otro = await crearGrupo(ana.actor);
    const item = await call("/api/catalogo/manual", { body: { mediaType: "movie", title: "Amélie", year: 2001 }, cookie: ana.cookie });
    const catalogItemId = (await item.json<{ catalogItemId: string }>()).catalogItemId;
    const gi = await call(`/api/g/${otro}/catalogo`, { body: { catalogItemId }, cookie: ana.cookie });
    const groupItemId = (await gi.json<{ groupItemId: string }>()).groupItemId;
    const res = await call(`/api/g/${g}/planes`, { body: { title: "Cine", startsAt: Date.now() + DIA, reminderOffsets: [60], groupItemId }, cookie: ana.cookie });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "group_mismatch" });
  });
});

describe("outbox de nuevo plan (R-PN-14, R-PN-16, AC-PN-05)", () => {
  it("avisa a los demás con la preferencia encendida, nunca a quien lo creó", async () => {
    const { ana, beto, g } = await pareja("o1");
    await plan(g, ana.cookie, { title: "Asado" });
    const filas = (await outbox("plan_created")).filter((f) => f.user_id === beto.actor.userId || f.user_id === ana.actor.userId);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ user_id: beto.actor.userId, title: "Ana propuso: Asado", body: expect.stringMatching(/^Prueba · /) });
    expect(filas[0]?.tag).toMatch(/^plan:/);
  });

  it("AC-PN-05: con notify_plan_created apagado no recibe el aviso pero sí los recordatorios", async () => {
    const { ana, beto, g } = await pareja("o2");
    await env.DB.prepare("UPDATE profiles SET notify_plan_created = 0 WHERE id = ?1").bind(beto.actor.userId).run();
    const id = await plan(g, ana.cookie, { title: "Museo" });
    expect((await outbox("plan_created")).filter((f) => f.user_id === beto.actor.userId)).toEqual([]);
    expect((await recordatorios(id)).filter((f) => f.user_id === beto.actor.userId)).toHaveLength(2);
  });

  it("nuevo recuerdo: solo con notify_memory_activity encendido (apagado por defecto)", async () => {
    const { ana, beto, g } = await pareja("o3");
    const crear = (title: string) =>
      call(`/api/g/${g}/recuerdos`, { body: { title, happenedOn: "2024-02-10", happenedPrecision: "day", posX: 0, posY: 0 }, cookie: ana.cookie });
    expect((await crear("Pucón")).status).toBe(201);
    expect((await outbox("memory_activity")).filter((f) => f.user_id === beto.actor.userId)).toEqual([]);
    await env.DB.prepare("UPDATE profiles SET notify_memory_activity = 1 WHERE id = ?1").bind(beto.actor.userId).run();
    const res = await crear("Playa");
    const { id } = await res.json<{ id: string }>();
    const filas = (await outbox("memory_activity")).filter((f) => f.user_id === beto.actor.userId);
    expect(filas).toEqual([{ user_id: beto.actor.userId, title: "Ana agregó un recuerdo: Playa", body: "Prueba", url: `/g/${g}/mapa?r=${id}`, tag: null }]);
  });
});

describe("editar un plan (R-PN-04, R-PN-09, R-PN-10, AC-PN-02)", () => {
  it("AC-PN-02: al cambiar la hora, los pendientes quedan con la hora nueva y no queda ninguno con la anterior", async () => {
    const { ana, beto, g } = await pareja("e1");
    const antes = Date.now() + 3 * DIA;
    const id = await plan(g, ana.cookie, { startsAt: antes });
    const despues = antes + 5 * HORA;
    expect((await patch(g, id, { startsAt: despues }, beto.cookie)).status).toBe(204);
    const filas = await pendientes(id);
    expect(filas).toHaveLength(4);
    expect(new Set(filas.map((f) => f.remind_at))).toEqual(new Set([despues - DIA, despues - HORA]));
  });

  it("los recordatorios que ya no corresponden quedan omitidos; los enviados no se tocan", async () => {
    const { ana, g } = await pareja("e2");
    const id = await plan(g, ana.cookie, { reminderOffsets: [1440, 60, 15] });
    await env.DB.prepare("UPDATE plan_reminders SET sent_at = ?1 WHERE plan_id = ?2 AND offset_minutes = 1440").bind(Date.now(), id).run();
    expect((await patch(g, id, { reminderOffsets: [60] }, ana.cookie)).status).toBe(204);
    const filas = await recordatorios(id);
    expect(filas.filter((f) => f.offset_minutes === 1440).every((f) => f.sent_at !== null && f.skipped_at === null)).toBe(true);
    expect(filas.filter((f) => f.offset_minutes === 15).every((f) => f.skipped_at !== null)).toBe(true);
    expect(filas.filter((f) => f.offset_minutes === 60).every((f) => f.sent_at === null && f.skipped_at === null)).toBe(true);
  });

  it("cambiar solo el título no toca los recordatorios", async () => {
    const { ana, g } = await pareja("e3");
    const id = await plan(g, ana.cookie);
    const antes = await recordatorios(id);
    expect((await patch(g, id, { title: "Cine con palomitas" }, ana.cookie)).status).toBe(204);
    expect(await recordatorios(id)).toEqual(antes);
  });

  it("cancelar, marcar como hecho y borrar omiten los pendientes; restaurar los regenera", async () => {
    const { ana, g } = await pareja("e4");
    for (const body of [{ status: "cancelled" }, { status: "done" }, { deleted: true }]) {
      const id = await plan(g, ana.cookie);
      expect((await patch(g, id, body, ana.cookie)).status).toBe(204);
      expect(await pendientes(id)).toEqual([]);
      if ("deleted" in body) {
        expect((await call(`/api/g/${g}/planes/${id}`, { cookie: ana.cookie })).status).toBe(404);
        expect((await patch(g, id, { deleted: false }, ana.cookie)).status).toBe(204);
        expect(await pendientes(id)).toHaveLength(4);
      }
    }
  });

  it("un plan borrado aparece en la papelera y solo acepta restaurarse", async () => {
    const { ana, g } = await pareja("e5");
    const id = await plan(g, ana.cookie, { title: "Picnic" });
    expect((await patch(g, id, { deleted: true }, ana.cookie)).status).toBe(204);
    const trash = await (await call(`/api/g/${g}/papelera?tipo=planes`, { cookie: ana.cookie })).json<{ items: { type: string; id: string; title: string }[] }>();
    expect(trash.items).toMatchObject([{ type: "plan", id, title: "Picnic" }]);
    expect((await patch(g, id, { title: "Otro" }, ana.cookie)).status).toBe(404);
    const actividad = await env.DB.prepare("SELECT action FROM activity_log WHERE entity_id = ?1 ORDER BY id").bind(id).all<{ action: string }>();
    expect(actividad.results.map((r) => r.action)).toEqual(["plan.created", "plan.deleted"]);
  });

  it("un aviso ya enviado se repite si cambia la hora, pero no si solo se repite la misma", async () => {
    const { ana } = await pareja("e6");
    const g = await crearGrupo(ana.actor);
    const now = Date.now();
    const id = await createPlan(env, ana.actor, g, { title: "Cena", startsAt: now + 3 * DIA, reminderOffsets: [60] }, now);
    await env.DB.prepare("UPDATE plan_reminders SET sent_at = ?1 WHERE plan_id = ?2").bind(now, id).run();
    await updatePlan(env, ana.actor, g, id, { startsAt: now + 3 * DIA }, now);
    expect(await pendientes(id)).toEqual([]);
    await updatePlan(env, ana.actor, g, id, { startsAt: now + 4 * DIA }, now);
    expect((await pendientes(id)).map((f) => f.remind_at)).toEqual([now + 4 * DIA - HORA]);
  });
});

describe("integrantes nuevos (R-PN-11)", () => {
  it("al aceptar una invitación recibe los recordatorios de los planes futuros", async () => {
    const ana = await crearUsuario("ana.n1@silklink.test");
    const beto = await crearUsuario("beto.n1@silklink.test");
    const res = await call("/api/grupos", { body: { name: "G", kind: "pareja" }, cookie: ana.cookie });
    const g = (await res.json<{ groupId: string }>()).groupId;
    const futuro = await plan(g, ana.cookie);
    const cancelado = await plan(g, ana.cookie);
    expect((await patch(g, cancelado, { status: "cancelled" }, ana.cookie)).status).toBe(204);
    const inv = await (await call(`/api/g/${g}/invitaciones`, { body: {}, cookie: ana.cookie })).json<{ code: string }>();
    expect((await call(`/api/invitaciones/${inv.code}/aceptar`, { method: "POST", cookie: beto.cookie })).status).toBe(200);
    expect((await recordatorios(futuro)).filter((f) => f.user_id === beto.actor.userId)).toHaveLength(2);
    expect((await recordatorios(cancelado)).filter((f) => f.user_id === beto.actor.userId)).toEqual([]);
  });
});

describe("convertir en recuerdo (R-PN-06, R-PN-07, AC-PN-04)", () => {
  it("AC-PN-04: crea el recuerdo con título, fecha local, notas e item, y el plan queda hecho", async () => {
    const { ana, beto, g } = await pareja("c1");
    const item = await call("/api/catalogo/manual", { body: { mediaType: "movie", title: "Amélie", year: 2001 }, cookie: ana.cookie });
    const catalogItemId = (await item.json<{ catalogItemId: string }>()).catalogItemId;
    const groupItemId = (await (await call(`/api/g/${g}/catalogo`, { body: { catalogItemId }, cookie: ana.cookie })).json<{ groupItemId: string }>()).groupItemId;
    // 2024-03-10 02:00 UTC = 9 de marzo 23:00 en Santiago (UTC-3): la fecha es la local
    const startsAt = Date.UTC(2024, 2, 10, 2, 0);
    const id = await plan(g, ana.cookie, { title: "Ver Amélie", startsAt, groupItemId, notes: "Con pizza" });

    const res = await call(`/api/g/${g}/planes/${id}/convertir`, { body: { posX: 120, posY: -40 }, cookie: beto.cookie });
    expect(res.status).toBe(201);
    const { memoryId } = await res.json<{ memoryId: string }>();
    const mem = await env.DB.prepare("SELECT title, body, happened_on, happened_precision, pos_x, pos_y, created_by FROM memories WHERE id = ?1").bind(memoryId).first();
    expect(mem).toEqual({ title: "Ver Amélie", body: "Con pizza", happened_on: "2024-03-09", happened_precision: "day", pos_x: 120, pos_y: -40, created_by: beto.actor.userId });
    const link = await env.DB.prepare("SELECT group_item_id FROM memory_links WHERE memory_id = ?1 AND deleted_at IS NULL").bind(memoryId).first();
    expect(link).toEqual({ group_item_id: groupItemId });

    const dto = await (await call(`/api/g/${g}/planes/${id}`, { cookie: ana.cookie })).json<PlanDto>();
    expect(dto).toMatchObject({ status: "done", memoryId, memoryActive: true, item: { title: "Amélie", mediaType: "movie", removed: false } });
    const actividad = await env.DB.prepare("SELECT action FROM activity_log WHERE entity_id = ?1 ORDER BY id").bind(id).all<{ action: string }>();
    expect(actividad.results.map((r) => r.action)).toEqual(["plan.created", "plan.converted"]);
  });

  it("solo se convierte una vez, también con dos pedidos en paralelo", async () => {
    const { ana, beto, g } = await pareja("c2");
    const id = await plan(g, ana.cookie, { startsAt: Date.now() - HORA });
    const [a, b] = await Promise.all([
      call(`/api/g/${g}/planes/${id}/convertir`, { body: { posX: 0, posY: 0 }, cookie: ana.cookie }),
      call(`/api/g/${g}/planes/${id}/convertir`, { body: { posX: 10, posY: 10 }, cookie: beto.cookie }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 400]);
    const fallo = a.status === 400 ? a : b;
    expect(await fallo.json()).toEqual({ error: "already_converted" });
    const n = await env.DB.prepare("SELECT count(*) AS n FROM memories WHERE group_id = ?1").bind(g).first<{ n: number }>();
    expect(n?.n).toBe(1);
    const again = await call(`/api/g/${g}/planes/${id}/convertir`, { body: { posX: 0, posY: 0 }, cookie: ana.cookie });
    expect(await again.json()).toEqual({ error: "already_converted" });
  });

  it("si el recuerdo se borra, el plan lo indica (memoryActive false)", async () => {
    const { ana, g } = await pareja("c3");
    const id = await plan(g, ana.cookie, { startsAt: Date.now() - HORA });
    const { memoryId } = await (await call(`/api/g/${g}/planes/${id}/convertir`, { body: { posX: 0, posY: 0 }, cookie: ana.cookie })).json<{ memoryId: string }>();
    expect((await call(`/api/g/${g}/recuerdos/${memoryId}`, { method: "PATCH", body: { deleted: true }, cookie: ana.cookie })).status).toBe(204);
    const { plans } = await (await call(`/api/g/${g}/planes`, { cookie: ana.cookie })).json<PlansResponse>();
    expect(plans.find((p) => p.id === id)).toMatchObject({ memoryId, memoryActive: false });
  });
});

describe("acceso (spec 00 §5)", () => {
  it("quien no es integrante no ve, crea, edita ni convierte planes", async () => {
    const { ana, g } = await pareja("a1");
    const eva = await crearUsuario("eva.a1@silklink.test");
    const id = await plan(g, ana.cookie);
    const intentos = [
      call(`/api/g/${g}/planes`, { cookie: eva.cookie }),
      call(`/api/g/${g}/planes/${id}`, { cookie: eva.cookie }),
      call(`/api/g/${g}/planes`, { body: { title: "x", startsAt: Date.now() + DIA, reminderOffsets: [60] }, cookie: eva.cookie }),
      patch(g, id, { title: "hackeado" }, eva.cookie),
      call(`/api/g/${g}/planes/${id}/convertir`, { body: { posX: 0, posY: 0 }, cookie: eva.cookie }),
    ];
    for (const res of await Promise.all(intentos)) expect(res.status).toBe(403);
    expect((await call(`/api/g/${g}/planes`)).status).toBe(401);
  });

  it("un plan de otro grupo no se lee ni se edita con el id de este grupo", async () => {
    const { ana, g } = await pareja("a2");
    const otro = await crearGrupo(ana.actor);
    const id = await plan(otro, ana.cookie, { title: "Secreto" });
    expect((await call(`/api/g/${g}/planes/${id}`, { cookie: ana.cookie })).status).toBe(404);
    expect((await patch(g, id, { title: "Cambiado" }, ana.cookie)).status).toBe(404);
    expect((await call(`/api/g/${g}/planes/${id}/convertir`, { body: { posX: 0, posY: 0 }, cookie: ana.cookie })).status).toBe(404);
    const row = await env.DB.prepare("SELECT title FROM plans WHERE id = ?1").bind(id).first();
    expect(row).toEqual({ title: "Secreto" });
  });

  it("ninguna respuesta incluye recordatorios ni outbox", async () => {
    const { ana, g } = await pareja("a3");
    const id = await plan(g, ana.cookie);
    for (const path of [`/api/g/${g}/planes`, `/api/g/${g}/planes/${id}`]) {
      const text = await (await call(path, { cookie: ana.cookie })).text();
      expect(text).not.toMatch(/remind_at|remindAt|claimed|outbox|skipped/);
    }
  });

  it("no se pueden borrar filas de planes ni recordatorios", async () => {
    const { ana, g } = await pareja("a4");
    const id = await plan(g, ana.cookie);
    await expect(env.DB.prepare("DELETE FROM plans WHERE id = ?1").bind(id).run()).rejects.toThrow(/delete_forbidden/);
    await expect(env.DB.prepare("DELETE FROM plan_reminders WHERE plan_id = ?1").bind(id).run()).rejects.toThrow(/delete_forbidden/);
    await expect(env.DB.prepare("UPDATE plans SET group_id = ?1 WHERE id = ?2").bind(crypto.randomUUID(), id).run()).rejects.toThrow(/group_mismatch/);
  });
});
