// Actividad del grupo (Fase 5, tarea 5.1): R-PL-22, R-MR-27, T-11 (mover no registra) y F6 (las notas tampoco).
import { describe, expect, it } from "vitest";
import type { ActivityResponse } from "@shared/api";
import { call, crearGrupo, crearUsuario } from "../helpers";

const patch = (path: string, body: unknown, cookie: string) => call(path, { method: "PATCH", body, cookie });

async function actividad(g: string, cookie: string, query = "") {
  const res = await call(`/api/g/${g}/actividad${query}`, { cookie });
  expect(res.status, await res.clone().text()).toBe(200);
  return res.json<ActivityResponse>();
}

async function recuerdo(g: string, cookie: string, title: string) {
  const body = { title, happenedOn: "2024-02-10", happenedPrecision: "day", posX: 0, posY: 0 };
  return (await (await call(`/api/g/${g}/recuerdos`, { body, cookie })).json<{ id: string }>()).id;
}

describe("actividad del grupo (R-PL-22)", () => {
  it("lista las acciones de la más nueva a la más vieja, con quién, objeto y destino solo si sigue activo", async () => {
    const ana = await crearUsuario("ana.act1@silklink.test", "Ana");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie, "Asado");
    const b = await recuerdo(g, ana.cookie, "Playa");
    expect((await call(`/api/g/${g}/conexiones`, { body: { a, b }, cookie: ana.cookie })).status).toBe(201);
    const { catalogItemId } = await (await call("/api/catalogo/manual", { body: { mediaType: "movie", title: "Amélie" }, cookie: ana.cookie })).json<{ catalogItemId: string }>();
    const { groupItemId } = await (await call(`/api/g/${g}/catalogo`, { body: { catalogItemId }, cookie: ana.cookie })).json<{ groupItemId: string }>();
    expect((await patch(`/api/g/${g}/catalogo/${groupItemId}`, { status: "done" }, ana.cookie)).status).toBe(204);
    expect((await patch(`/api/g/${g}/recuerdos/${b}`, { deleted: true }, ana.cookie)).status).toBe(204);

    const { items, next } = await actividad(g, ana.cookie);
    expect(next).toBeNull();
    expect(items.every((r, i) => i === 0 || (items[i - 1]?.id ?? 0) > r.id)).toBe(true);
    expect(items.map((r) => r.action)).toEqual(["memory.deleted", "group_item.status", "group_item.created", "edge.created", "memory.created", "memory.created"]);
    expect(items.every((r) => r.actor?.displayName === "Ana")).toBe(true);

    const [borrado, estado, agregado, hilo, playa, asado] = items;
    expect(borrado).toMatchObject({ title: "Playa", linkable: false, targetId: null });
    expect(estado).toMatchObject({ title: "Amélie", status: "done", mediaType: "movie", linkable: true, targetId: catalogItemId });
    expect(agregado).toMatchObject({ title: "Amélie", linkable: true, targetId: catalogItemId });
    // El hilo tiene un extremo en la papelera: se muestra sin enlace
    expect(hilo?.linkable).toBe(false);
    expect([hilo?.title, hilo?.other].sort()).toEqual(["Asado", "Playa"]);
    expect(playa).toMatchObject({ title: "Playa", linkable: false });
    expect(asado).toMatchObject({ title: "Asado", linkable: true, targetId: a });
  });

  it("pagina hacia atrás por cursor y valida la consulta", async () => {
    const ana = await crearUsuario("ana.act2@silklink.test", "Ana");
    const g = await crearGrupo(ana.actor);
    for (const t of ["Uno", "Dos", "Tres", "Cuatro", "Cinco"]) await recuerdo(g, ana.cookie, t);

    const p1 = await actividad(g, ana.cookie, "?limite=2");
    expect(p1.items.map((r) => r.title)).toEqual(["Cinco", "Cuatro"]);
    expect(p1.next).toBe(p1.items[1]?.id);
    const p2 = await actividad(g, ana.cookie, `?limite=2&antes=${p1.next}`);
    expect(p2.items.map((r) => r.title)).toEqual(["Tres", "Dos"]);
    const p3 = await actividad(g, ana.cookie, `?limite=2&antes=${p2.next}`);
    expect(p3.items.map((r) => r.title)).toEqual(["Uno"]);
    expect(p3.next).toBeNull();

    for (const q of ["?limite=0", "?limite=101", "?antes=abc", "?antes=-1"]) {
      expect((await call(`/api/g/${g}/actividad${q}`, { cookie: ana.cookie })).status, q).toBe(400);
    }
  });

  it("solo ve la actividad de sus grupos; la de otro grupo no aparece ni con su cursor", async () => {
    const ana = await crearUsuario("ana.act3@silklink.test", "Ana");
    const beto = await crearUsuario("beto.act3@silklink.test", "Beto");
    const ga = await crearGrupo(ana.actor);
    const gb = await crearGrupo(beto.actor);
    await recuerdo(ga, ana.cookie, "De Ana");
    await recuerdo(gb, beto.cookie, "De Beto");
    expect((await call(`/api/g/${ga}/actividad`, { cookie: beto.cookie })).status).toBe(403);
    const deBeto = await actividad(gb, beto.cookie, "?antes=999999999");
    expect(deBeto.items.map((r) => r.title)).toEqual(["De Beto"]);
  });

  it("mover un nodo y poner una nota no generan actividad (T-11, F6)", async () => {
    const ana = await crearUsuario("ana.act4@silklink.test", "Ana");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie, "Asado");
    const { catalogItemId } = await (await call("/api/catalogo/manual", { body: { mediaType: "movie", title: "Dune" }, cookie: ana.cookie })).json<{ catalogItemId: string }>();
    await call(`/api/g/${g}/catalogo`, { body: { catalogItemId }, cookie: ana.cookie });
    const antes = (await actividad(g, ana.cookie)).items.length;

    expect((await patch(`/api/g/${g}/recuerdos/${a}`, { posX: 120, posY: -40 }, ana.cookie)).status).toBe(204);
    expect((await call(`/api/notas/${catalogItemId}`, { method: "PUT", body: { rating: 4.5 }, cookie: ana.cookie })).ok).toBe(true);
    expect((await actividad(g, ana.cookie)).items.length).toBe(antes);
  });
});
