import { zValidator } from "@hono/zod-validator";
import { Hono, type Context } from "hono";
import { convertPlanSchema, createPlanSchema, updatePlanSchema } from "@shared/schemas/planes";
import { getPlan, listPlans } from "../data/planes";
import { AppError } from "../lib/errors";
import * as svc from "../services/planes";
import type { Actor, AppEnv } from "../types";

// Rutas de planes (spec 04 "Rutas HTTP"). Montadas bajo /api después de gruposRoutes, cuyo middleware de
// /g/:groupId/* ya exige sesión e integrante. Ninguna devuelve recordatorios ni outbox.

function actorOf(c: Context<AppEnv>): Actor {
  const actor = c.get("actor");
  if (!actor) throw new AppError("unauthorized");
  return actor;
}

const ctxOf = (c: Context<AppEnv>) => ({ env: c.env, ctx: c.executionCtx, actor: actorOf(c) });

const invalid = (result: { success: boolean }) => {
  if (!result.success) throw new AppError("invalid_input");
};

export const planesRoutes = new Hono<AppEnv>()
  .get("/g/:groupId/planes", async (c) => c.json({ plans: await listPlans(c.env, actorOf(c), c.req.param("groupId")) }))
  .get("/g/:groupId/planes/:planId", async (c) => c.json(await getPlan(c.env, actorOf(c), c.req.param("groupId"), c.req.param("planId"))))
  .post("/g/:groupId/planes", zValidator("json", createPlanSchema, invalid), async (c) => {
    const planId = await svc.createPlan(ctxOf(c), c.req.param("groupId"), c.req.valid("json"));
    return c.json({ planId }, 201);
  })
  .patch("/g/:groupId/planes/:planId", zValidator("json", updatePlanSchema, invalid), async (c) => {
    await svc.updatePlan(ctxOf(c), c.req.param("groupId"), c.req.param("planId"), c.req.valid("json"));
    return c.body(null, 204);
  })
  .post("/g/:groupId/planes/:planId/convertir", zValidator("json", convertPlanSchema, invalid), async (c) => {
    const memoryId = await svc.convertPlan(ctxOf(c), c.req.param("groupId"), c.req.param("planId"), c.req.valid("json"));
    return c.json({ memoryId }, 201);
  });
