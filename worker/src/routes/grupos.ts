import { zValidator } from "@hono/zod-validator";
import { Hono, type Context, type MiddlewareHandler } from "hono";
import { createGroupSchema, createInviteSchema, renameGroupSchema } from "@shared/schemas/grupos";
import { getGroup } from "../data/grupos";
import { invitePreview, listActiveInvites } from "../data/invites";
import { checkMember } from "../data/members";
import { AppError } from "../lib/errors";
import { requireActor } from "../middleware/session";
import * as svc from "../services/grupos";
import type { Actor, AppEnv } from "../types";

// Rutas de grupos e invitaciones (spec 01 "Rutas HTTP"). Finas: validan y delegan.

function actorOf(c: Context<AppEnv>): Actor {
  const actor = c.get("actor");
  if (!actor) throw new AppError("unauthorized");
  return actor;
}

const ctxOf = (c: Context<AppEnv>) => ({ env: c.env, ctx: c.executionCtx, actor: actorOf(c) });

// Antes que cualquier validador: un ajeno recibe 403, nunca 400 (DB-T09, patrones §6.3)
const memberOf: MiddlewareHandler<AppEnv> = async (c, next) => {
  await checkMember(c.env, actorOf(c), c.req.param("groupId") ?? "");
  await next();
};

// Errores de Zod como { error: "invalid_input" } (R-PL-23)
const json = <T extends Parameters<typeof zValidator>[1]>(schema: T) =>
  zValidator("json", schema, (result) => {
    if (!result.success) throw new AppError("invalid_input");
  });

export const gruposRoutes = new Hono<AppEnv>()
  .post("/grupos", requireActor, json(createGroupSchema), async (c) => {
    const groupId = await svc.createGroup(ctxOf(c), c.req.valid("json"));
    return c.json({ groupId }, 201);
  })

  // Vista previa sin sesión obligatoria (R-CG-17)
  .get("/invitaciones/:code", async (c) => c.json(await invitePreview(c.env, c.get("actor"), c.req.param("code"))))
  .post("/invitaciones/:code/aceptar", requireActor, async (c) => {
    const groupId = await svc.acceptInvite(ctxOf(c), c.req.param("code"));
    return c.json({ groupId });
  })

  .use("/g/:groupId", requireActor, memberOf)
  .use("/g/:groupId/*", requireActor, memberOf)
  .get("/g/:groupId", async (c) => c.json(await getGroup(c.env, actorOf(c), c.req.param("groupId"))))
  .patch("/g/:groupId", json(renameGroupSchema), async (c) => {
    await svc.renameGroup(ctxOf(c), c.req.param("groupId"), c.req.valid("json").name);
    return c.body(null, 204);
  })
  .get("/g/:groupId/invitaciones", async (c) => {
    const invites = await listActiveInvites(c.env, actorOf(c), c.req.param("groupId"));
    return c.json({ invites: invites.map((i) => ({ ...i, url: `${c.env.APP_URL}/invitar/${i.code}` })) });
  })
  .post("/g/:groupId/invitaciones", json(createInviteSchema), async (c) => {
    return c.json(await svc.createInvite(ctxOf(c), c.req.param("groupId"), c.req.valid("json")), 201);
  })
  .post("/g/:groupId/invitaciones/:id/revocar", async (c) => {
    await svc.revokeInvite(ctxOf(c), c.req.param("groupId"), c.req.param("id"));
    return c.body(null, 204);
  })
  .post("/g/:groupId/salir", async (c) => {
    await svc.leaveGroup(ctxOf(c), c.req.param("groupId"));
    return c.body(null, 204);
  })
  .post("/g/:groupId/integrantes/:userId/quitar", async (c) => {
    await svc.removeMember(ctxOf(c), c.req.param("groupId"), c.req.param("userId"));
    return c.body(null, 204);
  })
  .post("/g/:groupId/archivar", async (c) => {
    await svc.archiveGroup(ctxOf(c), c.req.param("groupId"));
    return c.body(null, 204);
  });
