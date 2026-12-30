// Servicios del catálogo (spec 03 "Contratos"). Guardan con data/ y después avisan al GroupRoom.
import type { ImportResponse, SearchResponse } from "@shared/api";
import type { AddGroupItemInput, ImportInput, ManualItemInput, SearchQuery, UpdateGroupItemInput } from "@shared/schemas/catalogo";
import * as catalogo from "../data/catalogo";
import * as etiquetas from "../data/etiquetas";
import { hitRateLimit } from "../data/limites";
import * as tokens from "../data/tokens";
import { cachedSearch, prepararExterno } from "../lib/externo";
import { fetchIgdbItem, searchIgdb, TOKEN_NAME, type TokenStore } from "../lib/igdb";
import { fetchTmdbItem, searchTmdb } from "../lib/tmdb";
import type { Actor } from "../types";
import { notifyGroup, type WaitUntil } from "./realtime";

type Ctx = { env: Env; ctx: WaitUntil; actor: Actor };

export const createManualItem = ({ env, actor }: Ctx, input: ManualItemInput) => catalogo.createManualItem(env, actor, input);

/** Búsquedas por persona y minuto (T-04) */
const SEARCH_LIMIT = 30;

const igdbTokens = ({ env, actor }: Ctx): TokenStore => ({
  get: () => tokens.getServiceToken(env, actor, TOKEN_NAME),
  save: (value, expiresAt) => tokens.saveServiceToken(env, actor, TOKEN_NAME, value, expiresAt),
});

/** GET /api/catalogo/buscar (R-CA-01..03): el límite va antes de la caché, así una búsqueda repetida también cuenta */
export async function search(c: Ctx, { tipo, q }: SearchQuery): Promise<SearchResponse> {
  await hitRateLimit(c.env, c.actor, SEARCH_LIMIT);
  await prepararExterno(c.env);
  return cachedSearch(c.ctx, tipo, q, () => (tipo === "game" ? searchIgdb(c.env, igdbTokens(c), q) : searchTmdb(c.env, tipo, q)));
}

/** POST /api/catalogo/importar (R-CA-04, R-CA-05): sin llamar a la API si se importó hace menos de 30 días */
export async function importItem(c: Ctx, { source, externalId, mediaType }: ImportInput): Promise<ImportResponse> {
  const fresh = await catalogo.findFreshImport(c.env, c.actor, source, catalogo.externalKey(source, mediaType, externalId));
  if (fresh) return fresh;
  await prepararExterno(c.env);
  const item =
    mediaType === "game" ? await fetchIgdbItem(c.env, igdbTokens(c), externalId) : await fetchTmdbItem(c.env, mediaType, externalId);
  return catalogo.upsertImportedItem(c.env, c.actor, item);
}

function avisar({ env, ctx }: Ctx, groupId: string, change: catalogo.GroupItemChange) {
  if (change) notifyGroup(env, ctx, groupId, { type: "change", table: "group_items", ...change });
}

export async function addGroupItem(c: Ctx, groupId: string, input: AddGroupItemInput) {
  const { id, change } = await catalogo.addGroupItem(c.env, c.actor, groupId, input);
  avisar(c, groupId, change);
  return id;
}

export async function updateGroupItem(c: Ctx, groupId: string, groupItemId: string, input: UpdateGroupItemInput) {
  avisar(c, groupId, await catalogo.updateGroupItem(c.env, c.actor, groupId, groupItemId, input));
}

/**
 * Etiquetas del grupo (R-CA-31..33): el socket solo lleva {table, id, op}. Se avisa como cambio del item
 * (`group_items`) para que la SPA vuelva a pedir solo ese item y no la lista entera (T-100).
 */
export async function addTag(c: Ctx, groupId: string, groupItemId: string, label: string) {
  const { id, created } = await etiquetas.addTag(c.env, c.actor, groupId, groupItemId, label);
  if (created) notifyGroup(c.env, c.ctx, groupId, { type: "change", table: "group_items", id: groupItemId, op: "update" });
  return id;
}

export async function removeTag(c: Ctx, groupId: string, tagId: string) {
  const groupItemId = await etiquetas.removeTag(c.env, c.actor, groupId, tagId);
  if (groupItemId) notifyGroup(c.env, c.ctx, groupId, { type: "change", table: "group_items", id: groupItemId, op: "update" });
}
