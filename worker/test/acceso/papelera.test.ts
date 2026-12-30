// Papelera del grupo (Fase 2, tarea 2.9): R-MR-26, R-MR-09, AC-MR-05.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { TrashResponse } from "@shared/api";
import { call, crearGrupo, crearUsuario } from "../helpers";

const patch = (path: string, body: unknown, cookie: string) => call(path, { method: "PATCH", body, cookie });

async function recuerdo(g: string, cookie: string, title: string) {
  const body = { title, happenedOn: "2024-02-10", happenedPrecision: "day", posX: 0, posY: 0 };
  return (await (await call(`/api/g/${g}/recuerdos`, { body, cookie })).json<{ id: string }>()).id;
}

const papelera = async (g: string, cookie: string, tipo?: string) => {
  const res = await call(`/api/g/${g}/papelera${tipo ? `?tipo=${tipo}` : ""}`, { cookie });
  expect(res.status, await res.clone().text()).toBe(200);
  return (await res.json<TrashResponse>()).items;
};

async function escenario(tag: string) {
  const ana = await crearUsuario(`ana.pp${tag}@silklink.test`, "Ana");
  const g = await crearGrupo(ana.actor);
  const a = await recuerdo(g, ana.cookie, "Asado");
  const b = await recuerdo(g, ana.cookie, "Playa");
  const edge = (await (await call(`/api/g/${g}/conexiones`, { body: { a, b }, cookie: ana.cookie })).json<{ id: string }>()).id;
  const { catalogItemId } = await (await call("/api/catalogo/manual", { body: { mediaType: "movie", title: "Oppenheimer" }, cookie: ana.cookie })).json<{ catalogItemId: string }>();
  const item = (await (await call(`/api/g/${g}/catalogo`, { body: { catalogItemId }, cookie: ana.cookie })).json<{ groupItemId: string }>()).groupItemId;
  return { ana, g, a, b, edge, item };
}

describe("papelera (R-MR-26)", () => {
  it("lista lo borrado con quién lo borró, lo más reciente primero, y filtra por tipo", async () => {
    const { ana, g, a, edge, item } = await escenario("1");
    expect(await papelera(g, ana.cookie)).toEqual([]);
    expect((await patch(`/api/g/${g}/conexiones/${edge}`, { deleted: true }, ana.cookie)).status).toBe(204);
    expect((await patch(`/api/g/${g}/catalogo/${item}`, { deleted: true }, ana.cookie)).status).toBe(204);
    expect((await patch(`/api/g/${g}/recuerdos/${a}`, { deleted: true }, ana.cookie)).status).toBe(204);

    const todo = await papelera(g, ana.cookie);
    expect(todo.map((t) => t.type).sort()).toEqual(["edge", "item", "memory"]);
    expect(todo.every((t, i) => i === 0 || (todo[i - 1]?.deletedAt ?? 0) >= t.deletedAt)).toBe(true);
    expect(todo.every((t) => t.deletedBy?.displayName === "Ana")).toBe(true);
    expect(todo.find((t) => t.type === "item")).toMatchObject({ title: "Oppenheimer", mediaType: "movie", blocked: false });
    // El hilo tiene un extremo borrado: no se puede restaurar (R-MR-09)
    // Los extremos se guardan ordenados por id: el orden de los títulos puede ser cualquiera
    const hilo = todo.find((t) => t.type === "edge");
    expect(hilo?.blocked).toBe(true);
    expect([hilo?.title, hilo?.other].sort()).toEqual(["Asado", "Playa"]);

    expect((await papelera(g, ana.cookie, "recuerdos")).map((t) => t.type)).toEqual(["memory"]);
    expect((await papelera(g, ana.cookie, "hilos")).map((t) => t.type)).toEqual(["edge"]);
    expect((await papelera(g, ana.cookie, "catalogo")).map((t) => t.type)).toEqual(["item"]);
    expect(await papelera(g, ana.cookie, "fotos")).toEqual([]);
    expect(await papelera(g, ana.cookie, "planes")).toEqual([]);
    expect((await call(`/api/g/${g}/papelera?tipo=otro`, { cookie: ana.cookie })).status).toBe(400);
  });

  it("restaurar saca de la papelera; el hilo bloqueado se rechaza hasta restaurar su recuerdo (AC-MR-05)", async () => {
    const { ana, g, a, edge } = await escenario("2");
    await patch(`/api/g/${g}/conexiones/${edge}`, { deleted: true }, ana.cookie);
    await patch(`/api/g/${g}/recuerdos/${a}`, { deleted: true }, ana.cookie);
    expect((await patch(`/api/g/${g}/conexiones/${edge}`, { deleted: false }, ana.cookie)).status).toBe(400);
    expect((await patch(`/api/g/${g}/recuerdos/${a}`, { deleted: false }, ana.cookie)).status).toBe(204);
    expect(await papelera(g, ana.cookie)).toMatchObject([{ type: "edge", blocked: false }]);
    expect((await patch(`/api/g/${g}/conexiones/${edge}`, { deleted: false }, ana.cookie)).status).toBe(204);
    expect(await papelera(g, ana.cookie)).toEqual([]);
    const row = await env.DB.prepare("SELECT deleted_at, deleted_by FROM memory_edges WHERE id = ?").bind(edge).first();
    expect(row).toEqual({ deleted_at: null, deleted_by: null });
  });

  it("solo lo del propio grupo; otro usuario recibe 403 y sin sesión 401", async () => {
    const { ana, g, a } = await escenario("3");
    await patch(`/api/g/${g}/recuerdos/${a}`, { deleted: true }, ana.cookie);
    const beto = await crearUsuario("beto.pp3@silklink.test");
    const otro = await crearGrupo(beto.actor);
    expect(await papelera(otro, beto.cookie)).toEqual([]);
    expect((await call(`/api/g/${g}/papelera`, { cookie: beto.cookie })).status).toBe(403);
    expect((await call(`/api/g/${g}/papelera`)).status).toBe(401);
  });

  it("devuelve como máximo 200", async () => {
    const { ana, g } = await escenario("4");
    const now = Date.now();
    await env.DB.batch(
      Array.from({ length: 205 }, (_, i) =>
        env.DB.prepare(
          `INSERT INTO memories (id, group_id, title, body, happened_on, happened_precision, pos_x, pos_y, created_by, created_at, updated_at, deleted_at, deleted_by)
           VALUES (?1, ?2, ?3, '', '2024-01-01', 'day', 0, 0, ?4, ?5, ?5, ?5, ?4)`,
        ).bind(crypto.randomUUID(), g, `Borrado ${i}`, ana.actor.userId, now - i),
      ),
    );
    expect((await papelera(g, ana.cookie)).length).toBe(200);
  });
});
