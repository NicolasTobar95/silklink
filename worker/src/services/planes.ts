// Servicios de planes (spec 04 "Contratos"). Guardan con data/ y después avisan al GroupRoom solo con {table, id, op}.
import type { ConvertPlanInput, CreatePlanInput, UpdatePlanInput } from "@shared/schemas/planes";
import * as planes from "../data/planes";
import type { Actor } from "../types";
import { notifyGroup, type WaitUntil } from "./realtime";

type Ctx = { env: Env; ctx: WaitUntil; actor: Actor };

export async function createPlan(c: Ctx, groupId: string, input: CreatePlanInput) {
  const id = await planes.createPlan(c.env, c.actor, groupId, input);
  notifyGroup(c.env, c.ctx, groupId, { type: "change", table: "plans", id, op: "insert" });
  return id;
}

export async function updatePlan(c: Ctx, groupId: string, planId: string, input: UpdatePlanInput) {
  const change = await planes.updatePlan(c.env, c.actor, groupId, planId, input);
  if (change) notifyGroup(c.env, c.ctx, groupId, { type: "change", table: "plans", ...change });
}

/** El recuerdo nuevo aparece en el mapa de todos (AC-PN-04) y el plan queda como hecho */
export async function convertPlan(c: Ctx, groupId: string, planId: string, pos: ConvertPlanInput) {
  const memoryId = await planes.convertPlanToMemory(c.env, c.actor, groupId, planId, pos);
  notifyGroup(c.env, c.ctx, groupId, { type: "change", table: "memories", id: memoryId, op: "insert" });
  notifyGroup(c.env, c.ctx, groupId, { type: "change", table: "plans", id: planId, op: "update" });
  return memoryId;
}
