import { DurableObject } from "cloudflare:workers";
import { clientMessageSchema, socketMemberSchema, type ServerEvent, type ServerMessage, type SocketMember } from "@shared/realtime";

// Tiempo real por grupo (spec 05 R-PL-18, patrones §7.3). Un DO por grupo; sockets con hibernación.
// Solo lo alcanza el Worker DESPUÉS de validar sesión y pertenencia (routes/ws.ts).
// Del cliente solo se aceptan drag (máx. 20 por segundo por socket) y drop del mapa, que se reenvían a los demás.
/** Solo lo manda routes/ws.ts, pero se valida igual: un encabezado roto responde 400 y no rompe el DO */
function leerIntegrante(raw: string | null): SocketMember | null {
  if (!raw) return null;
  try {
    return socketMemberSchema.safeParse(JSON.parse(raw)).data ?? null;
  } catch {
    return null;
  }
}

export class GroupRoom extends DurableObject<Env> {
  /** Ventana de un segundo por socket. Se pierde al hibernar: está bien, solo limita ráfagas */
  private drags = new Map<WebSocket, { start: number; n: number }>();

  override async fetch(req: Request): Promise<Response> {
    const raw = req.headers.get("x-silklink-member");
    const meta = leerIntegrante(raw);
    if (!meta || req.headers.get("upgrade") !== "websocket") return new Response(null, { status: 400 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [meta.userId]); // etiqueta = userId, para kick()
    server.serializeAttachment(meta);
    this.broadcastPresence();
    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== "string" || raw.length > 512) return;
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    // Cualquier otro mensaje se ignora (R-PL-18)
    const msg = clientMessageSchema.safeParse(data);
    if (!msg.success) return;
    if (msg.data.type === "drag" && !this.allowDrag(ws)) return;
    const { userId } = ws.deserializeAttachment() as SocketMember;
    this.broadcast({ ...msg.data, userId }, ws);
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    // Cerrar el lado del servidor también; 1005/1006 no se pueden reenviar
    ws.close(code === 1005 || code === 1006 ? 1000 : code);
    this.drags.delete(ws);
    this.broadcastPresence(ws);
  }

  async notify(event: ServerEvent): Promise<void> {
    this.broadcast(event);
  }

  /** Cierra los sockets de quien perdió el acceso (R-CG-25). Sin userId, los de todos (grupo archivado). */
  async kick(userId?: string): Promise<void> {
    for (const ws of this.ctx.getWebSockets(userId)) {
      // Aviso antes del cierre: si un proxy pierde el cierre (el de Vite en desarrollo), el cliente igual
      // vuelve a pedir el grupo, recibe 403 y sale (AC-CG-08). Es solo {table, id, op}, sin datos.
      const { userId: id } = ws.deserializeAttachment() as SocketMember;
      try {
        ws.send(JSON.stringify({ type: "change", table: "group_members", id, op: "update" } satisfies ServerEvent));
      } catch {
        // ya se estaba cerrando
      }
      ws.close(4403, "not_member");
    }
    if (userId) this.broadcastPresence();
  }

  private broadcast(msg: ServerMessage, except?: WebSocket) {
    const data = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try {
        ws.send(data);
      } catch {
        // socket cerrándose: lo limpia webSocketClose
      }
    }
  }

  private allowDrag(ws: WebSocket): boolean {
    const now = Date.now();
    const w = this.drags.get(ws) ?? { start: now, n: 0 };
    if (now - w.start >= 1000) {
      w.start = now;
      w.n = 0;
    }
    w.n += 1;
    this.drags.set(ws, w);
    return w.n <= 20;
  }

  /** Quiénes están conectados, una vez por persona */
  private broadcastPresence(closing?: WebSocket) {
    const users = new Map<string, SocketMember>();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === closing) continue;
      const m = ws.deserializeAttachment() as SocketMember;
      users.set(m.userId, m);
    }
    this.broadcast({ type: "presence", users: [...users.values()] }, closing);
  }
}
