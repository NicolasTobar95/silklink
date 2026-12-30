import { describe, expect, it } from "vitest";
import { cuandoTexto, cumplen, escribirFiltros, itemsVinculados, leerFiltros, matchesFilters, SIN_FILTROS, type Filtros } from "./filtros";
import type { Link, Memory } from "./queries";

const mem = (p: Partial<Memory>): Memory => ({
  id: "m",
  title: "Viaje a Pucón",
  body: "Volcán y termas",
  happenedOn: "2024-03-10",
  happenedPrecision: "day",
  posX: 0,
  posY: 0,
  createdBy: "ana",
  updatedBy: "ana",
  createdAt: 0,
  updatedAt: 0,
  ...p,
});
const link = (p: Partial<Link>): Link => ({ id: "l", memoryId: "m", groupItemId: null, placeText: null, item: null, ...p });
const f = (p: Partial<Filtros>): Filtros => ({ ...SIN_FILTROS, ...p });

describe("matchesFilters (R-MR-25)", () => {
  it("sin filtros, todo cumple", () => {
    expect(matchesFilters(mem({}), [], SIN_FILTROS)).toBe(true);
  });

  it("autor: created_by está en la lista", () => {
    expect(matchesFilters(mem({}), [], f({ quien: ["ana"] }))).toBe(true);
    expect(matchesFilters(mem({}), [], f({ quien: ["beto"] }))).toBe(false);
    expect(matchesFilters(mem({}), [], f({ quien: ["beto", "ana"] }))).toBe(true);
    expect(matchesFilters(mem({ createdBy: null }), [], f({ quien: ["ana"] }))).toBe(false);
  });

  it("rango por mes sobre happened_on, inclusive", () => {
    expect(matchesFilters(mem({}), [], f({ desde: "2024-03" }))).toBe(true);
    expect(matchesFilters(mem({}), [], f({ desde: "2024-04" }))).toBe(false);
    expect(matchesFilters(mem({}), [], f({ hasta: "2024-03" }))).toBe(true);
    expect(matchesFilters(mem({}), [], f({ hasta: "2024-02" }))).toBe(false);
    expect(matchesFilters(mem({}), [], f({ desde: "2024-01", hasta: "2024-12" }))).toBe(true);
  });

  it("un recuerdo con precisión de año entra en cualquier mes de ese año", () => {
    const anual = mem({ happenedOn: "2023-01-01", happenedPrecision: "year" });
    expect(matchesFilters(anual, [], f({ desde: "2023-06", hasta: "2023-06" }))).toBe(true);
    expect(matchesFilters(anual, [], f({ desde: "2024-01" }))).toBe(false);
  });

  it("item vinculado", () => {
    const links = [link({ groupItemId: "gi1" })];
    expect(matchesFilters(mem({}), links, f({ item: "gi1" }))).toBe(true);
    expect(matchesFilters(mem({}), links, f({ item: "gi2" }))).toBe(false);
    expect(matchesFilters(mem({}), [], f({ item: "gi1" }))).toBe(false);
  });

  it("texto en título y cuerpo, sin mayúsculas ni tildes", () => {
    expect(matchesFilters(mem({}), [], f({ q: "pucon" }))).toBe(true);
    expect(matchesFilters(mem({}), [], f({ q: "VOLCAN" }))).toBe(true);
    expect(matchesFilters(mem({}), [], f({ q: "playa" }))).toBe(false);
  });

  it("todos los filtros a la vez se combinan con Y", () => {
    const links = [link({ groupItemId: "gi1" })];
    expect(matchesFilters(mem({}), links, f({ quien: ["ana"], desde: "2024-01", item: "gi1", q: "termas" }))).toBe(true);
    expect(matchesFilters(mem({}), links, f({ quien: ["ana"], desde: "2024-01", item: "gi1", q: "playa" }))).toBe(false);
  });
});

describe("filtros en la URL", () => {
  it("ida y vuelta sin tocar los demás parámetros; ignora meses inválidos", () => {
    const p = new URLSearchParams("r=abc&vista=lista");
    escribirFiltros(p, f({ quien: ["a", "b"], desde: "2024-01", hasta: "2024-12", item: "gi", q: "asado" }));
    expect(p.get("r")).toBe("abc");
    expect(leerFiltros(p)).toEqual({ quien: ["a", "b"], desde: "2024-01", hasta: "2024-12", item: "gi", q: "asado" });
    escribirFiltros(p, SIN_FILTROS);
    expect(p.toString()).toBe("r=abc&vista=lista");
    expect(leerFiltros(new URLSearchParams("desde=2024-13&hasta=abc")).desde).toBeNull();
  });

  it("cumplen: null sin filtros, si no el conjunto de ids", () => {
    const ms = [mem({ id: "a" }), mem({ id: "b", createdBy: "beto" })];
    expect(cumplen(ms, new Map(), SIN_FILTROS)).toBeNull();
    expect(cumplen(ms, new Map(), f({ quien: ["beto"] }))).toEqual(new Set(["b"]));
  });

  it("items vinculados sin repetir ni los quitados de la lista", () => {
    const byMemory = new Map([
      ["a", [link({ groupItemId: "g1", item: { title: "Dune", mediaType: "movie", removed: false } })]],
      ["b", [link({ groupItemId: "g1", item: { title: "Dune", mediaType: "movie", removed: false } }), link({ groupItemId: "g2", item: { title: "Amélie", mediaType: "movie", removed: true } })]],
    ]);
    expect(itemsVinculados(byMemory)).toEqual([{ id: "g1", title: "Dune" }]);
  });

  it("texto del chip Cuándo", () => {
    expect(cuandoTexto({ desde: "2024-03", hasta: null })).toBe("desde mar 2024");
    expect(cuandoTexto({ desde: null, hasta: "2024-12" })).toBe("hasta dic 2024");
    expect(cuandoTexto({ desde: "2024-03", hasta: "2024-12" })).toBe("mar 2024 – dic 2024");
    expect(cuandoTexto({ desde: "2024-03", hasta: "2024-03" })).toBe("mar 2024");
    expect(cuandoTexto({ desde: null, hasta: null })).toBeNull();
  });
});
