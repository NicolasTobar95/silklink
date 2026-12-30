// T-101: el buscador de la lista busca en título, géneros y etiquetas, sin mayúsculas ni tildes.
import { describe, expect, it } from "vitest";
import { coincide, normalizar } from "./buscar";

const item = (title: string, genres: string[] = [], tags: string[] = []) => ({ item: { title, genres }, tags: tags.map((label) => ({ label })) });

describe("buscador (T-101)", () => {
  it("normaliza mayúsculas y tildes", () => {
    expect(normalizar("  Acción ÉPICA ")).toBe("accion epica");
  });

  it("sin texto deja pasar todo", () => {
    expect(coincide("   ")(item("Amelie"))).toBe(true);
  });

  it("busca en el título sin importar tildes", () => {
    expect(coincide("melodia")(item("Melodía del Mal"))).toBe(true);
    expect(coincide("amelie")(item("Melodía del Mal"))).toBe(false);
  });

  it("busca en los géneros, también por su nombre en español", () => {
    expect(coincide("accion")(item("Duro de matar", ["Action"]))).toBe(true);
    expect(coincide("terror")(item("Alien", ["Horror"]))).toBe(true);
  });

  it("busca en las etiquetas", () => {
    expect(coincide("finde")(item("Amelie", [], ["Para el finde"]))).toBe(true);
  });

  it("cada palabra tiene que aparecer en algún lado", () => {
    const peli = item("Amelie", ["Comedia"], ["finde"]);
    expect(coincide("amelie comedia")(peli)).toBe(true);
    expect(coincide("amelie terror")(peli)).toBe(false);
  });
});
