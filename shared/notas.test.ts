import { describe, expect, it } from "vitest";
import { formatRating, igdbTo5, isValidRating, ratingFromTap, starStates, tmdbTo5 } from "./notas";

describe("notas (patrones §9)", () => {
  it("valida de 0,5 a 5 en pasos de 0,5", () => {
    expect([0.5, 1, 3.5, 5].every(isValidRating)).toBe(true);
    expect([0, 4.3, 5.5, -1, Number.NaN].some(isValidRating)).toBe(false);
  });

  it("normaliza TMDB e IGDB a un decimal (AC-CA-07)", () => {
    expect(igdbTo5(87)).toBe(4.4);
    expect(tmdbTo5(7.2)).toBe(3.6);
  });

  it("muestra coma decimal y dibuja medias estrellas", () => {
    expect(formatRating(4.5)).toBe("4,5");
    expect(formatRating(4)).toBe("4");
    expect(starStates(3.5)).toEqual(["full", "full", "full", "half", "empty"]);
    expect(ratingFromTap(4, 0.3)).toBe(3.5);
    expect(ratingFromTap(4, 0.7)).toBe(4);
  });
});
