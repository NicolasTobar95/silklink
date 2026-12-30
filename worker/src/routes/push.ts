import { zValidator } from "@hono/zod-validator";
import { Hono, type Context } from "hono";
import type { AdminStatusResponse } from "@shared/api";
import { pushSubscribeSchema, pushUnsubscribeSchema } from "@shared/schemas/planes";
import { lastCronRuns } from "../data/cron";
import { adminStatus, enqueueTest, subscribe, subscriptionActive, unsubscribe } from "../data/push";
import { emailPermitido } from "../lib/acceso";
import { AppError } from "../lib/errors";
import { requireActor } from "../middleware/session";
import { dispatchPush } from "../services/push";
import type { Actor, AppEnv } from "../types";

// Push por dispositivo (spec 04 "Rutas HTTP", R-PN-18..19) y /api/admin/estado (R-PL-12).

function actorOf(c: Context<AppEnv>): Actor {
  const actor = c.get("actor");
  if (!actor) throw new AppError("unauthorized");
  return actor;
}

const json = <T extends Parameters<typeof zValidator>[1]>(schema: T) =>
  zValidator("json", schema, (r) => {
    if (!r.success) throw new AppError("invalid_input");
  });

export const pushRoutes = new Hono<AppEnv>()
  .post("/push/suscribir", requireActor, json(pushSubscribeSchema), async (c) => {
    await subscribe(c.env, actorOf(c), c.req.valid("json"), c.req.header("user-agent") ?? null);
    return c.body(null, 204);
  })
  .post("/push/desuscribir", requireActor, json(pushUnsubscribeSchema), async (c) => {
    await unsubscribe(c.env, actorOf(c), c.req.valid("json").endpoint);
    return c.body(null, 204);
  })
  // T-75: la SPA pregunta si el servidor tiene activo este dispositivo (estado "on" de useDevicePush)
  .post("/push/estado", requireActor, json(pushUnsubscribeSchema), async (c) =>
    c.json({ active: await subscriptionActive(c.env, actorOf(c), c.req.valid("json").endpoint) }),
  )
  // Encola "Las notificaciones funcionan" y la envía al momento a todos los dispositivos de quien la pide
  .post("/push/probar", requireActor, async (c) => {
    const id = await enqueueTest(c.env, actorOf(c));
    const res = await dispatchPush(c.env, id);
    await res.body?.cancel();
    return c.body(null, 204);
  })
  // Solo ADMIN_EMAILS; para el resto la ruta no existe (404)
  .get("/admin/estado", requireActor, async (c) => {
    if (!emailPermitido(c.env.ADMIN_EMAILS, actorOf(c).email)) throw new AppError("not_found");
    const [runs, estado] = await Promise.all([lastCronRuns(c.env, 50), adminStatus(c.env)]);
    const body: AdminStatusResponse = {
      cronRuns: runs.map((r) => ({
        id: r.id,
        startedAt: r.started_at,
        finishedAt: r.finished_at,
        ok: r.ok === null ? null : r.ok === 1,
        stats: JSON.parse(r.stats || "{}") as Record<string, unknown>,
        error: r.error,
      })),
      ...estado,
    };
    return c.json(body);
  });
