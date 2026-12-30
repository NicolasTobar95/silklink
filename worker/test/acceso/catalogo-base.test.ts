// Pruebas de acceso del catálogo base (Fase 2, tarea 2.1): DB-T01, DB-T04, DB-T05, DB-T06 y R-CA-08, R-CA-09, R-CA-15.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { agregarIntegrante, call, crearGrupo, crearUsuario } from "../helpers";

type GroupItemRow = { id: string; status: string; item: { id: string; title: string }; ratings: { userId: string; rating: number }[]; groupAvg: number | null };

async function itemManual(cookie: string, body: Record<string, unknown> = { mediaType: "movie", title: "Amélie", year: 2001 }) {
  const res = await call("/api/catalogo/manual", { body, cookie });
  expect(res.status).toBe(201);
  return (await res.json<{ catalogItemId: string }>()).catalogItemId;
}

async function agregar(groupId: string, catalogItemId: string, cookie: string) {
  const res = await call(`/api/g/${groupId}/catalogo`, { body: { catalogItemId }, cookie });
  expect(res.status).toBe(201);
  return (await res.json<{ groupItemId: string }>()).groupItemId;
}

const lista = async (groupId: string, cookie: string) => {
  const res = await call(`/api/g/${groupId}/catalogo`, { cookie });
  expect(res.status).toBe(200);
  return (await res.json<{ items: GroupItemRow[] }>()).items;
};

const actividad = (groupId: string) =>
  env.DB.prepare("SELECT action, entity_id, summary FROM activity_log WHERE group_id = ?1 AND entity_type = 'group_item' ORDER BY id")
    .bind(groupId)
    .all<{ action: string; entity_id: string; summary: string }>()
    .then((r) => r.results);

/** Nota escrita directo en la base: rateItem llega en la Fase 3 */
async function notaDirecta(userId: string, catalogItemId: string, rating: number) {
  const now = Date.now();
  await env.DB.prepare("INSERT INTO user_ratings (user_id, catalog_item_id, rating, rated_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)")
    .bind(userId, catalogItemId, rating, now)
    .run();
}

