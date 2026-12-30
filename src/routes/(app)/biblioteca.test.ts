import { describe, expect, it } from "vitest";
import type { LibraryResponse } from "@shared/api";
import type { ItemStatus } from "@shared/enums";
import { SIN_FILTROS } from "@/features/catalogo/filtros";
import { cumple } from "./biblioteca";

// D5 / R-CA-12, T-68, T-70: pestañas de estado y "Evaluadas" (con nota, tenga o no estado).

type Item = LibraryResponse["items"][number];
const item = (id: string, status: Item["status"], rating: number | null): Item => ({
  catalogItemId: id,
  status,
  rating,
  ratingCustom: null,
  customImageUrl: null,
  updatedAt: 1,
  item: { id, source: "manual", externalId: "", mediaType: "movie", title: id, year: null, genres: [], globalRating5: null, imageUrl: null },
});

const items = [item("a", "pending", null), item("b", "done", 4), item("c", null, 3.5), item("d", "in_progress", null)];
const ids = (estado: ItemStatus | null, evaluadas = false) =>
  items.filter(cumple(estado, { ...SIN_FILTROS, mia: evaluadas ? "si" : null })).map((i) => i.catalogItemId);

describe("filtros de Mi biblioteca", () => {
  it("cada pestaña deja lo suyo; Todos incluye los sin estado", () => {
    expect(ids(null)).toEqual(["a", "b", "c", "d"]);
    expect(ids("pending")).toEqual(["a"]);
    expect(ids("in_progress")).toEqual(["d"]);
    expect(ids("done")).toEqual(["b"]);
  });

  it("Evaluadas: con nota, con o sin estado, y se combina con la pestaña", () => {
    expect(ids(null, true)).toEqual(["b", "c"]);
    expect(ids("done", true)).toEqual(["b"]);
    expect(ids("pending", true)).toEqual([]);
  });
});
