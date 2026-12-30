// Servicios del mapa (spec 02 "Contratos"). Guardan con data/ y después avisan al GroupRoom solo con {table, id, op}.
import type { ConnectInput, CreateLinkInput, CreateMemoryInput, UpdateEdgeInput, UpdateMemoryInput } from "@shared/schemas/mapa";
import * as mapa from "../data/mapa";
import type { Actor } from "../types";
import { notifyGroup, type WaitUntil } from "./realtime";

type Ctx = { env: Env; ctx: WaitUntil; actor: Actor };
type Table = "memories" | "memory_edges" | "memory_links";

function avisar({ env, ctx }: Ctx, groupId: string, table: Table, change: mapa.MapChange) {
  if (change) notifyGroup(env, ctx, groupId, { type: "change", table, ...change });
}

export async function createMemory(c: Ctx, groupId: string, input: CreateMemoryInput) {
  const id = await mapa.createMemory(c.env, c.actor, groupId, input);
  avisar(c, groupId, "memories", { id, op: "insert" });
  return id;
}

export async function updateMemory(c: Ctx, groupId: string, id: string, input: UpdateMemoryInput) {
  avisar(c, groupId, "memories", await mapa.updateMemory(c.env, c.actor, groupId, id, input));
}

export async function connectMemories(c: Ctx, groupId: string, input: ConnectInput) {
  const { id, change } = await mapa.connectMemories(c.env, c.actor, groupId, input);
  avisar(c, groupId, "memory_edges", change);
  return id;
}

export async function updateEdge(c: Ctx, groupId: string, id: string, input: UpdateEdgeInput) {
  avisar(c, groupId, "memory_edges", await mapa.updateEdge(c.env, c.actor, groupId, id, input));
}

export async function createLink(c: Ctx, groupId: string, memoryId: string, input: CreateLinkInput) {
  const { id, change } = await mapa.createLink(c.env, c.actor, groupId, memoryId, input);
  avisar(c, groupId, "memory_links", change);
  return id;
}

export async function updateLink(c: Ctx, groupId: string, id: string, deleted: boolean) {
  avisar(c, groupId, "memory_links", await mapa.updateLink(c.env, c.actor, groupId, id, deleted));
}
