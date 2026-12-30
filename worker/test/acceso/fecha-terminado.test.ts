// Fecha de terminado de los items de la lista (T-97): se pone al marcar "done", se borra al salir y se cambia a
// mano solo si el item está terminado; solo integrantes y siempre dentro de su grupo.
import { describe, expect, it } from "vitest";
import { agregarIntegrante, call, crearGrupo, crearUsuario } from "../helpers";

type Item = { id: string; status: string; doneAt: number | null };

const uid = () => crypto.randomUUID().slice(0, 8);
const usuario = (nombre: string) => crearUsuario(`${nombre}.ft.${uid()}@silklink.test`, nombre);

async function pareja() {
  const ana = await usuario("ana");
  const beto = await usuario("beto");
  const g = await crearGrupo(ana.actor);
  await agregarIntegrante(g, beto.actor);
  return { ana, beto, g };
}

async function itemEnLista(g: string, cookie: string, title = "Oldboy") {
  const m = await call("/api/catalogo/manual", { body: { mediaType: "movie", title }, cookie });
  const { catalogItemId } = await m.json<{ catalogItemId: string }>();
  const a = await call(`/api/g/${g}/catalogo`, { body: { catalogItemId }, cookie });
  expect(a.status).toBe(201);
  return (await a.json<{ groupItemId: string }>()).groupItemId;
}

const cambiar = (g: string, gi: string, body: Record<string, unknown>, cookie: string) => call(`/api/g/${g}/catalogo/${gi}`, { method: "PATCH", body, cookie });

async function leer(g: string, gi: string, cookie: string) {
  const res = await call(`/api/g/${g}/catalogo?groupItemId=${gi}`, { cookie });
  expect(res.status).toBe(200);
  const item = (await res.json<{ items: Item[] }>()).items[0];
  if (!item) throw new Error("sin item");
  return item;
}

const DIA = 24 * 60 * 60 * 1000;

describe("Fecha de terminado (T-97)", () => {
  it("marcar terminado la guarda, repetirlo no la cambia y salir de terminado la borra", async () => {
    const { ana, beto, g } = await pareja();
    const gi = await itemEnLista(g, ana.cookie);
    expect((await leer(g, gi, ana.cookie)).doneAt).toBeNull();

    const antes = Date.now();
    expect((await cambiar(g, gi, { status: "done" }, beto.cookie)).status).toBeLessThan(300);
    const visto = (await leer(g, gi, ana.cookie)).doneAt;
    expect(visto).not.toBeNull();
    expect(visto ?? 0).toBeGreaterThanOrEqual(antes);

    await cambiar(g, gi, { status: "done" }, ana.cookie);
    expect((await leer(g, gi, ana.cookie)).doneAt).toBe(visto);

    await cambiar(g, gi, { status: "pending" }, ana.cookie);
    expect((await leer(g, gi, ana.cookie)).doneAt).toBeNull();
  });

  it("cualquier integrante cambia la fecha a mano si está terminado; si no, no cambia nada", async () => {
    const { ana, beto, g } = await pareja();
    const gi = await itemEnLista(g, ana.cookie);
    const fecha = Date.UTC(2024, 1, 14, 12);

    await cambiar(g, gi, { doneAt: fecha }, beto.cookie);
    expect((await leer(g, gi, ana.cookie)).doneAt).toBeNull();

    await cambiar(g, gi, { status: "done", doneAt: fecha }, beto.cookie);
    expect((await leer(g, gi, ana.cookie)).doneAt).toBe(fecha);

    const otra = Date.UTC(2023, 5, 1, 12);
    await cambiar(g, gi, { doneAt: otra }, ana.cookie);
    expect((await leer(g, gi, beto.cookie)).doneAt).toBe(otra);
  });

  it("una fecha futura no se acepta", async () => {
    const { ana, g } = await pareja();
    const gi = await itemEnLista(g, ana.cookie);
    await cambiar(g, gi, { status: "done" }, ana.cookie);
    const res = await cambiar(g, gi, { doneAt: Date.now() + 3 * DIA }, ana.cookie);
    expect(res.status).toBe(400);
  });

  it("alguien de otro grupo no cambia la fecha, ni con el id de un item de otro grupo", async () => {
    const { ana, g } = await pareja();
    const gi = await itemEnLista(g, ana.cookie);
    await cambiar(g, gi, { status: "done" }, ana.cookie);
    const visto = (await leer(g, gi, ana.cookie)).doneAt;

    const eva = await usuario("eva");
    const otro = await crearGrupo(eva.actor);
    expect((await cambiar(g, gi, { doneAt: Date.UTC(2020, 0, 1) }, eva.cookie)).status).toBe(403);
    expect((await cambiar(otro, gi, { doneAt: Date.UTC(2020, 0, 1) }, eva.cookie)).status).toBe(404);
    expect((await leer(g, gi, ana.cookie)).doneAt).toBe(visto);
  });
});
