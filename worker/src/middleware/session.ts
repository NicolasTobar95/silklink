import type { MiddlewareHandler } from "hono";
import { getAuth } from "../auth";
import { AppError } from "../lib/errors";
import type { AppEnv } from "../types";

// Lee la sesión de Better Auth de la cookie (patrones §4.3).
export const sessionMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const session = await getAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  c.set("actor", session ? { userId: session.user.id, email: session.user.email } : null);
  await next();
};

/** Solo dice "hay sesión". Si la cuenta está activa o si es integrante lo deciden las guardas de data/. */
export const requireActor: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get("actor")) throw new AppError("unauthorized");
  await next();
};
