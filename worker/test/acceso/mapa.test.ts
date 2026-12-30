// Pruebas de acceso del mapa (Fase 2, tareas 2.2 y 2.3): DB-T01, DB-T04, DB-T07 y R-MR-01..09, R-MR-13, R-MR-19, R-MR-27.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { MapResponse } from "@shared/api";
import { agregarIntegrante, call, crearGrupo, crearUsuario } from "../helpers";

type Recuerdo = { title?: string; body?: string; happenedOn?: string; happenedPrecision?: string; posX?: number; posY?: number };

async function recuerdo(groupId: string, cookie: string, datos: Recuerdo = {}) {
  const body = { title: "Pucón", happenedOn: "2024-02-10", happenedPrecision: "day", posX: 0, posY: 0, ...datos };
  const res = await call(`/api/g/${groupId}/recuerdos`, { body, cookie });
  expect(res.status, await res.clone().text()).toBe(201);
  return (await res.json<{ id: string }>()).id;
}

const patch = (path: string, body: unknown, cookie: string) => call(path, { method: "PATCH", body, cookie });

async function conectar(groupId: string, a: string, b: string, cookie: string, label?: string) {
  return call(`/api/g/${groupId}/conexiones`, { body: label === undefined ? { a, b } : { a, b, label }, cookie });
}

const actividad = (groupId: string) =>
  env.DB.prepare("SELECT action, entity_id, summary FROM activity_log WHERE group_id = ?1 AND entity_type IN ('memory', 'edge') ORDER BY id")
    .bind(groupId)
    .all<{ action: string; entity_id: string; summary: string }>()
    .then((r) => r.results);

/** Fotos escritas directo en la base: el registro con R2 llega en la tarea 2.7 */
function fotoDirecta(groupId: string, memoryId: string, userId: string, position = 0) {
  const id = crypto.randomUUID();
  const base = `groups/${groupId}/memories/${memoryId}/${id}`;
  return env.DB.prepare(
    `INSERT INTO memory_photos (id, group_id, memory_id, r2_key, r2_thumb_key, width, height, bytes, position, uploaded_by, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, 2048, 1536, 500000, ?6, ?7, ?8)`,
  )
    .bind(id, groupId, memoryId, `${base}.webp`, `${base}_thumb.webp`, position, userId, Date.now())
    .run()
    .then(() => id);
}

