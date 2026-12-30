import { useSyncExternalStore } from "react";
import type { ClientMessage, DragMessage, PresenceUser } from "@shared/realtime";

// Estado efímero del socket del grupo (R-MR-23): quién está conectado y qué nodos arrastran los demás.
// Vive fuera de React para que 20 mensajes por segundo solo vuelvan a dibujar a quien los mira.

export type RemoteDrag = { userId: string; x: number; y: number };

/** Máximo de drag por segundo que acepta el DO (R-PL-18): uno cada 50 ms */
const DRAG_MS = 50;
/** Tras soltar, la posición remota se mantiene hasta que llega el mapa nuevo (o este tiempo) para que no salte */
const DROP_HOLD_MS = 3000;

export class GroupRealtime {
  private presence: PresenceUser[] = [];
  private drags = new Map<string, RemoteDrag>();
  private listeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private lastDrag = 0;
  private pending: ReturnType<typeof setTimeout> | undefined;
  private holds = new Map<string, ReturnType<typeof setTimeout>>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getPresence = () => this.presence;
  getDrags = () => this.drags;

  private emit() {
    for (const fn of this.listeners) fn();
  }

  /** Lo llama el hook del socket */
  attach(ws: WebSocket | null) {
    this.socket = ws;
    if (!ws) this.setPresence([]);
  }

  setPresence(users: PresenceUser[]) {
    this.presence = users;
    // Quien se fue ya no arrastra nada
    const ids = new Set(users.map((u) => u.userId));
    const next = new Map([...this.drags].filter(([, d]) => d.userId === "" || ids.has(d.userId)));
    if (next.size !== this.drags.size) this.drags = next;
    this.emit();
  }

  receive(msg: DragMessage) {
    const next = new Map(this.drags);
    clearTimeout(this.holds.get(msg.memoryId));
    if (msg.type === "drag") {
      next.set(msg.memoryId, { userId: msg.userId, x: msg.x, y: msg.y });
    } else {
      this.holds.set(
        msg.memoryId,
        setTimeout(() => this.release(msg.memoryId), DROP_HOLD_MS),
      );
      const d = next.get(msg.memoryId);
      // Sigue en la última posición, pero ya sin borde de "arrastrando"
      if (d) next.set(msg.memoryId, { ...d, userId: "" });
    }
    this.drags = next;
    this.emit();
  }

  /** El mapa nuevo ya trae la posición guardada: se sueltan las que ya terminaron */
  releaseDropped() {
    let changed = false;
    const next = new Map(this.drags);
    for (const [id, d] of next) {
      if (d.userId === "") {
        next.delete(id);
        clearTimeout(this.holds.get(id));
        changed = true;
      }
    }
    if (changed) {
      this.drags = next;
      this.emit();
    }
  }

  private release(memoryId: string) {
    if (this.drags.get(memoryId)?.userId !== "") return;
    const next = new Map(this.drags);
    next.delete(memoryId);
    this.drags = next;
    this.emit();
  }

  private send(msg: ClientMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(msg));
  }

  /** Limitado a 20/s; el último punto siempre sale */
  sendDrag(memoryId: string, x: number, y: number) {
    clearTimeout(this.pending);
    const wait = this.lastDrag + DRAG_MS - Date.now();
    const go = () => {
      this.lastDrag = Date.now();
      this.send({ type: "drag", memoryId, x: Math.round(x), y: Math.round(y) });
    };
    if (wait <= 0) go();
    else this.pending = setTimeout(go, wait);
  }

  sendDrop(memoryId: string) {
    clearTimeout(this.pending);
    this.send({ type: "drop", memoryId });
  }

  dispose() {
    clearTimeout(this.pending);
    for (const t of this.holds.values()) clearTimeout(t);
    this.listeners.clear();
  }
}

export const usePresence = (rt: GroupRealtime) => useSyncExternalStore(rt.subscribe, rt.getPresence);
export const useRemoteDrags = (rt: GroupRealtime) => useSyncExternalStore(rt.subscribe, rt.getDrags);
