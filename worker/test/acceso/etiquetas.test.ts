// Etiquetas del grupo en los items de la lista (T-93, R-CA-31..33): solo integrantes, siempre dentro de su grupo.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { agregarIntegrante, call, crearGrupo, crearUsuario } from "../helpers";

type Item = { id: string; tags: { id: string; label: string }[] };

const uid = () => crypto.randomUUID().slice(0, 8);
const usuario = (nombre: string) => crearUsuario(`${nombre}.et.${uid()}@silklink.test`, nombre);

async function pareja() {
  const ana = await usuario("ana");
  const beto = await usuario("beto");
  const g = await crearGrupo(ana.actor);
  await agregarIntegrante(g, beto.actor);
  return { ana, beto, g };
}

async function itemEnLista(g: string, cookie: string, title = "Valheim") {
  const m = await call("/api/catalogo/manual", { body: { mediaType: "game", title }, cookie });
  const { catalogItemId } = await m.json<{ catalogItemId: string }>();
  const a = await call(`/api/g/${g}/catalogo`, { body: { catalogItemId }, cookie });
  expect(a.status).toBe(201);
  return (await a.json<{ groupItemId: string }>()).groupItemId;
}

const etiquetar = (g: string, gi: string, label: string, cookie: string) => call(`/api/g/${g}/catalogo/${gi}/etiquetas`, { body: { label }, cookie });
const quitar = (g: string, tag: string, cookie: string) => call(`/api/g/${g}/etiquetas/${tag}`, { method: "PATCH", body: { deleted: true }, cookie });

async function etiquetas(g: string, gi: string, cookie: string) {
  const res = await call(`/api/g/${g}/catalogo?groupItemId=${gi}`, { cookie });
  expect(res.status).toBe(200);
  return (await res.json<{ items: Item[] }>()).items[0]?.tags.map((t) => t.label);
}

describe("Etiquetas del grupo (R-CA-31..33)", () => {
  it("cualquier integrante agrega y quita; ambos las ven en la lista, en el orden en que se pusieron", async () => {
    const { ana, beto, g } = await pareja();
    const gi = await itemEnLista(g, ana.cookie);
    const solos = await etiquetar(g, gi, "  SOLOS ", ana.cookie);
    expect(solos.status).toBe(201);
    const { id } = await solos.json<{ id: string }>();
    expect((await etiquetar(g, gi, "Remote Play", beto.cookie)).status).toBe(201);
    expect(await etiquetas(g, gi, beto.cookie)).toEqual(["SOLOS", "Remote Play"]);
    expect((await quitar(g, id, beto.cookie)).status).toBe(204);
    expect(await etiquetas(g, gi, ana.cookie)).toEqual(["Remote Play"]);
    // Borrado suave: la fila sigue en la base
    const row = await env.DB.prepare("SELECT deleted_at, deleted_by FROM group_item_tags WHERE id = ?1").bind(id).first();
    expect(row).toMatchObject({ deleted_by: beto.actor.userId });
    expect(row?.deleted_at).not.toBeNull();
  });

  it("la misma etiqueta (sin importar mayúsculas) no se repite: devuelve la existente", async () => {
    const { ana, beto, g } = await pareja();
    const gi = await itemEnLista(g, ana.cookie);
    const a = await (await etiquetar(g, gi, "Survival", ana.cookie)).json<{ id: string }>();
    const b = await etiquetar(g, gi, "survival", beto.cookie);
    expect(b.status).toBe(201);
    expect((await b.json<{ id: string }>()).id).toBe(a.id);
    expect(await etiquetas(g, gi, ana.cookie)).toEqual(["Survival"]);
    // Quitada, se puede volver a poner
    await quitar(g, a.id, ana.cookie);
    expect((await etiquetar(g, gi, "survival", ana.cookie)).status).toBe(201);
    expect(await etiquetas(g, gi, ana.cookie)).toEqual(["survival"]);
  });

  it("valida el texto: de 1 a 40 caracteres", async () => {
    const { ana, g } = await pareja();
    const gi = await itemEnLista(g, ana.cookie);
    for (const label of ["", "   ", "x".repeat(41)]) expect((await etiquetar(g, gi, label, ana.cookie)).status, label).toBe(400);
  });

  it("como máximo 20 etiquetas activas por item", async () => {
    const { ana, g } = await pareja();
    const gi = await itemEnLista(g, ana.cookie);
    for (let i = 1; i <= 20; i++) expect((await etiquetar(g, gi, `e${i}`, ana.cookie)).status).toBe(201);
    const res = await etiquetar(g, gi, "e21", ana.cookie);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "too_many_tags" });
  });

  it("quien no es integrante no ve ni toca las etiquetas; los ids de otro grupo no coinciden", async () => {
    const { ana, g } = await pareja();
    const intruso = await usuario("eva");
    const otro = await crearGrupo(intruso.actor);
    const gi = await itemEnLista(g, ana.cookie);
    const { id } = await (await etiquetar(g, gi, "SOLOS", ana.cookie)).json<{ id: string }>();
    expect((await etiquetar(g, gi, "hackeo", intruso.cookie)).status).toBe(403);
    expect((await quitar(g, id, intruso.cookie)).status).toBe(403);
    // Desde su propio grupo, con ids del grupo de Ana: no encuentra nada
    expect((await etiquetar(otro, gi, "hackeo", intruso.cookie)).status).toBe(404);
    expect((await quitar(otro, id, intruso.cookie)).status).toBe(404);
    expect(await etiquetas(g, gi, ana.cookie)).toEqual(["SOLOS"]);
  });

  it("no se etiqueta un item quitado de la lista; sus etiquetas vuelven al restaurarlo", async () => {
    const { ana, g } = await pareja();
    const gi = await itemEnLista(g, ana.cookie);
    await etiquetar(g, gi, "SOLOS", ana.cookie);
    await call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body: { deleted: true }, cookie: ana.cookie });
    expect((await etiquetar(g, gi, "otra", ana.cookie)).status).toBe(404);
    await call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body: { deleted: false }, cookie: ana.cookie });
    expect(await etiquetas(g, gi, ana.cookie)).toEqual(["SOLOS"]);
  });

  it("DB-T07: la base rechaza una etiqueta de un item de otro grupo", async () => {
    const { ana, g } = await pareja();
    const otro = await crearGrupo(ana.actor);
    const gi = await itemEnLista(g, ana.cookie);
    const insert = env.DB.prepare(
      "INSERT INTO group_item_tags (id, group_id, group_item_id, label, created_by, created_at, updated_at) VALUES (?1, ?2, ?3, 'x', ?4, 1, 1)",
    ).bind(crypto.randomUUID(), otro, gi, ana.actor.userId);
    await expect(insert.run()).rejects.toThrow(/group_mismatch/);
  });
});
