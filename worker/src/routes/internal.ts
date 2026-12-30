import { Hono, type MiddlewareHandler } from "hono";
import { constantTimeEqualText } from "../lib/crypto";
import { sendOutboxNotification } from "../services/push";
import type { AppEnv } from "../types";

// Rutas internas (spec 05 §5). Están expuestas a internet, así que exigen TICK_SECRET (R-PL-11, AC-PL-02).
// Las llama el propio Worker por el service binding SELF (envío de push, Fase 4).
const internalAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const secret = c.env.TICK_SECRET;
  const got = c.req.header("authorization") ?? "";
  // Sin secreto configurado se rechaza todo: nunca se compara contra "Bearer "
  if (!secret || !constantTimeEqualText(got, `Bearer ${secret}`)) return c.body(null, 401);
  await next();
};

export const internalRoutes = new Hono<AppEnv>()
  .use("*", internalAuth)
  .post("/ping", (c) => c.body(null, 204))
  // Una notificación del outbox a todas las suscripciones activas de su destinatario (patrones §13.3)
  .post("/push/:id", async (c) => {
    await sendOutboxNotification(c.env, c.req.param("id"));
    return c.body(null, 204);
  });
