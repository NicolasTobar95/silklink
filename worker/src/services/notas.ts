// Servicios de notas (spec 03 "Contratos"). Guardan con data/ y después avisan rating_changed a los grupos
// cuya lista contiene el item. La señal nunca lleva la nota: cada cliente la vuelve a pedir (T-07).
import * as notas from "../data/notas";
import type { Actor } from "../types";
import { notifyGroup, type WaitUntil } from "./realtime";

type Ctx = { env: Env; ctx: WaitUntil; actor: Actor };

function avisar({ env, ctx }: Ctx, groupIds: string[], catalogItemId: string) {
  for (const groupId of groupIds) notifyGroup(env, ctx, groupId, { type: "signal", kind: "rating_changed", catalogItemId });
}

export async function rateItem(c: Ctx, catalogItemId: string, value: notas.RateValue) {
  avisar(c, await notas.rateItem(c.env, c.actor, catalogItemId, value), catalogItemId);
}

export async function rateSeason(c: Ctx, catalogItemId: string, season: number, rating: number) {
  avisar(c, await notas.rateSeason(c.env, c.actor, catalogItemId, season, rating), catalogItemId);
}

export async function unrateSeason(c: Ctx, catalogItemId: string, season: number) {
  avisar(c, await notas.unrateSeason(c.env, c.actor, catalogItemId, season), catalogItemId);
}

export async function unrateItem(c: Ctx, catalogItemId: string) {
  avisar(c, await notas.unrateItem(c.env, c.actor, catalogItemId), catalogItemId);
}
