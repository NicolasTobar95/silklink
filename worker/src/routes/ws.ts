import { Hono } from "hono";
import { memberMeta } from "../data/members";
import { AppError } from "../lib/errors";
import { requireActor } from "../middleware/session";
import { room } from "../services/realtime";
import type { AppEnv } from "../types";

// GET /ws/g/:groupId (spec 05 R-PL-18). Sesión y pertenencia se validan aquí, antes de llegar al DO.
export const wsRoutes = new Hono<AppEnv>().get("/g/:groupId", requireActor, async (c) => {
  const actor = c.get("actor");
  if (!actor) throw new AppError("unauthorized");
  // Un sitio ajeno no puede abrir el socket con la cookie de la persona (cross-site WebSocket hijacking)
  const origin = c.req.header("origin") ?? "";
  const dev = c.env.ENVIRONMENT === "development" && /^http:\/\/localhost:\d+$/.test(origin);
  if (!dev && origin !== new URL(c.env.APP_URL).origin) throw new AppError("not_member");
  const groupId = c.req.param("groupId");
  const meta = await memberMeta(c.env, actor, groupId);
  if (c.req.header("upgrade") !== "websocket") return c.body(null, 426);
  // Request nueva: ninguna cabecera del navegador (cookies incluidas) llega al DO
  return room(c.env, groupId).fetch(
    new Request("https://room/connect", { headers: { upgrade: "websocket", "x-silklink-member": JSON.stringify(meta) } }),
  );
});
