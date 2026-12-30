// Push y tick (spec 04 R-PN-12..22, spec 05 §5): claimDueReminders, claimOutbox, envío por /internal/push/:id,
// suscripciones y /api/admin/estado. AC-PN-05, AC-PN-07, AC-PL-03.
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPlan } from "../../src/data/planes";
import { claimDueReminders, claimOutbox, purgeIfDue } from "../../src/data/push";
import { sendOutboxNotification } from "../../src/services/push";
import { runTick } from "../../src/services/tick";
import { agregarIntegrante, call, crearGrupo, crearUsuario } from "../helpers";

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
// Claves de cliente reales (P-256) para que el cifrado funcione; el endpoint lo intercepta fetch
const KEYS = { p256dh: "BAfZ_fgnZPH5nZ75fE_6HyiS-Q7LKzWOI7EQUAYPfZqrdAqCdI6arFLM6bUyy2uu3fw9kyh4D6PeeQGMzYwCHe8", auth: "M6dc2CTVjqWriE173nmm-g" };
const PUSH = "https://push.silklink.test/";

afterEach(() => vi.restoreAllMocks());

/** Intercepta los envíos a push.silklink.test; `status(url)` decide la respuesta de cada endpoint */
function pushMock(status: (url: string) => number = () => 201) {
  const real = globalThis.fetch;
  const calls: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith(PUSH)) return real(input, init);
    calls.push(url);
    return new Response(null, { status: status(url) });
  });
  return calls;
}

async function suscribir(cookie: string, nombre: string) {
  const res = await call("/api/push/suscribir", { body: { endpoint: `${PUSH}${nombre}`, keys: KEYS }, cookie });
  expect(res.status).toBe(204);
}

async function pareja(prefijo: string) {
  const ana = await crearUsuario(`ana.${prefijo}@silklink.test`, "Ana");
  const beto = await crearUsuario(`beto.${prefijo}@silklink.test`, "Beto");
  const g = await crearGrupo(ana.actor);
  await agregarIntegrante(g, beto.actor);
  return { ana, beto, g };
}

const outboxDe = (userId: string) =>
  env.DB.prepare("SELECT id, kind, title, body, sent_at, attempts, last_error FROM notification_outbox WHERE user_id = ?1 ORDER BY created_at")
    .bind(userId)
    .all<{ id: string; kind: string; title: string; body: string; sent_at: number | null; attempts: number; last_error: string | null }>()
    .then((r) => r.results);

const reminderState = (planId: string) =>
  env.DB.prepare("SELECT user_id, sent_at, skipped_at FROM plan_reminders WHERE plan_id = ?1")
    .bind(planId)
    .all<{ user_id: string; sent_at: number | null; skipped_at: number | null }>()
    .then((r) => r.results);

