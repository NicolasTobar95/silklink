// Servicios de grupos (spec 01 "Contratos"). Guardan con data/ y después avisan al GroupRoom.
import type { CreateGroupInput, CreateInviteInput } from "@shared/schemas/grupos";
import * as grupos from "../data/grupos";
import * as invites from "../data/invites";
import * as members from "../data/members";
import type { Actor } from "../types";
import { kickFromGroup, notifyGroup, type WaitUntil } from "./realtime";

type Ctx = { env: Env; ctx: WaitUntil; actor: Actor };

export const createGroup = ({ env, actor }: Ctx, input: CreateGroupInput) => grupos.createGroup(env, actor, input);

export async function renameGroup({ env, ctx, actor }: Ctx, groupId: string, name: string) {
  await grupos.renameGroup(env, actor, groupId, name);
  notifyGroup(env, ctx, groupId, { type: "change", table: "groups", id: groupId, op: "update" });
}

export async function createInvite({ env, actor }: Ctx, groupId: string, input: CreateInviteInput) {
  const code = await invites.createInvite(env, actor, groupId, input);
  return { code, url: `${env.APP_URL}/invitar/${code}` };
}

export async function revokeInvite({ env, ctx, actor }: Ctx, groupId: string, inviteId: string) {
  await invites.revokeInvite(env, actor, groupId, inviteId);
  notifyGroup(env, ctx, groupId, { type: "change", table: "group_invites", id: inviteId, op: "update" });
}

export async function acceptInvite({ env, ctx, actor }: Ctx, code: string) {
  const groupId = await invites.redeemInvite(env, actor, code);
  notifyGroup(env, ctx, groupId, { type: "change", table: "group_members", id: actor.userId, op: "insert" });
  return groupId;
}

/** R-CG-23, R-CG-25: pierde el acceso de inmediato y se cierran sus sockets */
export async function leaveGroup({ env, ctx, actor }: Ctx, groupId: string) {
  await members.leaveGroup(env, actor, groupId);
  kickFromGroup(env, ctx, groupId, actor.userId);
  notifyGroup(env, ctx, groupId, { type: "change", table: "group_members", id: actor.userId, op: "update" });
}

export async function removeMember({ env, ctx, actor }: Ctx, groupId: string, userId: string) {
  await members.removeMember(env, actor, groupId, userId);
  kickFromGroup(env, ctx, groupId, userId);
  notifyGroup(env, ctx, groupId, { type: "change", table: "group_members", id: userId, op: "update" });
}

export async function archiveGroup({ env, ctx, actor }: Ctx, groupId: string) {
  await grupos.archiveGroup(env, actor, groupId);
  kickFromGroup(env, ctx, groupId);
}
