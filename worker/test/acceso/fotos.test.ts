// Fotos de recuerdos (Fase 2, tarea 2.7): R-MR-13..18, AC-MR-08, AC-PL-05, R-PL-13 y portadas propias.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { MapResponse } from "@shared/api";
import type { PhotoUploadTarget } from "@shared/schemas/mapa";
import { call, crearGrupo, crearUsuario } from "../helpers";

async function recuerdo(groupId: string, cookie: string) {
  const body = { title: "Pucón", happenedOn: "2024-02-10", happenedPrecision: "day", posX: 0, posY: 0 };
  return (await (await call(`/api/g/${groupId}/recuerdos`, { body, cookie })).json<{ id: string }>()).id;
}

/** Pide URLs firmadas, sube ambas versiones (al R2 local) y devuelve lo necesario para registrar */
async function subir(groupId: string, memoryId: string, cookie: string, n = 1, bytes = 300) {
  const files = Array.from({ length: n }, () => ({ contentType: "image/webp", bytes, thumbBytes: 100 }));
  const res = await call("/api/subidas/fotos", { body: { groupId, memoryId, files }, cookie });
  expect(res.status, await res.clone().text()).toBe(200);
  const targets = await res.json<PhotoUploadTarget[]>();
  for (const t of targets) {
    expect((await call(t.uploadUrl, { method: "PUT", raw: new Uint8Array(bytes), contentType: "image/webp" })).status).toBe(204);
    expect((await call(t.thumbUploadUrl, { method: "PUT", raw: new Uint8Array(100), contentType: "image/webp" })).status).toBe(204);
  }
  return targets.map((t) => ({ photoId: t.photoId, key: t.key, thumbKey: t.thumbKey, width: 2048, height: 1536, bytes }));
}

const registrar = (groupId: string, memoryId: string, photos: unknown[], cookie: string) =>
  call(`/api/g/${groupId}/fotos`, { body: { memoryId, photos }, cookie });

const fotosDe = async (groupId: string, cookie: string) =>
  (await (await call(`/api/g/${groupId}/mapa`, { cookie })).json<MapResponse>()).photos;

async function escenario(tag: string) {
  const ana = await crearUsuario(`ana.ft${tag}@silklink.test`);
  const g = await crearGrupo(ana.actor);
  const m = await recuerdo(g, ana.cookie);
  return { ana, g, m };
}

describe("subir y registrar fotos (R-MR-13, R-MR-15, R-PL-13)", () => {
  it("firma con claves del grupo y del recuerdo, registra al final y el mapa trae la miniatura", async () => {
    const { ana, g, m } = await escenario("1");
    const subidas = await subir(g, m, ana.cookie, 2);
    expect(subidas[0]?.key).toBe(`groups/${g}/memories/${m}/${subidas[0]?.photoId}.webp`);
    expect(subidas[0]?.thumbKey).toBe(`groups/${g}/memories/${m}/${subidas[0]?.photoId}_thumb.webp`);
    expect((await registrar(g, m, subidas, ana.cookie)).status).toBe(204);

    const fotos = await fotosDe(g, ana.cookie);
    expect(fotos.map((f) => [f.id, f.position])).toEqual([
      [subidas[0]?.photoId, 0],
      [subidas[1]?.photoId, 1],
    ]);
    expect(fotos[0]?.thumbUrl).toContain("_thumb.webp");
    const act = await env.DB.prepare("SELECT action, entity_id, summary FROM activity_log WHERE group_id = ?1 AND action = 'photo.created'").bind(g).first();
    expect(act).toEqual({ action: "photo.created", entity_id: m, summary: JSON.stringify({ title: "Pucón", n: 2 }) });
  });

  it("no registra claves que no se subieron ni claves de otro recuerdo", async () => {
    const { ana, g, m } = await escenario("2");
    const otro = await recuerdo(g, ana.cookie);
    const [foto] = await subir(g, m, ana.cookie);
    if (!foto) throw new Error("sin foto");

    const ajena = await registrar(g, otro, [foto], ana.cookie);
    expect(ajena.status).toBe(400);
    const id = crypto.randomUUID();
    const sinSubir = { ...foto, photoId: id, key: `groups/${g}/memories/${m}/${id}.webp`, thumbKey: `groups/${g}/memories/${m}/${id}_thumb.webp` };
    const falta = await registrar(g, m, [sinSubir], ana.cookie);
    expect(await falta.json()).toEqual({ error: "upload_missing" });
    expect(await fotosDe(g, ana.cookie)).toEqual([]);
  });

  it("no pasa de 10 fotos activas: ni al firmar ni al registrar (todo o nada)", async () => {
    const { ana, g, m } = await escenario("3");
    expect((await registrar(g, m, await subir(g, m, ana.cookie, 9), ana.cookie)).status).toBe(204);
    const dos = await call("/api/subidas/fotos", {
      body: { groupId: g, memoryId: m, files: [{ contentType: "image/webp", bytes: 1, thumbBytes: 1 }, { contentType: "image/webp", bytes: 1, thumbBytes: 1 }] },
      cookie: ana.cookie,
    });
    expect(await dos.json()).toEqual({ error: "too_many_photos" });

    // Dos subidas firmadas antes de llenar: la segunda en registrarse no cabe y no deja nada a medias
    const a = await subir(g, m, ana.cookie);
    const b = await subir(g, m, ana.cookie);
    expect((await registrar(g, m, a, ana.cookie)).status).toBe(204);
    expect(await (await registrar(g, m, b, ana.cookie)).json()).toEqual({ error: "too_many_photos" });
    expect(await fotosDe(g, ana.cookie)).toHaveLength(10);
  });
});

