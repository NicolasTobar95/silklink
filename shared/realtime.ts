// Mensajes del socket de GroupRoom (spec 05 R-PL-18). Solo {table, id, op}: nunca datos (AGENTS.md §4).
import { z } from "zod";

export type ChangeOp = "insert" | "update" | "delete";
export type ChangeEvent = { type: "change"; table: string; id: string; op: ChangeOp };
/** Una nota cambió (R-CA-25). Nunca lleva la nota: el cliente la vuelve a pedir por la API (T-07). */
export type SignalEvent = { type: "signal"; kind: "rating_changed"; catalogItemId: string };
export type ServerEvent = ChangeEvent | SignalEvent;

/** Lo que el Worker adjunta a cada socket tras validar la pertenencia */
export const socketMemberSchema = z.object({ userId: z.string().min(1), displayName: z.string(), colorIndex: z.number().int() });
export type SocketMember = z.infer<typeof socketMemberSchema>;

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("change"), table: z.string(), id: z.string(), op: z.enum(["insert", "update", "delete"]) }),
  z.object({ type: z.literal("signal"), kind: z.literal("rating_changed"), catalogItemId: z.string() }),
  z.object({
    type: z.literal("presence"),
    users: z.array(z.object({ userId: z.string(), displayName: z.string(), colorIndex: z.number() })),
  }),
  z.object({ type: z.literal("drag"), userId: z.string(), memoryId: z.string(), x: z.number(), y: z.number() }),
  z.object({ type: z.literal("drop"), userId: z.string(), memoryId: z.string() }),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;
export type PresenceUser = SocketMember;
export type DragMessage = Extract<ServerMessage, { type: "drag" | "drop" }>;

/** Lo único que el cliente puede mandar: arrastre en vivo de un nodo del mapa (R-PL-18). Lo demás se ignora. */
const posicion = z.number().finite().min(-1_000_000).max(1_000_000);
export const clientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("drag"), memoryId: z.string().min(1).max(64), x: posicion, y: posicion }).strict(),
  z.object({ type: z.literal("drop"), memoryId: z.string().min(1).max(64) }).strict(),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;