describe("claimDueReminders (R-PN-12, R-PN-16)", () => {
  it("encola los vencidos con el texto en la zona del destinatario y marca sent_at", async () => {
    const { ana, beto, g } = await pareja("r1");
    await env.DB.prepare("UPDATE profiles SET timezone = 'Europe/Madrid' WHERE id = ?1").bind(beto.actor.userId).run();
    const t0 = Date.UTC(2030, 0, 10, 12, 0);
    const startsAt = Date.UTC(2030, 0, 11, 0, 0); // 21:00 del 10 en Santiago (UTC-3), 01:00 del 11 en Madrid
    const id = await createPlan(env, ana.actor, g, { title: "Cine", startsAt, reminderOffsets: [60] }, t0);
    expect(await claimDueReminders(env, { now: startsAt - 61 * MIN })).toEqual({ queued: 0, skipped: 0 });

    expect(await claimDueReminders(env, { now: startsAt - 59 * MIN })).toEqual({ queued: 2, skipped: 0 });
    const [a] = (await outboxDe(ana.actor.userId)).filter((n) => n.kind === "plan_reminder");
    const [b] = (await outboxDe(beto.actor.userId)).filter((n) => n.kind === "plan_reminder");
    expect(a).toMatchObject({ title: "Cine", body: "Prueba · hoy a las 21:00" });
    // 23:01 UTC del 10 = 00:01 del 11 en Madrid: para Beto el plan es "hoy a la 01:00"
    expect(b).toMatchObject({ title: "Cine", body: "Prueba · hoy a las 01:00" });
    expect((await reminderState(id)).every((r) => r.sent_at !== null)).toBe(true);
    // Ya enviados: el siguiente tick no hace nada
    expect(await claimDueReminders(env, { now: startsAt - 50 * MIN })).toEqual({ queued: 0, skipped: 0 });
  });

  it("omite planes ya empezados (tick atrasado), integrantes que salieron, desactivados y preferencia apagada", async () => {
    const { ana, beto, g } = await pareja("r2");
    const caro = await crearUsuario("caro.r2@silklink.test");
    const dani = await crearUsuario("dani.r2@silklink.test");
    await agregarIntegrante(g, caro.actor);
    await agregarIntegrante(g, dani.actor);
    const t0 = Date.UTC(2030, 1, 1, 12, 0);
    const startsAt = t0 + 2 * DIA;
    const id = await createPlan(env, ana.actor, g, { title: "Asado", startsAt, reminderOffsets: [60] }, t0);
    await env.DB.prepare("UPDATE group_members SET left_at = ?1 WHERE group_id = ?2 AND user_id = ?3").bind(t0, g, beto.actor.userId).run();
    await env.DB.prepare("UPDATE profiles SET deactivated_at = ?1 WHERE id = ?2").bind(t0, caro.actor.userId).run();
    await env.DB.prepare("UPDATE profiles SET notify_plan_reminders = 0 WHERE id = ?1").bind(dani.actor.userId).run();

    expect(await claimDueReminders(env, { now: startsAt - 30 * MIN })).toEqual({ queued: 1, skipped: 3 });
    const estado = await reminderState(id);
    expect(estado.find((r) => r.user_id === ana.actor.userId)?.sent_at).not.toBeNull();
    for (const u of [beto, caro, dani]) expect(estado.find((r) => r.user_id === u.actor.userId)?.skipped_at).not.toBeNull();

    // Tick caído varias horas: el plan ya empezó → se omite, no se manda tarde
    const id2 = await createPlan(env, ana.actor, g, { title: "Tarde", startsAt: startsAt + DIA, reminderOffsets: [60] }, t0);
    expect(await claimDueReminders(env, { now: startsAt + DIA + 5 * MIN })).toMatchObject({ queued: 0 });
    expect((await reminderState(id2)).every((r) => r.skipped_at !== null)).toBe(true);
  });

  it("AC-PN-05: la preferencia de planes nuevos apagada no afecta los recordatorios", async () => {
    const { ana, beto, g } = await pareja("r3");
    await env.DB.prepare("UPDATE profiles SET notify_plan_created = 0 WHERE id = ?1").bind(beto.actor.userId).run();
    const t0 = Date.UTC(2030, 2, 1, 12, 0);
    await createPlan(env, ana.actor, g, { title: "Museo", startsAt: t0 + DIA, reminderOffsets: [60] }, t0);
    await claimDueReminders(env, { now: t0 + DIA - 30 * MIN });
    expect((await outboxDe(beto.actor.userId)).map((n) => n.kind)).toEqual(["plan_reminder"]);
    // Nunca al autor: Ana no recibe "plan_created" de su propio plan
    expect((await outboxDe(ana.actor.userId)).map((n) => n.kind)).toEqual(["plan_reminder"]);
  });

  it("dos reclamos en paralelo no toman la misma fila (AC-PL-03)", async () => {
    const { ana, g } = await pareja("r4");
    const t0 = Date.UTC(2030, 3, 1, 12, 0);
    for (let i = 0; i < 6; i++) await createPlan(env, ana.actor, g, { title: `P${i}`, startsAt: t0 + DIA + i * MIN, reminderOffsets: [60] }, t0);
    const now = t0 + DIA - 30 * MIN;
    const [a, b] = await Promise.all([claimDueReminders(env, { now, limit: 7 }), claimDueReminders(env, { now, limit: 7 })]);
    expect(a.queued + b.queued).toBe(12);
    const n = await env.DB.prepare("SELECT count(*) AS n FROM notification_outbox WHERE kind = 'plan_reminder' AND title LIKE 'P%'").first<{ n: number }>();
    expect(n?.n).toBe(12);

    const [x, y] = await Promise.all([claimOutbox(env, { now, limit: 40 }), claimOutbox(env, { now, limit: 40 })]);
    const todos = [...x, ...y];
    expect(new Set(todos).size).toBe(todos.length);
    expect(todos.length).toBeGreaterThanOrEqual(12);
  });
});

