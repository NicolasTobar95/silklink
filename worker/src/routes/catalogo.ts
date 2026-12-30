import { zValidator } from "@hono/zod-validator";
import { Hono, type Context } from "hono";
import { z } from "zod";
import {
  addGroupItemSchema,
  groupItemsQuerySchema,
  importSchema,
  libraryDeleteSchema,
  libraryItemSchema,
  libraryQuerySchema,
  manualItemSchema,
  rateSchema,
  searchQuerySchema,
  seasonParamSchema,
  seasonRateSchema,
  tagDeleteSchema,
  tagSchema,
  updateGroupItemSchema,
} from "@shared/schemas/catalogo";
import * as biblioteca from "../data/biblioteca";
import { groupItemsWithRatings } from "../data/catalogo";
import { AppError } from "../lib/errors";
import { requireActor } from "../middleware/session";
import * as svc from "../services/catalogo";
import * as notas from "../services/notas";
import type { Actor, AppEnv } from "../types";

// Rutas del catálogo (spec 03 "Rutas HTTP"): búsqueda e importación, alta manual, ficha, notas, biblioteca y lista del grupo.
// Notas, biblioteca y ficha solo devuelven lo del actor (DB-T05).

function actorOf(c: Context<AppEnv>): Actor {
  const actor = c.get("actor");
  if (!actor) throw new AppError("unauthorized");
  return actor;
}

const ctxOf = (c: Context<AppEnv>) => ({ env: c.env, ctx: c.executionCtx, actor: actorOf(c) });

const invalid = (result: { success: boolean }) => {
  if (!result.success) throw new AppError("invalid_input");
};

const itemParam = z.object({ id: z.uuid() });
const tagItemParam = z.object({ groupId: z.uuid(), groupItemId: z.uuid() });
const tagParam = z.object({ groupId: z.uuid(), tagId: z.uuid() });

export const catalogoRoutes = new Hono<AppEnv>()
  // buscar va antes de /catalogo/:id para que no se lea como un id
  .get("/catalogo/buscar", requireActor, zValidator("query", searchQuerySchema, invalid), async (c) =>
    c.json(await svc.search(ctxOf(c), c.req.valid("query"))),
  )
  .post("/catalogo/importar", requireActor, zValidator("json", importSchema, invalid), async (c) =>
    c.json(await svc.importItem(ctxOf(c), c.req.valid("json"))),
  )
  .post("/catalogo/manual", requireActor, zValidator("json", manualItemSchema, invalid), async (c) => {
    const catalogItemId = await svc.createManualItem(ctxOf(c), c.req.valid("json"));
    return c.json({ catalogItemId }, 201);
  })
  .get("/catalogo/:id", requireActor, zValidator("param", itemParam, invalid), async (c) =>
    c.json(await biblioteca.itemDetail(c.env, actorOf(c), c.req.valid("param").id)),
  )

  // Notas (R-CA-19..22): una por persona e item
  .put("/notas/:id", requireActor, zValidator("param", itemParam, invalid), zValidator("json", rateSchema, invalid), async (c) => {
    await notas.rateItem(ctxOf(c), c.req.valid("param").id, c.req.valid("json"));
    return c.body(null, 204);
  })
  // Notas por temporada de series y anime (R-CA-28..30)
  .put("/notas/:id/temporadas/:season", requireActor, zValidator("param", seasonParamSchema, invalid), zValidator("json", seasonRateSchema, invalid), async (c) => {
    const { id, season } = c.req.valid("param");
    await notas.rateSeason(ctxOf(c), id, season, c.req.valid("json").rating);
    return c.body(null, 204);
  })
  .delete("/notas/:id/temporadas/:season", requireActor, zValidator("param", seasonParamSchema, invalid), async (c) => {
    const { id, season } = c.req.valid("param");
    await notas.unrateSeason(ctxOf(c), id, season);
    return c.body(null, 204);
  })
  .delete("/notas/:id", requireActor, zValidator("param", itemParam, invalid), async (c) => {
    await notas.unrateItem(ctxOf(c), c.req.valid("param").id);
    return c.body(null, 204);
  })

  // Biblioteca personal (R-CA-11..13)
  .get("/biblioteca", requireActor, zValidator("query", libraryQuerySchema, invalid), async (c) =>
    c.json(await biblioteca.listLibrary(c.env, actorOf(c), c.req.valid("query"))),
  )
  .put("/biblioteca/:id", requireActor, zValidator("param", itemParam, invalid), zValidator("json", libraryItemSchema, invalid), async (c) => {
    await biblioteca.saveLibraryItem(c.env, actorOf(c), c.req.valid("param").id, c.req.valid("json"));
    return c.body(null, 204);
  })
  .patch("/biblioteca/:id", requireActor, zValidator("param", itemParam, invalid), zValidator("json", libraryDeleteSchema, invalid), async (c) => {
    await biblioteca.setLibraryDeleted(c.env, actorOf(c), c.req.valid("param").id, c.req.valid("json").deleted);
    return c.body(null, 204);
  })

  // /g/:groupId/*: el middleware de gruposRoutes (montado antes) ya exige sesión e integrante (DB-T09)
  .get("/g/:groupId/catalogo", zValidator("query", groupItemsQuerySchema, invalid), async (c) => {
    const { tipo, groupItemId } = c.req.valid("query");
    return c.json(await groupItemsWithRatings(c.env, actorOf(c), c.req.param("groupId"), { mediaType: tipo, groupItemId }));
  })
  .post("/g/:groupId/catalogo", zValidator("json", addGroupItemSchema, invalid), async (c) => {
    const groupItemId = await svc.addGroupItem(ctxOf(c), c.req.param("groupId"), c.req.valid("json"));
    return c.json({ groupItemId }, 201);
  })
  .patch("/g/:groupId/catalogo/:groupItemId", zValidator("json", updateGroupItemSchema, invalid), async (c) => {
    await svc.updateGroupItem(ctxOf(c), c.req.param("groupId"), c.req.param("groupItemId"), c.req.valid("json"));
    return c.body(null, 204);
  })

  // Etiquetas del grupo (R-CA-31..33)
  .post("/g/:groupId/catalogo/:groupItemId/etiquetas", zValidator("param", tagItemParam, invalid), zValidator("json", tagSchema, invalid), async (c) => {
    const { groupId, groupItemId } = c.req.valid("param");
    const id = await svc.addTag(ctxOf(c), groupId, groupItemId, c.req.valid("json").label);
    return c.json({ id }, 201);
  })
  .patch("/g/:groupId/etiquetas/:tagId", zValidator("param", tagParam, invalid), zValidator("json", tagDeleteSchema, invalid), async (c) => {
    const { groupId, tagId } = c.req.valid("param");
    await svc.removeTag(ctxOf(c), groupId, tagId);
    return c.body(null, 204);
  });
