import { describe, expect, it } from "vitest";
import { acercar, areaFuente, centrado, limitar } from "./recorte";

const ancha = { width: 2000, height: 1000, viewport: 200 };

describe("recorte del avatar", () => {
  it("centrado: la imagen cubre el visor y el recorte es el cuadrado del medio", () => {
    const e = centrado(ancha);
    expect(e).toEqual({ zoom: 1, x: -100, y: 0 });
    expect(areaFuente(e, ancha)).toEqual({ sx: 500, sy: 0, size: 1000 });
  });

  it("no deja ver bordes vacíos al mover", () => {
    expect(limitar({ x: 50, y: 30, zoom: 1 }, ancha)).toEqual({ x: 0, y: 0, zoom: 1 });
    expect(limitar({ x: -500, y: -30, zoom: 1 }, ancha)).toEqual({ x: -200, y: 0, zoom: 1 });
    expect(limitar({ x: 0, y: 0, zoom: 9 }, ancha).zoom).toBe(3);
  });

  it("acercar mantiene el centro del visor", () => {
    const e = acercar(centrado(ancha), 2, ancha);
    expect(e.zoom).toBe(2);
    const { sx, sy, size } = areaFuente(e, ancha);
    expect(sx + size / 2).toBeCloseTo(1000);
    expect(sy + size / 2).toBeCloseTo(500);
    expect(size).toBeCloseTo(500);
  });
});
