import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Poster, posterPlaceholder, posterSrcSet } from "./Poster";

afterEach(cleanup);

describe("Poster (sistema-visual.md §7.17)", () => {
  it("TMDB ofrece w185 y w500 en el srcset; otras fuentes no", () => {
    expect(posterSrcSet("https://image.tmdb.org/t/p/w500/abc.jpg")).toBe(
      "https://image.tmdb.org/t/p/w185/abc.jpg 185w, https://image.tmdb.org/t/p/w500/abc.jpg 500w",
    );
    expect(posterSrcSet("https://images.igdb.com/igdb/image/upload/t_cover_big/co64.jpg")).toBeUndefined();
  });

  it("el color sin imagen depende solo del título", () => {
    expect(posterPlaceholder("Aftersun")).toBe(posterPlaceholder("Aftersun"));
    const colores = new Set(["Aftersun", "Dune", "Past Lives", "Perfect Days", "Superman", "Amélie", "Frieren"].map(posterPlaceholder));
    expect(colores.size).toBeGreaterThan(1);
  });

  it("imagen perezosa con medidas fijas; si no carga, bloque con el título", () => {
    render(<Poster title="Superman" src="https://image.tmdb.org/t/p/w500/s.jpg" width={84} height={124} />);
    const img = screen.getByRole("img", { name: "Póster de Superman" });
    expect(img.tagName).toBe("IMG");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("width")).toBe("84");
    fireEvent.error(img);
    const bloque = screen.getByRole("img", { name: "Póster de Superman" });
    expect(bloque.tagName).toBe("DIV");
    expect(bloque.textContent).toBe("Superman");
  });
});
