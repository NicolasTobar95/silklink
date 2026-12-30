// T-100: al cambiar un item se pide solo ese item y se pone en las listas cargadas del grupo, en su lugar.
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GroupItemsResponse } from "@shared/api";
import { qk } from "@/lib/query";

const api = vi.fn();
vi.mock("@/lib/api", () => ({ api: (...args: unknown[]) => api(...args) }));

const { empezarCambio, itemDeEtiqueta, refrescarItem, refrescarPorCatalogo, terminarCambio } = await import("./refrescar");

type Item = GroupItemsResponse["items"][number];

const item = (id: string, updatedAt: number, mediaType: "movie" | "game" = "movie", catalogId = `ci-${id}`): Item => ({
  id,
  status: "pending",
  doneAt: null,
  updatedAt,
  customImageUrl: null,
  item: { id: catalogId, source: "manual", externalId: id, mediaType, title: id, year: null, genres: [], globalRating5: null, imageUrl: null },
  ratings: [],
  groupAvg: null,
  myRating: null,
  myCustom: null,
  addedBy: "ana",
  tags: id === "b" ? [{ id: "tag-1", label: "finde" }] : [],
});

const ids = (qc: QueryClient, key: readonly unknown[]) => qc.getQueryData<GroupItemsResponse>(key)?.items.map((i) => i.id);

function cliente() {
  const qc = new QueryClient();
  qc.setQueryData(qk.catalog("g", "movie"), { items: [item("a", 30), item("b", 20), item("c", 10)] });
  qc.setQueryData(qk.catalog("g", "game"), { items: [item("z", 5, "game")] });
  return qc;
}

afterEach(() => api.mockReset());

describe("refrescarItem (T-100)", () => {
  it("pide solo ese item y lo sube a su lugar por fecha de actualización", async () => {
    const qc = cliente();
    api.mockResolvedValue({ items: [{ ...item("c", 40), status: "done" }] });
    await refrescarItem(qc, "g", "c");
    expect(api).toHaveBeenCalledWith("/api/g/g/catalogo?groupItemId=c");
    expect(ids(qc, qk.catalog("g", "movie"))).toEqual(["c", "a", "b"]);
    expect(qc.getQueryData<GroupItemsResponse>(qk.catalog("g", "movie"))?.items[0]?.status).toBe("done");
    // La lista de otro tipo no lo recibe
    expect(ids(qc, qk.catalog("g", "game"))).toEqual(["z"]);
  });

  it("si ya no está en la lista (quitado), lo saca", async () => {
    const qc = cliente();
    api.mockResolvedValue({ items: [] });
    await refrescarItem(qc, "g", "b");
    expect(ids(qc, qk.catalog("g", "movie"))).toEqual(["a", "c"]);
  });

  it("un item nuevo entra en la lista de su tipo", async () => {
    const qc = cliente();
    api.mockResolvedValue({ items: [item("n", 50, "game")] });
    await refrescarItem(qc, "g", "n");
    expect(ids(qc, qk.catalog("g", "game"))).toEqual(["n", "z"]);
    expect(ids(qc, qk.catalog("g", "movie"))).toEqual(["a", "b", "c"]);
  });

  it("si falla, vuelve a pedir la lista entera", async () => {
    const qc = cliente();
    const invalidar = vi.spyOn(qc, "invalidateQueries");
    api.mockRejectedValue(new Error("red"));
    await refrescarItem(qc, "g", "a");
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["group", "g", "catalog"] });
  });

  it("sin listas cargadas no pide nada", async () => {
    await refrescarItem(new QueryClient(), "g", "a");
    expect(api).not.toHaveBeenCalled();
  });

  it("una nota refresca las filas de ese item del catálogo, y se encuentra el item de una etiqueta", async () => {
    const qc = cliente();
    api.mockResolvedValue({ items: [item("b", 20)] });
    refrescarPorCatalogo(qc, "ci-b");
    await vi.waitFor(() => expect(api).toHaveBeenCalledWith("/api/g/g/catalogo?groupItemId=b"));
    expect(api).toHaveBeenCalledTimes(1);
    expect(itemDeEtiqueta(qc, "g", "tag-1")).toBe("b");
    expect(itemDeEtiqueta(qc, "g", "otra")).toBeNull();
  });

  it("con un cambio mío en curso espera, y una respuesta que llega durante un cambio no pisa lo que se ve", async () => {
    const qc = new QueryClient();
    qc.setQueryData(qk.catalog("g2", "movie"), { items: [item("a", 30)] });
    // Llega mientras hay un cambio en curso: no se pide todavía
    empezarCambio("g2");
    await refrescarItem(qc, "g2", "a");
    expect(api).not.toHaveBeenCalled();
    api.mockResolvedValue({ items: [{ ...item("a", 60), status: "done" }] });
    terminarCambio(qc, "g2");
    await vi.waitFor(() => expect(qc.getQueryData<GroupItemsResponse>(qk.catalog("g2", "movie"))?.items[0]?.status).toBe("done"));

    // La respuesta vuelve cuando ya empezó otro cambio: se descarta y se pide de nuevo al terminar
    let soltar: (v: unknown) => void = () => {};
    api.mockReset();
    api.mockImplementationOnce(() => new Promise((r) => (soltar = r))).mockResolvedValue({ items: [{ ...item("a", 90), status: "watching" }] });
    const pedido = refrescarItem(qc, "g2", "a");
    empezarCambio("g2");
    soltar({ items: [{ ...item("a", 70), status: "pending" }] });
    await pedido;
    expect(qc.getQueryData<GroupItemsResponse>(qk.catalog("g2", "movie"))?.items[0]?.status).toBe("done");
    terminarCambio(qc, "g2");
    await vi.waitFor(() => expect(qc.getQueryData<GroupItemsResponse>(qk.catalog("g2", "movie"))?.items[0]?.status).toBe("watching"));
  });
});
