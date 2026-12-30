import { zValidator } from "@hono/zod-validator";
import { Hono, type Context } from "hono";
import { avatarUploadSchema, deactivateSchema, updateProfileSchema } from "@shared/schemas/perfil";
import { getMe } from "../data/profiles";
import { AppError } from "../lib/errors";
import { requireActor } from "../middleware/session";
import * as cuenta from "../services/cuenta";
import type { Actor, AppEnv } from "../types";

// Cuenta y perfil (spec 01 "Rutas HTTP"). Registro, entrada y contraseña van por Better Auth en /api/auth/*.

function actorOf(c: Context<AppEnv>): Actor {
  const actor = c.get("actor");
  if (!actor) throw new AppError("unauthorized");
  return actor;
}

const json = <T extends Parameters<typeof zValidator>[1]>(schema: T) =>
  zValidator("json", schema, (r) => {
    if (!r.success) throw new AppError("invalid_input");
  });

const ctxOf = (c: Context<AppEnv>) => ({ env: c.env, ctx: c.executionCtx, actor: actorOf(c) });

export const cuentaRoutes = new Hono<AppEnv>()
  .get("/me", requireActor, async (c) => c.json(await getMe(c.env, actorOf(c))))
  .patch("/perfil", requireActor, json(updateProfileSchema), async (c) => {
    await cuenta.updateProfile(ctxOf(c), c.req.valid("json"));
    return c.body(null, 204);
  })
  .post("/subidas/avatar", requireActor, json(avatarUploadSchema), async (c) => c.json(await cuenta.signAvatarUpload(ctxOf(c), c.req.valid("json"))))
  .post("/cuenta/desactivar", requireActor, json(deactivateSchema), async (c) => {
    await cuenta.deactivateAccount(ctxOf(c), c.req.valid("json").password);
    return c.body(null, 204);
  });