describe("envío (R-PN-21, R-PN-22, AC-PN-07)", () => {
  it("llega a todos los dispositivos del destinatario, cifrado y con TTL de recordatorio", async () => {
    const { ana } = await pareja("s1");
    await suscribir(ana.cookie, "s1-a");
    await suscribir(ana.cookie, "s1-b");
    const calls = pushMock();
    const spy = vi.mocked(globalThis.fetch);
    expect((await call("/api/push/probar", { method: "POST", cookie: ana.cookie })).status).toBe(204);
    expect(calls.sort()).toEqual([`${PUSH}s1-a`, `${PUSH}s1-b`]);
    const init = spy.mock.calls.find(([u]) => String(u).startsWith(PUSH))?.[1];
    const headers = new Headers(init?.headers);
    expect(headers.get("content-encoding")).toBe("aes128gcm");
    expect(headers.get("ttl")).toBe(String(4 * 3600));
    expect(headers.get("authorization")).toMatch(/^vapid t=/);
    const [n] = await outboxDe(ana.actor.userId);
    expect(n).toMatchObject({ title: "Las notificaciones funcionan", last_error: null });
    expect(n?.sent_at).not.toBeNull();
  });

  it("AC-PN-07: 410 deshabilita la suscripción y no se vuelve a intentar", async () => {
    const { ana } = await pareja("s2");
    await suscribir(ana.cookie, "s2-viva");
    await suscribir(ana.cookie, "s2-muerta");
    const calls = pushMock((url) => (url.endsWith("muerta") ? 410 : 201));
    await call("/api/push/probar", { method: "POST", cookie: ana.cookie });
    const sub = await env.DB.prepare("SELECT disabled_at FROM push_subscriptions WHERE endpoint = ?1").bind(`${PUSH}s2-muerta`).first<{ disabled_at: number | null }>();
    expect(sub?.disabled_at).not.toBeNull();
    calls.length = 0;
    await call("/api/push/probar", { method: "POST", cookie: ana.cookie });
    expect(calls).toEqual([`${PUSH}s2-viva`]);
  });

  it("500 deja la notificación pendiente con last_error; tras 5 intentos no se reintenta", async () => {
    const { ana } = await pareja("s3");
    await suscribir(ana.cookie, "s3");
    const calls = pushMock(() => 500);
    await call("/api/push/probar", { method: "POST", cookie: ana.cookie });
    const [n] = await outboxDe(ana.actor.userId);
    expect(n).toMatchObject({ sent_at: null, last_error: "push 500" });

    // claimOutbox la reintenta (cada reclamo suma un intento) hasta 5
    let now = Date.now() + HORA;
    for (let i = 0; i < 6; i++) {
      const ids = await claimOutbox(env, { now });
      for (const id of ids) await sendOutboxNotification(env, id, now);
      now += 11 * MIN;
    }
    const [fin] = await outboxDe(ana.actor.userId);
    expect(fin).toMatchObject({ sent_at: null, attempts: 5 });
    expect(calls.length).toBe(6); // la prueba inicial + 5 reintentos
  });

  it("sin suscripciones activas la notificación queda enviada (no tiene sentido reintentar)", async () => {
    const { ana } = await pareja("s4");
    pushMock();
    await call("/api/push/probar", { method: "POST", cookie: ana.cookie });
    expect((await outboxDe(ana.actor.userId))[0]?.sent_at).not.toBeNull();
  });
});

describe("tick completo (spec 05 §5)", () => {
  it("dos ticks en paralelo envían cada notificación una sola vez (AC-PL-03)", async () => {
    const { ana, beto, g } = await pareja("t1");
    await suscribir(beto.cookie, "t1-beto");
    const calls = pushMock();
    const now = Date.now();
    await createPlan(env, ana.actor, g, { title: "Ya", startsAt: now + 50 * MIN, reminderOffsets: [60] }, now - HORA);
    const ctx1 = createExecutionContext();
    const ctx2 = createExecutionContext();
    const [r1, r2] = await Promise.all([runTick(env, ctx1, now), runTick(env, ctx2, now)]);
    await Promise.all([waitOnExecutionContext(ctx1), waitOnExecutionContext(ctx2)]);
    expect(r1.ok && r2.ok).toBe(true);
    // Beto: "nuevo plan" + recordatorio; Ana: recordatorio, sin dispositivos
    expect(calls.filter((u) => u.endsWith("t1-beto"))).toHaveLength(2);
    const pendientes = await env.DB.prepare("SELECT count(*) AS n FROM notification_outbox WHERE sent_at IS NULL AND user_id IN (?1, ?2)")
      .bind(ana.actor.userId, beto.actor.userId)
      .first<{ n: number }>();
    expect(pendientes?.n).toBe(0);
  });

  it("purga una vez al día después de las 04:00 UTC", async () => {
    const hoy = Date.UTC(2031, 0, 5);
    await env.DB.prepare("INSERT INTO cron_runs (started_at, stats) VALUES (?1, '{}')").bind(hoy - 100 * DIA).run();
    expect(await purgeIfDue(env, hoy + 3 * HORA)).toBe(false);
    expect(await purgeIfDue(env, hoy + 5 * HORA)).toBe(true);
    const viejo = await env.DB.prepare("SELECT count(*) AS n FROM cron_runs WHERE started_at < ?1").bind(hoy - 90 * DIA).first<{ n: number }>();
    expect(viejo?.n).toBe(0);
    await env.DB.prepare("INSERT INTO cron_runs (started_at, stats) VALUES (?1, '{\"purged\":1}')").bind(hoy + 5 * HORA).run();
    expect(await purgeIfDue(env, hoy + 6 * HORA)).toBe(false);
  });
});