describe("createManualItem (R-CA-08)", () => {
  it("crea un item manual con título recortado y created_by del actor", async () => {
    const ana = await crearUsuario("ana.man@silklink.test");
    const id = await itemManual(ana.cookie, { mediaType: "game", title: "  Celeste  ", year: 2018 });
    const row = await env.DB.prepare("SELECT source, external_id, media_type, title, year, created_by, image_url FROM catalog_items WHERE id = ?1").bind(id).first();
    expect(row).toMatchObject({ source: "manual", media_type: "game", title: "Celeste", year: 2018, created_by: ana.actor.userId, image_url: null });
    expect(row?.external_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("valida título, año, tipo y campos de más", async () => {
    const ana = await crearUsuario("ana.man2@silklink.test");
    for (const body of [
      { mediaType: "movie", title: "   " },
      { mediaType: "movie", title: "x".repeat(121) },
      { mediaType: "movie", title: "A", year: 1500 },
      { mediaType: "libro", title: "A" },
      { mediaType: "movie", title: "A", createdBy: ana.actor.userId },
      { mediaType: "movie", title: "A", source: "tmdb" },
    ]) {
      const res = await call("/api/catalogo/manual", { body, cookie: ana.cookie });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
  });

  it("la imagen solo puede ser una portada propia (covers/{yo}/…)", async () => {
    const ana = await crearUsuario("ana.man3@silklink.test");
    const beto = await crearUsuario("beto.man3@silklink.test");
    const propia = `covers/${ana.actor.userId}/${crypto.randomUUID()}.webp`;
    const id = await itemManual(ana.cookie, { mediaType: "movie", title: "Con portada", imageUrl: propia });
    expect(await env.DB.prepare("SELECT image_url FROM catalog_items WHERE id = ?1").bind(id).first()).toEqual({ image_url: propia });

    for (const imageUrl of [
      `covers/${beto.actor.userId}/${crypto.randomUUID()}.webp`,
      "https://example.com/x.jpg",
      `covers/${ana.actor.userId}/../avatars/x.webp`,
      `avatars/${ana.actor.userId}/x.webp`,
    ]) {
      const res = await call("/api/catalogo/manual", { body: { mediaType: "movie", title: "X", imageUrl }, cookie: ana.cookie });
      expect(res.status, imageUrl).toBe(400);
    }
  });

  it("sin sesión responde 401", async () => {
    const res = await call("/api/catalogo/manual", { body: { mediaType: "movie", title: "A" } });
    expect(res.status).toBe(401);
  });
});

describe("addGroupItem (R-CA-09)", () => {
  it("agregar dos veces no duplica y registra la actividad una vez", async () => {
    const ana = await crearUsuario("ana.add@silklink.test");
    const g = await crearGrupo(ana.actor);
    const item = await itemManual(ana.cookie);
    const a = await agregar(g, item, ana.cookie);
    const b = await agregar(g, item, ana.cookie);
    expect(b).toBe(a);
    expect(await lista(g, ana.cookie)).toHaveLength(1);
    expect((await actividad(g)).map((r) => r.action)).toEqual(["group_item.created"]);
  });

  it("si estaba quitado, lo restaura con estado pendiente", async () => {
    const ana = await crearUsuario("ana.add2@silklink.test");
    const g = await crearGrupo(ana.actor);
    const item = await itemManual(ana.cookie);
    const id = await agregar(g, item, ana.cookie);
    expect((await call(`/api/g/${g}/catalogo/${id}`, { method: "PATCH", body: { status: "done" }, cookie: ana.cookie })).status).toBe(204);
    expect((await call(`/api/g/${g}/catalogo/${id}`, { method: "PATCH", body: { deleted: true }, cookie: ana.cookie })).status).toBe(204);
    expect(await lista(g, ana.cookie)).toEqual([]);

    expect(await agregar(g, item, ana.cookie)).toBe(id);
    const [fila] = await lista(g, ana.cookie);
    expect(fila).toMatchObject({ id, status: "pending" });
    const row = await env.DB.prepare("SELECT deleted_at, deleted_by FROM group_items WHERE id = ?1").bind(id).first();
    expect(row).toEqual({ deleted_at: null, deleted_by: null });
    expect((await actividad(g)).map((r) => r.action)).toEqual(["group_item.created", "group_item.status", "group_item.deleted", "group_item.restored"]);
  });

  it("un item que no existe responde 404", async () => {
    const ana = await crearUsuario("ana.add3@silklink.test");
    const g = await crearGrupo(ana.actor);
    const res = await call(`/api/g/${g}/catalogo`, { body: { catalogItemId: crypto.randomUUID() }, cookie: ana.cookie });
    expect(res.status).toBe(404);
  });
});

describe("estado y quitar en el grupo (R-CA-15, R-CA-16)", () => {
  it("cualquier integrante cambia el estado; repetir el mismo estado no registra actividad", async () => {
    const ana = await crearUsuario("ana.est@silklink.test");
    const beto = await crearUsuario("beto.est@silklink.test");
    const g = await crearGrupo(ana.actor);
    await agregarIntegrante(g, beto.actor);
    const id = await agregar(g, await itemManual(ana.cookie), ana.cookie);

    for (let i = 0; i < 2; i++) {
      const res = await call(`/api/g/${g}/catalogo/${id}`, { method: "PATCH", body: { status: "in_progress" }, cookie: beto.cookie });
      expect(res.status).toBe(204);
    }
    expect((await lista(g, ana.cookie))[0]?.status).toBe("in_progress");
    const acts = await actividad(g);
    expect(acts.map((r) => r.action)).toEqual(["group_item.created", "group_item.status"]);
    expect(JSON.parse(acts[1]?.summary ?? "{}")).toEqual({ title: "Amélie", status: "in_progress" });
  });

  it("cambiar el estado en un grupo no toca el mismo item en otro grupo", async () => {
    const ana = await crearUsuario("ana.est2@silklink.test");
    const g1 = await crearGrupo(ana.actor);
    const g2 = await crearGrupo(ana.actor, "grupo");
    const item = await itemManual(ana.cookie);
    const id1 = await agregar(g1, item, ana.cookie);
    await agregar(g2, item, ana.cookie);
    await call(`/api/g/${g1}/catalogo/${id1}`, { method: "PATCH", body: { status: "done" }, cookie: ana.cookie });
    expect((await lista(g2, ana.cookie))[0]?.status).toBe("pending");
  });

  it("un PATCH con el id de otro grupo no cambia nada", async () => {
    const ana = await crearUsuario("ana.est3@silklink.test");
    const beto = await crearUsuario("beto.est3@silklink.test");
    const gAna = await crearGrupo(ana.actor);
    const gBeto = await crearGrupo(beto.actor);
    const idAna = await agregar(gAna, await itemManual(ana.cookie), ana.cookie);

    const res = await call(`/api/g/${gBeto}/catalogo/${idAna}`, { method: "PATCH", body: { status: "done", deleted: true }, cookie: beto.cookie });
    expect(res.status).toBe(404);
    expect(await env.DB.prepare("SELECT status, deleted_at FROM group_items WHERE id = ?1").bind(idAna).first()).toEqual({ status: "pending", deleted_at: null });
  });

  it("el PATCH solo acepta status, customImageUrl y deleted", async () => {
    const ana = await crearUsuario("ana.est4@silklink.test");
    const otro = await crearUsuario("otro.est4@silklink.test");
    const g = await crearGrupo(ana.actor);
    const gOtro = await crearGrupo(otro.actor);
    const id = await agregar(g, await itemManual(ana.cookie), ana.cookie);
    for (const body of [{}, { groupId: gOtro }, { catalogItemId: crypto.randomUUID() }, { status: "visto" }, { addedBy: otro.actor.userId }]) {
      const res = await call(`/api/g/${g}/catalogo/${id}`, { method: "PATCH", body, cookie: ana.cookie });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
  });

  it("el trigger impide mover un item a otro grupo aunque se intente directo en la base", async () => {
    const ana = await crearUsuario("ana.est5@silklink.test");
    const g1 = await crearGrupo(ana.actor);
    const g2 = await crearGrupo(ana.actor, "grupo");
    const id = await agregar(g1, await itemManual(ana.cookie), ana.cookie);
    await expect(env.DB.prepare("UPDATE group_items SET group_id = ?1 WHERE id = ?2").bind(g2, id).run()).rejects.toThrow(/group_mismatch/);
  });
});

describe("DB-T01: un no integrante no lee ni escribe la lista del grupo", () => {
  it("GET, POST y PATCH responden 403 y nada cambia", async () => {
    const ana = await crearUsuario("ana.ct01@silklink.test");
    const intruso = await crearUsuario("intruso.ct01@silklink.test");
    const g = await crearGrupo(ana.actor);
    const item = await itemManual(ana.cookie);
    const id = await agregar(g, item, ana.cookie);

    expect((await call(`/api/g/${g}/catalogo`, { cookie: intruso.cookie })).status).toBe(403);
    expect((await call(`/api/g/${g}/catalogo`, { body: { catalogItemId: await itemManual(intruso.cookie) }, cookie: intruso.cookie })).status).toBe(403);
    const patch = await call(`/api/g/${g}/catalogo/${id}`, { method: "PATCH", body: { deleted: true }, cookie: intruso.cookie });
    expect(patch.status).toBe(403);
    expect(await env.DB.prepare("SELECT count(*) AS n FROM group_items WHERE group_id = ?1 AND deleted_at IS NULL").bind(g).first()).toEqual({ n: 1 });
  });
});

describe("DB-T04: DELETE en las tablas del catálogo falla", () => {
  it("las cuatro tablas lanzan delete_forbidden", async () => {
    const ana = await crearUsuario("ana.ct04@silklink.test");
    const g = await crearGrupo(ana.actor);
    const item = await itemManual(ana.cookie);
    await agregar(g, item, ana.cookie);
    await notaDirecta(ana.actor.userId, item, 4);
    await env.DB.prepare("INSERT INTO user_items (user_id, catalog_item_id, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)").bind(ana.actor.userId, item, Date.now()).run();
    for (const table of ["catalog_items", "user_ratings", "user_items", "group_items"]) {
      await expect(env.DB.prepare(`DELETE FROM ${table}`).run(), table).rejects.toThrow(/delete_forbidden/);
    }
  });

  it("los CHECK de la base rechazan notas fuera de pasos de 0,5", async () => {
    const ana = await crearUsuario("ana.ct04b@silklink.test");
    const item = await itemManual(ana.cookie);
    for (const rating of [0, 4.3, 5.5]) {
      await expect(notaDirecta(ana.actor.userId, item, rating), String(rating)).rejects.toThrow(/CHECK/);
    }
  });
});

describe("DB-T05 y DB-T06: las notas solo se ven dentro de la lista del grupo", () => {
  it("la lista trae notas de integrantes activos y nunca las de items que no están en ella", async () => {
    const ana = await crearUsuario("ana.ct06@silklink.test");
    const beto = await crearUsuario("beto.ct06@silklink.test");
    const caro = await crearUsuario("caro.ct06@silklink.test");
    const g = await crearGrupo(ana.actor, "grupo");
    await agregarIntegrante(g, beto.actor);
    const enLista = await itemManual(ana.cookie, { mediaType: "movie", title: "En la lista" });
    const privado = await itemManual(beto.cookie, { mediaType: "movie", title: "Solo de Beto" });
    await agregar(g, enLista, ana.cookie);
    await notaDirecta(ana.actor.userId, enLista, 4);
    await notaDirecta(beto.actor.userId, enLista, 3.5);
    // Caro no es del grupo: su nota no aparece; la nota privada de Beto tampoco
    await notaDirecta(caro.actor.userId, enLista, 1);
    await notaDirecta(beto.actor.userId, privado, 5);

    const items = await lista(g, ana.cookie);
    expect(items).toHaveLength(1);
    expect(items[0]?.item.id).toBe(enLista);
    expect(items[0]?.ratings.sort((a, b) => a.rating - b.rating)).toEqual([
      { userId: beto.actor.userId, rating: 3.5, custom: null },
      { userId: ana.actor.userId, rating: 4, custom: null },
    ]);
    expect(items[0]?.groupAvg).toBe(3.8);
    expect(JSON.stringify(items)).not.toContain(privado);

    // Un item quitado de la lista deja de exponer las notas
    await call(`/api/g/${g}/catalogo/${items[0]?.id}`, { method: "PATCH", body: { deleted: true }, cookie: beto.cookie });
    expect(await lista(g, ana.cookie)).toEqual([]);
  });

  it("filtra por tipo", async () => {
    const ana = await crearUsuario("ana.ct06b@silklink.test");
    const g = await crearGrupo(ana.actor);
    await agregar(g, await itemManual(ana.cookie, { mediaType: "movie", title: "Peli" }), ana.cookie);
    await agregar(g, await itemManual(ana.cookie, { mediaType: "game", title: "Juego" }), ana.cookie);
    const res = await call(`/api/g/${g}/catalogo?tipo=game`, { cookie: ana.cookie });
    const { items } = await res.json<{ items: GroupItemRow[] }>();
    expect(items.map((i) => i.item.title)).toEqual(["Juego"]);
    expect((await call(`/api/g/${g}/catalogo?tipo=libro`, { cookie: ana.cookie })).status).toBe(400);
  });
});
