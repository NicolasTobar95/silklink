import { describe, expect, it } from "vitest";
import { generos } from "./generos";

// T-69: el mismo género tiene la misma etiqueta y color en TMDB (español), la TV combinada y IGDB (inglés).

const labels = (n: string[]) => generos(n).map((g) => g.label);

describe("generos", () => {
  it("agrupa español e inglés en el mismo género y color", () => {
    const [tmdb] = generos(["Aventura"]);
    const [igdb] = generos(["Adventure"]);
    expect(tmdb).toEqual(igdb);
    expect(tmdb?.className).toBe("bg-genre-aventura");
  });

  it("separa los combinados de la TV y no repite", () => {
    expect(labels(["Action & Adventure", "Aventura", "Sci-Fi & Fantasy"])).toEqual(["Acción", "Aventura", "Ciencia ficción", "Fantasía"]);
  });

  it("traduce los de IGDB y respeta los nombres con & propios", () => {
    expect(labels(["Role-playing (RPG)", "Shooter", "Card & Board Game", "Hack and slash/Beat 'em up"])).toEqual(["Rol", "Disparos", "Cartas y tablero", "Lucha"]);
  });

  it("un género desconocido conserva su nombre y siempre el mismo color", () => {
    const [a] = generos(["Ciberpunk"]);
    const [b] = generos([" ciberpunk "]);
    expect(a?.label).toBe("Ciberpunk");
    expect(a?.className).toBe(b?.className);
    expect(a?.className).toMatch(/^bg-genre-/);
  });
});
