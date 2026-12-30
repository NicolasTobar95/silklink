import { zValidator } from "@hono/zod-validator";
import { Hono, type Context } from "hono";
import { activityQuerySchema } from "@shared/schemas/actividad";
import { coverUploadSchema } from "@shared/schemas/catalogo";
import {
  connectSchema,
  trashQuerySchema,
  createLinkSchema,
  createMemorySchema,
  photoUploadSchema,
  registerPhotosSchema,
  signPhotosSchema,
  updateEdgeSchema,
  updateLinkSchema,
  updateMemorySchema,
  updatePhotoSchema,
} from "@shared/schemas/mapa";
import { AppError } from "../lib/errors";
import { getActivity } from "../data/actividad";
import { getMapJson } from "../data/mapa";
import { getTrash } from "../data/papelera";
import { requireActor } from "../middleware/session";
import * as fotos from "../services/fotos";
import * as svc from "../services/mapa";
import type { Actor, AppEnv } from "../types";

// Rutas del mapa (spec 02 "Rutas HTTP"). Montadas bajo /api después de gruposRoutes, cuyo
// middleware de /g/:groupId/* ya exige sesión e integrante antes de cualquier validador (DB-T09).
// Las rutas de fotos sin /g/:groupId en la ruta (subidas y firmar) exigen sesión aquí y el integrante en data/.

const mapJson = (c: Context<AppEnv>, body: string) => c.body(body, 200, { "content-type": "application/json; charset=UTF-8" });

function actorOf(c: Context<AppEnv>): Actor {
  const actor = c.get("actor");
  if (!actor) throw new AppError("unauthorized");
  return actor;
}

const ctxOf = (c: Context<AppEnv>) => ({ env: c.env, ctx: c.executionCtx, actor: actorOf(c) });

const invalid = (result: { success: boolean }) => {
  if (!result.success) throw new AppError("invalid_input");
};

export const mapaRoutes = new Hono<AppEnv>()
  // El JSON del mapa ya viene armado desde la base (T-50): se devuelve tal cual, con el tipo MapResponse
  .get("/g/:groupId/mapa", async (c) => mapJson(c, await getMapJson(c.env, actorOf(c), c.req.param("groupId"))))
  .get("/g/:groupId/papelera", zValidator("query", trashQuerySchema, invalid), async (c) =>
    c.json(await getTrash(c.env, actorOf(c), c.req.param("groupId"), c.req.valid("query").tipo ?? null)),
  )
  .get("/g/:groupId/actividad", zValidator("query", activityQuerySchema, invalid), async (c) =>
    c.json(await getActivity(c.env, actorOf(c), c.req.param("groupId"), c.req.valid("query"))),
  )
  .get("/g/:groupId/recuerdos/:id", async (c) => mapJson(c, await getMapJson(c.env, actorOf(c), c.req.param("groupId"), c.req.param("id"))))
  .post("/g/:groupId/recuerdos", zValidator("json", createMemorySchema, invalid), async (c) => {
    const id = await svc.createMemory(ctxOf(c), c.req.param("groupId"), c.req.valid("json"));
    return c.json({ id }, 201);
  })
  .patch("/g/:groupId/recuerdos/:id", zValidator("json", updateMemorySchema, invalid), async (c) => {
    await svc.updateMemory(ctxOf(c), c.req.param("groupId"), c.req.param("id"), c.req.valid("json"));
    return c.body(null, 204);
  })
  .post("/g/:groupId/conexiones", zValidator("json", connectSchema, invalid), async (c) => {
    const id = await svc.connectMemories(ctxOf(c), c.req.param("groupId"), c.req.valid("json"));
    return c.json({ id }, 201);
  })
  .patch("/g/:groupId/conexiones/:id", zValidator("json", updateEdgeSchema, invalid), async (c) => {
    await svc.updateEdge(ctxOf(c), c.req.param("groupId"), c.req.param("id"), c.req.valid("json"));
    return c.body(null, 204);
  })
  .post("/g/:groupId/recuerdos/:id/vinculos", zValidator("json", createLinkSchema, invalid), async (c) => {
    const id = await svc.createLink(ctxOf(c), c.req.param("groupId"), c.req.param("id"), c.req.valid("json"));
    return c.json({ id }, 201);
  })
  .patch("/g/:groupId/vinculos/:id", zValidator("json", updateLinkSchema, invalid), async (c) => {
    await svc.updateLink(ctxOf(c), c.req.param("groupId"), c.req.param("id"), c.req.valid("json").deleted);
    return c.body(null, 204);
  })
  // Fotos (R-MR-13..18, AC-MR-08)
  .post("/subidas/fotos", requireActor, zValidator("json", photoUploadSchema, invalid), async (c) => c.json(await fotos.signPhotoUpload(ctxOf(c), c.req.valid("json"))))
  .post("/g/:groupId/fotos", zValidator("json", registerPhotosSchema, invalid), async (c) => {
    await fotos.registerPhotos(ctxOf(c), c.req.param("groupId"), c.req.valid("json"));
    return c.body(null, 204);
  })
  .patch("/g/:groupId/fotos/:id", zValidator("json", updatePhotoSchema, invalid), async (c) => {
    await fotos.updatePhoto(ctxOf(c), c.req.param("groupId"), c.req.param("id"), c.req.valid("json"));
    return c.body(null, 204);
  })
  .post("/fotos/firmar", requireActor, zValidator("json", signPhotosSchema, invalid), async (c) => c.json(await fotos.signPhotos(ctxOf(c), c.req.valid("json"))))
  // Portada propia del catálogo (alta manual, tarea 2.8)
  .post("/subidas/portada", requireActor, zValidator("json", coverUploadSchema, invalid), async (c) => c.json(await fotos.signCoverUpload(ctxOf(c), c.req.valid("json"))));