describe("recuerdos (R-MR-01, R-MR-02, R-MR-04)", () => {
  it("crea con autor y registra la actividad con el título", async () => {
    const ana = await crearUsuario("ana.mr1@silklink.test");
    const g = await crearGrupo(ana.actor);
    const id = await recuerdo(g, ana.cookie, { title: "  Pucón  ", body: "Lluvia todo el día" });
    const row = await env.DB.prepare("SELECT title, body, created_by, updated_by FROM memories WHERE id = ?1").bind(id).first();
    expect(row).toEqual({ title: "Pucón", body: "Lluvia todo el día", created_by: ana.actor.userId, updated_by: ana.actor.userId });
    const acts = await actividad(g);
    expect(acts.map((a) => a.action)).toEqual(["memory.created"]);
    expect(JSON.parse(acts[0]?.summary ?? "{}")).toEqual({ title: "Pucón" });
  });

  it("valida título, fecha y precisión (mes y año van al día 1)", async () => {
    const ana = await crearUsuario("ana.mr2@silklink.test");
    const g = await crearGrupo(ana.actor);
    for (const datos of [
      { title: "" },
      { title: "x".repeat(81) },
      { body: "x".repeat(5001) },
      { happenedOn: "2024-02-30" },
      { happenedOn: "10-02-2024" },
      { happenedPrecision: "month", happenedOn: "2024-02-10" },
      { happenedPrecision: "year", happenedOn: "2024-03-01" },
      { happenedPrecision: "week" },
      { posX: Number.NaN },
    ]) {
      const body = { title: "A", happenedOn: "2024-02-10", happenedPrecision: "day", posX: 0, posY: 0, ...datos };
      const res = await call(`/api/g/${g}/recuerdos`, { body, cookie: ana.cookie });
      expect(res.status, JSON.stringify(datos)).toBe(400);
    }
    await recuerdo(g, ana.cookie, { happenedPrecision: "month", happenedOn: "2024-03-01" });
    await recuerdo(g, ana.cookie, { happenedPrecision: "year", happenedOn: "2019-01-01" });
  });

  it("no acepta columnas que no son editables", async () => {
    const ana = await crearUsuario("ana.mr3@silklink.test");
    const g = await crearGrupo(ana.actor);
    const g2 = await crearGrupo(ana.actor, "grupo");
    const id = await recuerdo(g, ana.cookie);
    for (const body of [{ groupId: g2 }, { createdBy: ana.actor.userId }, { deletedAt: 1 }, {}, { happenedOn: "2024-05-01" }, { posX: 1 }]) {
      expect((await patch(`/api/g/${g}/recuerdos/${id}`, body, ana.cookie)).status, JSON.stringify(body)).toBe(400);
    }
    const res = await call(`/api/g/${g}/recuerdos`, { body: { title: "A", happenedOn: "2024-01-01", happenedPrecision: "day", posX: 0, posY: 0, groupId: g2 }, cookie: ana.cookie });
    expect(res.status).toBe(400);
    // Y el trigger lo impide aunque se intente directo en la base
    await expect(env.DB.prepare("UPDATE memories SET group_id = ?1 WHERE id = ?2").bind(g2, id).run()).rejects.toThrow(/group_mismatch/);
  });

  it("cualquier integrante edita; mover el nodo no registra actividad (T-11) y editar sin cambios tampoco", async () => {
    const ana = await crearUsuario("ana.mr4@silklink.test");
    const beto = await crearUsuario("beto.mr4@silklink.test");
    const g = await crearGrupo(ana.actor);
    await agregarIntegrante(g, beto.actor);
    const id = await recuerdo(g, ana.cookie);

    expect((await patch(`/api/g/${g}/recuerdos/${id}`, { posX: 120.5, posY: -40 }, beto.cookie)).status).toBe(204);
    expect((await patch(`/api/g/${g}/recuerdos/${id}`, { title: "Pucón" }, beto.cookie)).status).toBe(204);
    expect((await patch(`/api/g/${g}/recuerdos/${id}`, { title: "Pucón 2024", happenedOn: "2024-02-01", happenedPrecision: "month" }, beto.cookie)).status).toBe(204);

    const row = await env.DB.prepare("SELECT title, happened_on, happened_precision, pos_x, pos_y, updated_by FROM memories WHERE id = ?1").bind(id).first();
    expect(row).toEqual({ title: "Pucón 2024", happened_on: "2024-02-01", happened_precision: "month", pos_x: 120.5, pos_y: -40, updated_by: beto.actor.userId });
    expect((await actividad(g)).map((a) => a.action)).toEqual(["memory.created", "memory.updated"]);
  });

  it("un PATCH con el id de un recuerdo de otro grupo no cambia nada", async () => {
    const ana = await crearUsuario("ana.mr5@silklink.test");
    const beto = await crearUsuario("beto.mr5@silklink.test");
    const gAna = await crearGrupo(ana.actor);
    const gBeto = await crearGrupo(beto.actor);
    const id = await recuerdo(gAna, ana.cookie);
    for (const body of [{ title: "Mío" }, { posX: 9, posY: 9 }, { deleted: true }]) {
      expect((await patch(`/api/g/${gBeto}/recuerdos/${id}`, body, beto.cookie)).status).toBe(404);
    }
    expect(await env.DB.prepare("SELECT title, pos_x, deleted_at FROM memories WHERE id = ?1").bind(id).first()).toEqual({ title: "Pucón", pos_x: 0, deleted_at: null });
  });

  it("borrar es suave y restaurar lo devuelve, ambos en la actividad (R-MR-05, R-MR-27)", async () => {
    const ana = await crearUsuario("ana.mr6@silklink.test");
    const g = await crearGrupo(ana.actor);
    const id = await recuerdo(g, ana.cookie);
    expect((await patch(`/api/g/${g}/recuerdos/${id}`, { deleted: true }, ana.cookie)).status).toBe(204);
    expect((await patch(`/api/g/${g}/recuerdos/${id}`, { deleted: true }, ana.cookie)).status).toBe(204);
    const borrado = await env.DB.prepare("SELECT deleted_at, deleted_by FROM memories WHERE id = ?1").bind(id).first<{ deleted_at: number | null; deleted_by: string | null }>();
    expect(borrado?.deleted_at).not.toBeNull();
    expect(borrado?.deleted_by).toBe(ana.actor.userId);
    // Un recuerdo borrado no se edita
    expect((await patch(`/api/g/${g}/recuerdos/${id}`, { title: "Otro" }, ana.cookie)).status).toBe(404);

    expect((await patch(`/api/g/${g}/recuerdos/${id}`, { deleted: false }, ana.cookie)).status).toBe(204);
    expect(await env.DB.prepare("SELECT deleted_at, deleted_by FROM memories WHERE id = ?1").bind(id).first()).toEqual({ deleted_at: null, deleted_by: null });
    expect((await actividad(g)).map((a) => a.action)).toEqual(["memory.created", "memory.deleted", "memory.restored"]);
  });
});

