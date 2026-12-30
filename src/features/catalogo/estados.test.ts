import { describe, expect, it } from "vitest";
import { emptySection, libraryStatusLabel, sectionTitle, statusLabel } from "./estados";

describe("etiquetas de estado (spec 03)", () => {
  it("usa el género del tipo", () => {
    expect(statusLabel("pending", "movie")).toBe("Pendiente");
    expect(statusLabel("in_progress", "series")).toBe("Viendo");
    expect(statusLabel("in_progress", "game")).toBe("Jugando");
    expect(statusLabel("done", "movie")).toBe("Vista");
    expect(statusLabel("done", "series")).toBe("Vista");
    expect(statusLabel("done", "anime")).toBe("Visto");
    expect(statusLabel("done", "game")).toBe("Jugado");
  });

  it("\"Sin estado\" solo en la biblioteca", () => {
    expect(libraryStatusLabel(null, "movie")).toBe("Sin estado");
    expect(libraryStatusLabel(null, "game")).toBe("Sin estado");
    expect(libraryStatusLabel("done", "anime")).toBe("Visto");
    expect(libraryStatusLabel("in_progress", "game")).toBe("Jugando");
  });

  it("títulos de sección y vacíos", () => {
    expect(sectionTitle("done", "movie")).toBe("Vistas");
    expect(sectionTitle("done", "game")).toBe("Jugados");
    expect(sectionTitle("pending", "anime")).toBe("Pendientes");
    expect(emptySection("pending", "movie").text).toBe("Agreguen algo para ver juntos.");
    expect(emptySection("done", "movie").title).toBe("Todavía nada visto");
  });
});