describe("portada, orden y borrado (R-MR-16, R-MR-18)", () => {
  it("mover a 0 la deja de portada y renumera 0..n; borrar es suave y no se puede DELETE", async () => {
    const { ana, g, m } = await escenario("4");
    const subidas = await subir(g, m, ana.cookie, 3);
    await registrar(g, m, subidas, ana.cookie);
    const [f0, f1, f2] = subidas.map((s) => s.photoId);

    expect((await call(`/api/g/${g}/fotos/${f2}`, { method: "PATCH", body: { position: 0 }, cookie: ana.cookie })).status).toBe(204);
    expect((await fotosDe(g, ana.cookie)).map((f) => [f.id, f.position])).toEqual([
      [f2, 0],
      [f0, 1],
      [f1, 2],
    ]);
    // Más allá del final: queda última
    await call(`/api/g/${g}/fotos/${f2}`, { method: "PATCH", body: { position: 9 }, cookie: ana.cookie });
    expect((await fotosDe(g, ana.cookie)).map((f) => f.id)).toEqual([f0, f1, f2]);

    expect((await call(`/api/g/${g}/fotos/${f0}`, { method: "PATCH", body: { deleted: true }, cookie: ana.cookie })).status).toBe(204);
    expect((await fotosDe(g, ana.cookie)).map((f) => f.id)).toEqual([f1, f2]);
    const fila = await env.DB.prepare("SELECT deleted_at IS NOT NULL AS borrada, deleted_by FROM memory_photos WHERE id = ?1").bind(f0).first();
    expect(fila).toEqual({ borrada: 1, deleted_by: ana.actor.userId });
    await expect(env.DB.prepare("DELETE FROM memory_photos WHERE id = ?1").bind(f0).run()).rejects.toThrow(/delete_forbidden/);

    // Restaurar vuelve al final; mover una borrada no existe
    expect((await call(`/api/g/${g}/fotos/${f0}`, { method: "PATCH", body: { deleted: false }, cookie: ana.cookie })).status).toBe(204);
    expect((await fotosDe(g, ana.cookie)).map((f) => f.id)).toEqual([f1, f2, f0]);
    await call(`/api/g/${g}/fotos/${f1}`, { method: "PATCH", body: { deleted: true }, cookie: ana.cookie });
    expect((await call(`/api/g/${g}/fotos/${f1}`, { method: "PATCH", body: { position: 0 }, cookie: ana.cookie })).status).toBe(404);
  });

  it("una foto de otro grupo no se puede mover ni borrar desde este (404)", async () => {
    const { ana, g, m } = await escenario("5");
    const [foto] = await subir(g, m, ana.cookie);
    await registrar(g, m, [foto], ana.cookie);
    const otro = await crearGrupo(ana.actor);
    for (const body of [{ position: 0 }, { deleted: true }]) {
      expect((await call(`/api/g/${otro}/fotos/${foto?.photoId}`, { method: "PATCH", body, cookie: ana.cookie })).status).toBe(404);
    }
  });
});

