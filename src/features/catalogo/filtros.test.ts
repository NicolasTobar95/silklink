import { describe, expect, it } from "vitest";
import { SIN_FILTROS, cuantosFiltros, cumpleFiltros, filtrosAParams, generosDe, leerFiltros, type Filtrable } from "./filtros";

// T-70: filtros de las listas (género, mi nota, promedio del grupo y quién lo agregó).

const items: (Filtrable & { id: string })[] = [
  { id: "a", genres: ["Acción", "Aventura"], myRating: 4, groupAvg: 4.3, addedBy: "ana", tags: [{ label: "SOLOS" }] },
  { id: "b", genres: ["Drama"], myRating: null, groupAvg: 3, addedBy: "beto", tags: [{ label: "Remote Play" }, { label: "Solos" }] },
  { id: "c", genres: ["Action & Adventure"], myRating: null, groupAvg: null, addedBy: "beto" },
  { id: "d", genres: ["Shooter"], myRating: 5, groupAvg: 5, addedBy: "ana" },
];
const ids = (f: Partial<typeof SIN_FILTROS>) => items.filter(cumpleFiltros({ ...SIN_FILTROS, ...f })).map((i) => i.id);

describe("filtros de las listas", () => {
  it("sin filtros deja todo", () => {
    expect(ids({})).toEqual(["a", "b", "c", "d"]);
  });

  it("género: cualquiera de los elegidos, también desde los combinados de la TV", () => {
    expect(ids({ generos: ["accion"] })).toEqual(["a", "c"]);
    expect(ids({ generos: ["drama", "disparos"] })).toEqual(["b", "d"]);
  });

  it("mi nota, promedio del grupo y quién lo agregó; se combinan", () => {
    expect(ids({ mia: "si" })).toEqual(["a", "d"]);
    expect(ids({ mia: "no" })).toEqual(["b", "c"]);
    expect(ids({ juntos: 4 })).toEqual(["a", "d"]);
    expect(ids({ por: "beto" })).toEqual(["b", "c"]);
    expect(ids({ por: "ana", juntos: 4.5 })).toEqual(["d"]);
  });

  it("etiquetas del grupo: cualquiera de las elegidas, sin importar mayúsculas (R-CA-33)", () => {
    expect(ids({ etiquetas: ["solos"] })).toEqual(["a", "b"]);
    expect(ids({ etiquetas: ["remote play"] })).toEqual(["b"]);
    expect(ids({ etiquetas: ["otra"] })).toEqual([]);
  });

  it("ida y vuelta por la URL; valores inválidos se ignoran", () => {
    const f = { generos: ["accion", "drama"], mia: "no" as const, juntos: 4, por: "ana", etiquetas: ["solos", "remote play"] };
    const p = new URLSearchParams(Object.entries(filtrosAParams(f)).filter((e): e is [string, string] => e[1] !== null));
    expect(leerFiltros(p)).toEqual(f);
    expect(cuantosFiltros(f)).toBe(5);
    expect(leerFiltros(new URLSearchParams("mia=quizas&juntos=2"))).toEqual(SIN_FILTROS);
  });

  it("los géneros para elegir salen de la lista, sin repetir y por nombre", () => {
    expect(generosDe(items).map((g) => g.label)).toEqual(["Acción", "Aventura", "Disparos", "Drama"]);
  });
});
