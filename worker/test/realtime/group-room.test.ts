// Tiempo real del mapa (Fase 2, tarea 2.6; R-MR-21, R-MR-23, R-PL-18).
import { exports } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { call, crearUsuario, ORIGIN } from "../helpers";

function abrir(groupId: string, cookie: string) {
  return exports.default.fetch(new Request(`${ORIGIN}/ws/g/${groupId}`, { headers: { upgrade: "websocket", cookie, origin: ORIGIN } }));
}

function conectar(res: Response) {
  const ws = res.webSocket;
  if (!ws) throw new Error(`sin socket: ${res.status}`);
  ws.accept();
  const mensajes: Record<string, unknown>[] = [];
  ws.addEventListener("message", (e) => {
    mensajes.push(JSON.parse(String(e.data)) as Record<string, unknown>);
  });
  return { ws, mensajes, de: (type: string) => mensajes.filter((m) => m.type === type) };
}

// Sin esperas fijas: con la máquina cargada los mensajes tardan más (la prueba fallaba al azar, T-50)
const hasta = (assertion: () => void) => vi.waitFor(assertion, { timeout: 5_000, interval: 20 });

async function parejaConectada() {
  const id = crypto.randomUUID().slice(0, 8);
  const ana = await crearUsuario(`ana.rt.${id}@silklink.test`, "Ana");
  const beto = await crearUsuario(`beto.rt.${id}@silklink.test`, "Beto");
  const groupId = (await (await call("/api/grupos", { body: { name: "G", kind: "pareja" }, cookie: ana.cookie })).json<{ groupId: string }>()).groupId;
  const { code } = await (await call(`/api/g/${groupId}/invitaciones`, { body: {}, cookie: ana.cookie })).json<{ code: string }>();
  await call(`/api/invitaciones/${code}/aceptar`, { method: "POST", cookie: beto.cookie });
  const deAna = conectar(await abrir(groupId, ana.cookie));
  const deBeto = conectar(await abrir(groupId, beto.cookie));
  // Conectados los dos: a Ana ya le llegó la presencia con Beto
  await hasta(() => expect(JSON.stringify(deAna.de("presence").at(-1) ?? {})).toContain(beto.actor.userId));
  return { ana, beto, groupId, deAna, deBeto };
}

describe("GroupRoom del mapa", () => {
  it("crear un recuerdo por la API llega como change al otro integrante (R-MR-21)", async () => {
    const { ana, groupId, deAna, deBeto } = await parejaConectada();
    const res = await call(`/api/g/${groupId}/recuerdos`, {
      body: { title: "Picnic", body: "", happenedOn: "2024-02-14", happenedPrecision: "day", posX: 0, posY: 0 },
      cookie: ana.cookie,
    });
    const { id } = await res.json<{ id: string }>();
    await hasta(() => expect(deBeto.mensajes).toContainEqual({ type: "change", table: "memories", id, op: "insert" }));
    deAna.ws.close(1000);
    deBeto.ws.close(1000);
  });

  it("un tercero que no es integrante no puede conectarse", async () => {
    const { groupId, deAna, deBeto } = await parejaConectada();
    const ajeno = await crearUsuario(`ajeno.rt.${crypto.randomUUID().slice(0, 8)}@silklink.test`);
    expect((await abrir(groupId, ajeno.cookie)).status).toBe(403);
    deAna.ws.close(1000);
    deBeto.ws.close(1000);
  });

  it("reenvía drag y drop a los demás con su userId, y descarta el drag número 21 del mismo segundo", async () => {
    const { ana, deAna, deBeto } = await parejaConectada();
    for (let i = 1; i <= 21; i++) deAna.ws.send(JSON.stringify({ type: "drag", memoryId: "m1", x: i, y: 0 }));
    deAna.ws.send(JSON.stringify({ type: "drop", memoryId: "m1" }));
    // El drop sale después de los 21 drag: cuando llega, ya pasó todo lo anterior (el socket mantiene el orden)
    await hasta(() => expect(deBeto.de("drop")).toHaveLength(1));

    const drags = deBeto.de("drag");
    expect(drags).toHaveLength(20);
    expect(drags[0]).toEqual({ type: "drag", memoryId: "m1", x: 1, y: 0, userId: ana.actor.userId });
    expect(drags.some((d) => d.x === 21)).toBe(false);
    expect(deBeto.de("drop")).toEqual([{ type: "drop", memoryId: "m1", userId: ana.actor.userId }]);
    // A quien arrastra no le vuelve su propio arrastre
    expect(deAna.de("drag")).toHaveLength(0);
    deAna.ws.close(1000);
    deBeto.ws.close(1000);
  });

  it("ignora mensajes que no son drag ni drop, y no deja suplantar el userId", async () => {
    const { deAna, deBeto } = await parejaConectada();
    deAna.ws.send(JSON.stringify({ type: "change", table: "memories", id: "x", op: "delete" }));
    deAna.ws.send(JSON.stringify({ type: "drag", memoryId: "m1", x: 1, y: 1, userId: "otro" }));
    deAna.ws.send("no es json");
    deAna.ws.send(JSON.stringify({ type: "drop", memoryId: "testigo" }));
    await hasta(() => expect(deBeto.de("drop")).toHaveLength(1));
    expect(deBeto.de("change")).toHaveLength(0);
    expect(deBeto.de("drag")).toHaveLength(0);
    deAna.ws.close(1000);
    deBeto.ws.close(1000);
  });
});
