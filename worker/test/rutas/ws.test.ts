// Socket del grupo (spec 05 R-PL-18, AC-PL-07, DB-T02) y último grupo (R-CG-12).
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { call, crearUsuario, ORIGIN } from "../helpers";

function abrir(groupId: string, cookie: string, origin = ORIGIN) {
  return exports.default.fetch(new Request(`${ORIGIN}/ws/g/${groupId}`, { headers: { upgrade: "websocket", cookie, origin } }));
}

/** Acepta el socket del cliente y junta mensajes y el cierre */
function conectar(res: Response) {
  const ws = res.webSocket;
  if (!ws) throw new Error(`sin socket: ${res.status}`);
  ws.accept();
  const mensajes: unknown[] = [];
  ws.addEventListener("message", (e) => mensajes.push(JSON.parse(String(e.data))));
  const cerrado = new Promise<number>((resolve) => ws.addEventListener("close", (e) => resolve(e.code)));
  return { ws, mensajes, cerrado };
}

async function grupoConDos() {
  const id = crypto.randomUUID().slice(0, 8);
  const ana = await crearUsuario(`ana.${id}@silklink.test`, "Ana");
  const beto = await crearUsuario(`beto.${id}@silklink.test`, "Beto");
  const groupId = (await (await call("/api/grupos", { body: { name: "G", kind: "pareja" }, cookie: ana.cookie })).json<{ groupId: string }>()).groupId;
  const { code } = await (await call(`/api/g/${groupId}/invitaciones`, { body: {}, cookie: ana.cookie })).json<{ code: string }>();
  await call(`/api/invitaciones/${code}/aceptar`, { method: "POST", cookie: beto.cookie });
  return { ana, beto, groupId };
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("WebSocket del grupo (AC-PL-07)", () => {
  it("un no integrante recibe 403 y sin sesión 401", async () => {
    const { groupId } = await grupoConDos();
    const ajeno = await crearUsuario("ajeno.ws@silklink.test");
    expect((await abrir(groupId, ajeno.cookie)).status).toBe(403);
    expect((await abrir(groupId, "")).status).toBe(401);
  });

  it("un origen ajeno no puede abrirlo aunque traiga la cookie", async () => {
    const { ana, groupId } = await grupoConDos();
    expect((await abrir(groupId, ana.cookie, "https://malo.example")).status).toBe(403);
  });

  it("un integrante conecta y recibe la presencia", async () => {
    const { ana, groupId } = await grupoConDos();
    const res = await abrir(groupId, ana.cookie);
    expect(res.status).toBe(101);
    const s = conectar(res);
    await esperar(50);
    expect(s.mensajes).toContainEqual({ type: "presence", users: [{ userId: ana.actor.userId, displayName: "Ana", colorIndex: 0 }] });
    s.ws.close(1000);
  });

  it("al salir del grupo, su socket se cierra con 4403 en menos de 2 s y los demás reciben el cambio", async () => {
    const { ana, beto, groupId } = await grupoConDos();
    const deAna = conectar(await abrir(groupId, ana.cookie));
    const deBeto = conectar(await abrir(groupId, beto.cookie));
    await esperar(50);

    const inicio = Date.now();
    await call(`/api/g/${groupId}/salir`, { method: "POST", cookie: beto.cookie });
    expect(await deBeto.cerrado).toBe(4403);
    expect(Date.now() - inicio).toBeLessThan(2000);
    await esperar(50);
    expect(deAna.mensajes).toContainEqual({ type: "change", table: "group_members", id: beto.actor.userId, op: "update" });
    deAna.ws.close(1000);
  });
});

describe("PATCH /api/perfil (R-CG-12)", () => {
  it("guarda el último grupo solo si es integrante", async () => {
    const { ana, groupId } = await grupoConDos();
    const otro = await crearUsuario("otro.perfil@silklink.test");
    const ajeno = (await (await call("/api/grupos", { body: { name: "X", kind: "grupo" }, cookie: otro.cookie })).json<{ groupId: string }>()).groupId;

    expect((await call("/api/perfil", { method: "PATCH", body: { lastGroupId: groupId }, cookie: ana.cookie })).status).toBe(204);
    const prohibido = await call("/api/perfil", { method: "PATCH", body: { lastGroupId: ajeno }, cookie: ana.cookie });
    expect(prohibido.status).toBe(403);
    const fila = await env.DB.prepare("SELECT last_group_id FROM profiles WHERE id = ?1").bind(ana.actor.userId).first();
    expect(fila).toEqual({ last_group_id: groupId });
    expect((await call("/api/perfil", { method: "PATCH", body: { lastGroupId: "x" }, cookie: ana.cookie })).status).toBe(400);
    expect((await call("/api/perfil", { method: "PATCH", body: { lastGroupId: groupId, color: "rojo" }, cookie: ana.cookie })).status).toBe(400);
  });
});