describe("firmar fotos (R-MR-17, AC-MR-08, AC-PL-05)", () => {
  it("firma miniatura o completa solo de fotos activas del grupo", async () => {
    const { ana, g, m } = await escenario("6");
    const [foto] = await subir(g, m, ana.cookie);
    await registrar(g, m, [foto], ana.cookie);
    const firmar = (variant: string, photoIds: unknown[]) => call("/api/fotos/firmar", { body: { groupId: g, photoIds, variant }, cookie: ana.cookie });

    const full = await (await firmar("full", [foto?.photoId, crypto.randomUUID()])).json<Record<string, string>>();
    expect(Object.keys(full)).toEqual([foto?.photoId]);
    expect(full[foto?.photoId ?? ""]).toContain(`${foto?.photoId}.webp`);
    const thumb = await (await firmar("thumb", [foto?.photoId])).json<Record<string, string>>();
    expect(thumb[foto?.photoId ?? ""]).toContain("_thumb.webp");
    expect((await firmar("full", Array.from({ length: 301 }, () => crypto.randomUUID()))).status).toBe(400);
  });

  it("quien no es integrante recibe 403 al firmar, subir, registrar o mover", async () => {
    const { ana, g, m } = await escenario("7");
    const [foto] = await subir(g, m, ana.cookie);
    await registrar(g, m, [foto], ana.cookie);
    const ajeno = await crearUsuario("ajeno.ft7@silklink.test");

    const pedidos = [
      call("/api/fotos/firmar", { body: { groupId: g, photoIds: [foto?.photoId], variant: "full" }, cookie: ajeno.cookie }),
      call("/api/subidas/fotos", { body: { groupId: g, memoryId: m, files: [{ contentType: "image/webp", bytes: 1, thumbBytes: 1 }] }, cookie: ajeno.cookie }),
      registrar(g, m, [foto], ajeno.cookie),
      call(`/api/g/${g}/fotos/${foto?.photoId}`, { method: "PATCH", body: { deleted: true }, cookie: ajeno.cookie }),
    ];
    for (const res of await Promise.all(pedidos)) expect(res.status).toBe(403);
    expect((await call("/api/fotos/firmar", { body: { groupId: g, photoIds: [foto?.photoId], variant: "full" } })).status).toBe(401);
  });
});

describe("portadas propias del catálogo (T-08)", () => {
  it("firma covers/{userId}/{uuid}.webp, o .jpg, y valida tipo y tamaño", async () => {
    const ana = await crearUsuario("ana.ft8@silklink.test");
    const res = await call("/api/subidas/portada", { body: { contentType: "image/webp", bytes: 1000 }, cookie: ana.cookie });
    const { key } = await res.json<{ key: string }>();
    expect(key).toMatch(new RegExp(`^covers/${ana.actor.userId}/[0-9a-f-]{36}\\.webp$`));
    const jpg = await (await call("/api/subidas/portada", { body: { contentType: "image/jpeg", bytes: 1000 }, cookie: ana.cookie })).json<{ key: string }>();
    expect(jpg.key.endsWith(".jpg")).toBe(true);
    for (const body of [{ contentType: "image/png", bytes: 1 }, { contentType: "image/webp", bytes: 2 * 1024 * 1024 }]) {
      expect((await call("/api/subidas/portada", { body, cookie: ana.cookie })).status).toBe(400);
    }
    expect((await call("/api/subidas/portada", { body: { contentType: "image/webp", bytes: 1 } })).status).toBe(401);
  });
});