describe("conexiones (R-MR-06..09, DB-T07)", () => {
  it("conectar dos veces, en cualquier orden, devuelve la misma conexión", async () => {
    const ana = await crearUsuario("ana.cx1@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie, { title: "A" });
    const b = await recuerdo(g, ana.cookie, { title: "B" });
    const r1 = await conectar(g, a, b, ana.cookie, "  primer viaje ");
    expect(r1.status).toBe(201);
    const { id } = await r1.json<{ id: string }>();
    const r2 = await conectar(g, b, a, ana.cookie);
    expect((await r2.json<{ id: string }>()).id).toBe(id);
    const edge = await env.DB.prepare("SELECT memory_a, memory_b, label FROM memory_edges WHERE group_id = ?1").bind(g).all();
    expect(edge.results).toEqual([{ memory_a: a < b ? a : b, memory_b: a < b ? b : a, label: "primer viaje" }]);
    const acts = (await actividad(g)).filter((x) => x.action.startsWith("edge."));
    expect(acts.map((x) => x.action)).toEqual(["edge.created"]);
    expect(JSON.parse(acts[0]?.summary ?? "{}")).toEqual(a < b ? { a: "A", b: "B" } : { a: "B", b: "A" });
  });

  it("cortar es suave y reconectar restaura la misma fila", async () => {
    const ana = await crearUsuario("ana.cx2@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie, { title: "A" });
    const b = await recuerdo(g, ana.cookie, { title: "B" });
    const { id } = await (await conectar(g, a, b, ana.cookie, "viaje")).json<{ id: string }>();
    expect((await patch(`/api/g/${g}/conexiones/${id}`, { deleted: true }, ana.cookie)).status).toBe(204);
    expect(await env.DB.prepare("SELECT deleted_by FROM memory_edges WHERE id = ?1").bind(id).first()).toEqual({ deleted_by: ana.actor.userId });

    const again = await (await conectar(g, b, a, ana.cookie)).json<{ id: string }>();
    expect(again.id).toBe(id);
    expect(await env.DB.prepare("SELECT deleted_at, label FROM memory_edges WHERE id = ?1").bind(id).first()).toEqual({ deleted_at: null, label: "viaje" });
    const acts = (await actividad(g)).filter((x) => x.action.startsWith("edge."));
    expect(acts.map((x) => x.action)).toEqual(["edge.created", "edge.deleted", "edge.restored"]);
  });

  it("editar la etiqueta y quitarla", async () => {
    const ana = await crearUsuario("ana.cx3@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie);
    const b = await recuerdo(g, ana.cookie);
    const { id } = await (await conectar(g, a, b, ana.cookie)).json<{ id: string }>();
    expect((await patch(`/api/g/${g}/conexiones/${id}`, { label: "x".repeat(41) }, ana.cookie)).status).toBe(400);
    expect((await patch(`/api/g/${g}/conexiones/${id}`, { label: "aniversario" }, ana.cookie)).status).toBe(204);
    expect((await patch(`/api/g/${g}/conexiones/${id}`, { label: null }, ana.cookie)).status).toBe(204);
    expect(await env.DB.prepare("SELECT label FROM memory_edges WHERE id = ?1").bind(id).first()).toEqual({ label: null });
  });

  it("DB-T07: no conecta un recuerdo consigo mismo ni recuerdos de grupos distintos", async () => {
    const ana = await crearUsuario("ana.t07@silklink.test");
    const g1 = await crearGrupo(ana.actor);
    const g2 = await crearGrupo(ana.actor, "grupo");
    const a = await recuerdo(g1, ana.cookie);
    const otro = await recuerdo(g2, ana.cookie);

    expect((await conectar(g1, a, a, ana.cookie)).status).toBe(400);
    expect((await conectar(g1, a, otro, ana.cookie)).status).toBe(404);
    expect((await conectar(g2, a, otro, ana.cookie)).status).toBe(404);
    expect(await env.DB.prepare("SELECT count(*) AS n FROM memory_edges WHERE group_id IN (?1, ?2)").bind(g1, g2).first()).toEqual({ n: 0 });

    // Directo en la base: el trigger y el CHECK lo impiden
    const [x, y] = a < otro ? [a, otro] : [otro, a];
    await expect(
      env.DB.prepare("INSERT INTO memory_edges (id, group_id, memory_a, memory_b, created_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
        .bind(crypto.randomUUID(), g1, x, y, ana.actor.userId, Date.now())
        .run(),
    ).rejects.toThrow(/group_mismatch/);
    await expect(
      env.DB.prepare("INSERT INTO memory_edges (id, group_id, memory_a, memory_b, created_by, created_at) VALUES (?1, ?2, ?3, ?3, ?4, ?5)")
        .bind(crypto.randomUUID(), g1, a, ana.actor.userId, Date.now())
        .run(),
    ).rejects.toThrow(/CHECK/);
  });

  it("no conecta con un recuerdo borrado ni restaura un hilo con un extremo borrado (R-MR-09)", async () => {
    const ana = await crearUsuario("ana.cx5@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie);
    const b = await recuerdo(g, ana.cookie);
    const c = await recuerdo(g, ana.cookie);
    const { id } = await (await conectar(g, a, b, ana.cookie)).json<{ id: string }>();
    await patch(`/api/g/${g}/conexiones/${id}`, { deleted: true }, ana.cookie);
    await patch(`/api/g/${g}/recuerdos/${b}`, { deleted: true }, ana.cookie);
    await patch(`/api/g/${g}/recuerdos/${c}`, { deleted: true }, ana.cookie);

    expect((await conectar(g, a, c, ana.cookie)).status).toBe(404);
    expect((await patch(`/api/g/${g}/conexiones/${id}`, { deleted: false }, ana.cookie)).status).toBe(400);
    expect(await env.DB.prepare("SELECT deleted_at IS NOT NULL AS borrada FROM memory_edges WHERE id = ?1").bind(id).first()).toEqual({ borrada: 1 });
  });
});

describe("vínculos (R-MR-19)", () => {
  async function itemDelGrupo(groupId: string, cookie: string) {
    const res = await call("/api/catalogo/manual", { body: { mediaType: "movie", title: "Amélie" }, cookie });
    const { catalogItemId } = await res.json<{ catalogItemId: string }>();
    const add = await call(`/api/g/${groupId}/catalogo`, { body: { catalogItemId }, cookie });
    return (await add.json<{ groupItemId: string }>()).groupItemId;
  }

  it("vincula un item de la lista y un lugar; repetir no duplica; quitar es suave", async () => {
    const ana = await crearUsuario("ana.vin1@silklink.test");
    const g = await crearGrupo(ana.actor);
    const m = await recuerdo(g, ana.cookie);
    const gi = await itemDelGrupo(g, ana.cookie);

    const r1 = await call(`/api/g/${g}/recuerdos/${m}/vinculos`, { body: { groupItemId: gi }, cookie: ana.cookie });
    expect(r1.status).toBe(201);
    const { id } = await r1.json<{ id: string }>();
    const r2 = await call(`/api/g/${g}/recuerdos/${m}/vinculos`, { body: { groupItemId: gi }, cookie: ana.cookie });
    expect((await r2.json<{ id: string }>()).id).toBe(id);
    const lugar = await call(`/api/g/${g}/recuerdos/${m}/vinculos`, { body: { placeText: "  Pucón " }, cookie: ana.cookie });
    expect(lugar.status).toBe(201);

    expect((await patch(`/api/g/${g}/vinculos/${id}`, { deleted: true }, ana.cookie)).status).toBe(204);
    const filas = await env.DB.prepare("SELECT group_item_id, place_text, deleted_at IS NOT NULL AS borrado FROM memory_links WHERE memory_id = ?1 ORDER BY created_at, place_text").bind(m).all();
    expect(filas.results).toEqual([
      { group_item_id: gi, place_text: null, borrado: 1 },
      { group_item_id: null, place_text: "Pucón", borrado: 0 },
    ]);
  });

  it("no vincula items de otro grupo ni acepta item y lugar a la vez", async () => {
    const ana = await crearUsuario("ana.vin2@silklink.test");
    const g1 = await crearGrupo(ana.actor);
    const g2 = await crearGrupo(ana.actor, "grupo");
    const m = await recuerdo(g1, ana.cookie);
    const ajeno = await itemDelGrupo(g2, ana.cookie);
    expect((await call(`/api/g/${g1}/recuerdos/${m}/vinculos`, { body: { groupItemId: ajeno }, cookie: ana.cookie })).status).toBe(404);
    expect((await call(`/api/g/${g1}/recuerdos/${m}/vinculos`, { body: { groupItemId: ajeno, placeText: "X" }, cookie: ana.cookie })).status).toBe(400);
    expect((await call(`/api/g/${g1}/recuerdos/${m}/vinculos`, { body: { placeText: "x".repeat(81) }, cookie: ana.cookie })).status).toBe(400);
    // Directo en la base: check_group_consistency
    await expect(
      env.DB.prepare("INSERT INTO memory_links (id, group_id, memory_id, group_item_id, created_by, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
        .bind(crypto.randomUUID(), g1, m, ajeno, ana.actor.userId, Date.now())
        .run(),
    ).rejects.toThrow(/group_mismatch/);
  });
});

describe("fotos: tope de 10 activas por recuerdo (R-MR-13)", () => {
  it("la 11.ª foto falla, y restaurar una borrada con 10 activas también", async () => {
    const ana = await crearUsuario("ana.fot@silklink.test");
    const g = await crearGrupo(ana.actor);
    const m = await recuerdo(g, ana.cookie);
    const ids: string[] = [];
    for (let i = 0; i < 10; i++) ids.push(await fotoDirecta(g, m, ana.actor.userId, i));
    await expect(fotoDirecta(g, m, ana.actor.userId, 10)).rejects.toThrow(/too_many_photos/);

    await env.DB.prepare("UPDATE memory_photos SET deleted_at = ?1 WHERE id = ?2").bind(Date.now(), ids[0]).run();
    const nueva = await fotoDirecta(g, m, ana.actor.userId, 10);
    expect(nueva).toBeTruthy();
    await expect(env.DB.prepare("UPDATE memory_photos SET deleted_at = NULL WHERE id = ?1").bind(ids[0]).run()).rejects.toThrow(/too_many_photos/);
  });

  it("una foto no puede ser de un recuerdo de otro grupo", async () => {
    const ana = await crearUsuario("ana.fot2@silklink.test");
    const g1 = await crearGrupo(ana.actor);
    const g2 = await crearGrupo(ana.actor, "grupo");
    const m = await recuerdo(g2, ana.cookie);
    await expect(fotoDirecta(g1, m, ana.actor.userId)).rejects.toThrow(/group_mismatch/);
  });
});

describe("DB-T01 y DB-T04 del mapa", () => {
  it("un no integrante no crea, edita ni conecta recuerdos del grupo", async () => {
    const ana = await crearUsuario("ana.mt01@silklink.test");
    const intruso = await crearUsuario("intruso.mt01@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie);
    const b = await recuerdo(g, ana.cookie);
    expect((await call(`/api/g/${g}/recuerdos`, { body: { title: "X", happenedOn: "2024-01-01", happenedPrecision: "day", posX: 0, posY: 0 }, cookie: intruso.cookie })).status).toBe(403);
    expect((await patch(`/api/g/${g}/recuerdos/${a}`, { deleted: true }, intruso.cookie)).status).toBe(403);
    expect((await conectar(g, a, b, intruso.cookie)).status).toBe(403);
    expect(await env.DB.prepare("SELECT count(*) AS n FROM memories WHERE group_id = ?1 AND deleted_at IS NULL").bind(g).first()).toEqual({ n: 2 });
  });

  it("DELETE en las cuatro tablas del mapa lanza delete_forbidden", async () => {
    const ana = await crearUsuario("ana.mt04@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie);
    const b = await recuerdo(g, ana.cookie);
    await conectar(g, a, b, ana.cookie);
    await call(`/api/g/${g}/recuerdos/${a}/vinculos`, { body: { placeText: "Pucón" }, cookie: ana.cookie });
    await fotoDirecta(g, a, ana.actor.userId);
    for (const table of ["memories", "memory_edges", "memory_links", "memory_photos"]) {
      await expect(env.DB.prepare(`DELETE FROM ${table}`).run(), table).rejects.toThrow(/delete_forbidden/);
    }
  });
});

describe("lectura del mapa (spec 02, R-MR-17)", () => {
  const leer = async (path: string, cookie: string) => {
    const res = await call(path, { method: "GET", cookie });
    expect(res.status, await res.clone().text()).toBe(200);
    return res.json<MapResponse>();
  };

  it("devuelve recuerdos activos, hilos sin extremos borrados, fotos firmadas y vínculos", async () => {
    const ana = await crearUsuario("ana.lm1@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie, { title: "A", posX: 10, posY: -20 });
    const b = await recuerdo(g, ana.cookie, { title: "B" });
    const c = await recuerdo(g, ana.cookie, { title: "C" });
    await conectar(g, a, b, ana.cookie, "viajes");
    await conectar(g, b, c, ana.cookie);
    await call(`/api/g/${g}/recuerdos/${a}/vinculos`, { body: { placeText: "Pucón" }, cookie: ana.cookie });
    await call(`/api/g/${g}/recuerdos/${c}/vinculos`, { body: { placeText: "Lago" }, cookie: ana.cookie });
    const foto = await fotoDirecta(g, a, ana.actor.userId);
    await fotoDirecta(g, c, ana.actor.userId);
    expect((await patch(`/api/g/${g}/recuerdos/${c}`, { deleted: true }, ana.cookie)).status).toBe(204);

    const mapa = await leer(`/api/g/${g}/mapa`, ana.cookie);
    expect(mapa.memories.map((m) => m.title).sort()).toEqual(["A", "B"]);
    expect(mapa.memories.find((m) => m.id === a)).toMatchObject({ posX: 10, posY: -20, happenedOn: "2024-02-10", happenedPrecision: "day", createdBy: ana.actor.userId });
    expect(mapa.edges).toEqual([expect.objectContaining({ label: "viajes" })]);
    expect(mapa.links).toEqual([expect.objectContaining({ memoryId: a, placeText: "Pucón", groupItemId: null, item: null })]);
    expect(mapa.photos).toHaveLength(1);
    expect(mapa.photos[0]).toMatchObject({ id: foto, memoryId: a, width: 2048, height: 1536, position: 0 });
    // Solo la miniatura y ya firmada: la clave completa no sale del Worker
    expect(mapa.photos[0]?.thumbUrl).toContain("_thumb.webp");
    expect(JSON.stringify(mapa)).not.toContain(`${foto}.webp`);
  });

  it("T-53: el mapa firma solo la portada; un solo recuerdo trae todas firmadas", async () => {
    const ana = await crearUsuario("ana.lm5@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie, { title: "A" });
    const b = await recuerdo(g, ana.cookie, { title: "B" });
    const segunda = await fotoDirecta(g, a, ana.actor.userId, 1);
    const portada = await fotoDirecta(g, a, ana.actor.userId, 0);
    const tercera = await fotoDirecta(g, a, ana.actor.userId, 2);
    const deB = await fotoDirecta(g, b, ana.actor.userId, 0);

    const mapa = await leer(`/api/g/${g}/mapa`, ana.cookie);
    const thumb = (id: string) => mapa.photos.find((p) => p.id === id)?.thumbUrl;
    expect(mapa.photos).toHaveLength(4);
    expect(thumb(portada)).toContain(`${portada}_thumb.webp`);
    expect(thumb(deB)).toContain(`${deB}_thumb.webp`);
    expect(thumb(segunda)).toBeNull();
    expect(thumb(tercera)).toBeNull();

    const uno = await leer(`/api/g/${g}/recuerdos/${a}`, ana.cookie);
    expect(uno.photos.map((p) => p.id)).toEqual([portada, segunda, tercera]);
    expect(uno.photos.every((p) => p.thumbUrl?.includes(`${p.id}_thumb.webp`))).toBe(true);
  });

  it("R-MR-20: el vínculo a un item quitado de la lista sigue con su título y la marca", async () => {
    const ana = await crearUsuario("ana.lm4@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie);
    const alta = await call("/api/catalogo/manual", { body: { mediaType: "movie", title: "Chihiro" }, cookie: ana.cookie });
    const { catalogItemId } = await alta.json<{ catalogItemId: string }>();
    const lista = await call(`/api/g/${g}/catalogo`, { body: { catalogItemId }, cookie: ana.cookie });
    const { groupItemId } = await lista.json<{ groupItemId: string }>();
    await call(`/api/g/${g}/recuerdos/${a}/vinculos`, { body: { groupItemId }, cookie: ana.cookie });
    expect((await leer(`/api/g/${g}/mapa`, ana.cookie)).links[0]?.item).toEqual({ title: "Chihiro", mediaType: "movie", removed: false });
    expect((await patch(`/api/g/${g}/catalogo/${groupItemId}`, { deleted: true }, ana.cookie)).status).toBe(204);
    expect((await leer(`/api/g/${g}/mapa`, ana.cookie)).links[0]?.item).toEqual({ title: "Chihiro", mediaType: "movie", removed: true });
  });

  it("un recuerdo suelto trae lo suyo; uno borrado o de otro grupo es not_found", async () => {
    const ana = await crearUsuario("ana.lm2@silklink.test");
    const g = await crearGrupo(ana.actor);
    const otro = await crearGrupo(ana.actor, "grupo");
    const a = await recuerdo(g, ana.cookie, { title: "A" });
    const b = await recuerdo(g, ana.cookie, { title: "B" });
    const c = await recuerdo(g, ana.cookie, { title: "C" });
    await conectar(g, a, b, ana.cookie);
    await conectar(g, b, c, ana.cookie);
    const uno = await leer(`/api/g/${g}/recuerdos/${a}`, ana.cookie);
    expect(uno.memories.map((m) => m.id)).toEqual([a]);
    expect(uno.edges).toHaveLength(1);
    expect((await call(`/api/g/${otro}/recuerdos/${a}`, { method: "GET", cookie: ana.cookie })).status).toBe(404);
    await patch(`/api/g/${g}/recuerdos/${a}`, { deleted: true }, ana.cookie);
    expect((await call(`/api/g/${g}/recuerdos/${a}`, { method: "GET", cookie: ana.cookie })).status).toBe(404);
  });

  it("DB-T01: un no integrante o sin sesión no lee el mapa", async () => {
    const ana = await crearUsuario("ana.lm3@silklink.test");
    const intruso = await crearUsuario("intruso.lm3@silklink.test");
    const g = await crearGrupo(ana.actor);
    const a = await recuerdo(g, ana.cookie);
    expect((await call(`/api/g/${g}/mapa`, { method: "GET", cookie: intruso.cookie })).status).toBe(403);
    expect((await call(`/api/g/${g}/recuerdos/${a}`, { method: "GET", cookie: intruso.cookie })).status).toBe(403);
    expect((await call(`/api/g/${g}/mapa`, { method: "GET" })).status).toBe(401);
  });
});