describe("suscripciones y admin (R-PN-19, R-PL-12)", () => {
  it("el mismo navegador pasa a otra persona al suscribirse de nuevo; desuscribir solo toca la propia", async () => {
    const { ana, beto } = await pareja("u1");
    await suscribir(ana.cookie, "u1");
    await suscribir(beto.cookie, "u1");
    const row = await env.DB.prepare("SELECT user_id, disabled_at FROM push_subscriptions WHERE endpoint = ?1").bind(`${PUSH}u1`).first();
    expect(row).toEqual({ user_id: beto.actor.userId, disabled_at: null });
    await call("/api/push/desuscribir", { body: { endpoint: `${PUSH}u1` }, cookie: ana.cookie });
    const estado = (cookie: string) => call("/api/push/estado", { body: { endpoint: `${PUSH}u1` }, cookie }).then((r) => r.json());
    expect(await estado(beto.cookie)).toEqual({ active: true });
    expect(await estado(ana.cookie)).toEqual({ active: false });
    await call("/api/push/desuscribir", { body: { endpoint: `${PUSH}u1` }, cookie: beto.cookie });
    expect(await estado(beto.cookie)).toEqual({ active: false });
  });

  it("valida la suscripción y exige sesión", async () => {
    const { ana } = await pareja("u2");
    for (const body of [{ endpoint: "http://inseguro.test/x", keys: KEYS }, { endpoint: `${PUSH}x` }, {}]) {
      expect((await call("/api/push/suscribir", { body, cookie: ana.cookie })).status).toBe(400);
    }
    expect((await call("/api/push/suscribir", { body: { endpoint: `${PUSH}x`, keys: KEYS } })).status).toBe(401);
    expect((await call("/api/push/probar", { method: "POST" })).status).toBe(401);
  });

  it("desactivar la cuenta deshabilita sus suscripciones", async () => {
    const { ana } = await pareja("u3");
    await suscribir(ana.cookie, "u3");
    expect((await call("/api/cuenta/desactivar", { body: { password: "silklink123" }, cookie: ana.cookie })).status).toBe(204);
    const row = await env.DB.prepare("SELECT disabled_at FROM push_subscriptions WHERE endpoint = ?1").bind(`${PUSH}u3`).first<{ disabled_at: number | null }>();
    expect(row?.disabled_at).not.toBeNull();
  });

  it("/api/admin/estado solo para ADMIN_EMAILS; para el resto no existe", async () => {
    const otro = await crearUsuario("nadie.adm@silklink.test");
    expect((await call("/api/admin/estado", { cookie: otro.cookie })).status).toBe(404);
    expect((await call("/api/admin/estado")).status).toBe(401);
    const admin = await crearUsuario("admin@silklink.test");
    await runTick(env, createExecutionContext());
    const res = await call("/api/admin/estado", { cookie: admin.cookie });
    expect(res.status).toBe(200);
    const body = await res.json<{ cronRuns: { ok: boolean }[]; outbox: { pending: number; failed: number }; dbBytes: number | null }>();
    expect(body.cronRuns[0]?.ok).toBe(true);
    expect(body.outbox).toEqual({ pending: expect.any(Number), failed: expect.any(Number) });
  });

  it("ninguna ruta de usuario devuelve outbox ni suscripciones ajenas", async () => {
    const { ana } = await pareja("u4");
    const me = await (await call("/api/me", { cookie: ana.cookie })).text();
    expect(me).not.toMatch(/p256dh|endpoint|outbox/);
  });
});
