import { afterEach, describe, expect, it, vi } from "vitest";
import { formatMemoryDate } from "@/lib/fechas";
import { GAP, groupByYear, loadViewport, memberColor, nearestByDate, nodeRotation, placeNewNode, saveViewport, searchMemories, splitLastWord } from "./mapa";
import type { Memory } from "./queries";

const memoria = (id: string, happenedOn: string, title = id, body = ""): Memory => ({
  id,
  title,
  body,
  happenedOn,
  happenedPrecision: "day",
  posX: 0,
  posY: 0,
  createdBy: null,
  updatedBy: null,
  createdAt: 0,
  updatedAt: 0,
});

describe("rotación y color (patrones §12.1)", () => {
  it("la rotación es determinística y va de −4 a 4", () => {
    const ids = Array.from({ length: 200 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    for (const id of ids) {
      expect(nodeRotation(id)).toBe(nodeRotation(id));
      expect(nodeRotation(id)).toBeGreaterThanOrEqual(-4);
      expect(nodeRotation(id)).toBeLessThanOrEqual(4);
    }
    expect(new Set(ids.map(nodeRotation)).size).toBeGreaterThan(5);
  });

  it("el color vuelve a empezar después del octavo integrante", () => {
    expect(memberColor(0)).toBe("var(--color-member-1)");
    expect(memberColor(8)).toBe("var(--color-member-1)");
    expect(memberColor(3)).toBe("var(--color-member-4)");
  });
});

describe("fecha del recuerdo (R-MR-02)", () => {
  it("no se corre de día y respeta la precisión", () => {
    expect(formatMemoryDate("2024-02-14", "day")).toBe("Miércoles 14 de febrero, 2024");
    expect(formatMemoryDate("2024-02-14", "day", "short")).toBe("14 feb 2024");
    expect(formatMemoryDate("2024-02-01", "month")).toBe("Febrero de 2024");
    expect(formatMemoryDate("2022-11-01", "month", "short")).toBe("Nov 2022");
    expect(formatMemoryDate("2023-01-01", "year", "short")).toBe("2023");
  });

  it("en America/Santiago tampoco se corre, ni el día del cambio de hora (medianoche que no existe)", () => {
    vi.stubEnv("TZ", "America/Santiago");
    try {
      expect(formatMemoryDate("2024-09-08", "day", "short")).toBe("8 sep 2024");
      expect(formatMemoryDate("2024-04-07", "day", "short")).toBe("7 abr 2024");
      expect(formatMemoryDate("2024-01-01", "day", "short")).toBe("1 ene 2024");
      expect(formatMemoryDate("2024-09-01", "month", "short")).toBe("Sep 2024");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("lista por año (C2)", () => {
  it("agrupa por año descendente, el más nuevo primero", () => {
    const years = groupByYear([memoria("a", "2022-03-01"), memoria("b", "2024-02-14"), memoria("c", "2022-11-05")]);
    expect(years.map((y) => [y.year, y.memories.map((m) => m.id)])).toEqual([
      ["2024", ["b"]],
      ["2022", ["c", "a"]],
    ]);
  });

  it("busca en título y texto sin mayúsculas ni tildes", () => {
    const list = [memoria("a", "2024-01-01", "Viaje a Pucón"), memoria("b", "2024-01-01", "Cine", "Vimos a CHIHIRO"), memoria("c", "2024-01-01", "Otro")];
    expect(searchMemories(list, "pucon").map((m) => m.id)).toEqual(["a"]);
    expect(searchMemories(list, "chihiro").map((m) => m.id)).toEqual(["b"]);
    expect(searchMemories(list, "  ")).toHaveLength(3);
  });
});

describe("vista guardada (R-MR-12)", () => {
  afterEach(() => localStorage.clear());

  it("guarda y lee por grupo; lo roto vale como no guardado", () => {
    expect(loadViewport("g1")).toBeNull();
    saveViewport("g1", { x: 10.4, y: -3.6, zoom: 0.75 });
    expect(loadViewport("g1")).toEqual({ x: 10, y: -4, zoom: 0.75 });
    expect(loadViewport("g2")).toBeNull();
    localStorage.setItem("silklink:viewport:g3", "{roto");
    expect(loadViewport("g3")).toBeNull();
    localStorage.setItem("silklink:viewport:g4", JSON.stringify({ x: 1, y: 2, zoom: 0 }));
    expect(loadViewport("g4")).toBeNull();
  });
});

describe("ubicar un recuerdo nuevo (R-MR-10)", () => {
  const n = (id: string, x: number, y: number, date: string) => ({ id, x, y, date });

  it("el primero va al centro", () => {
    expect(placeNewNode("2024-01-01", [])).toEqual({ x: 0, y: 0 });
  });

  it("es determinístico y nunca queda a menos de GAP de otro nodo", () => {
    const nodes = [n("a", 0, 0, "2020-01-01"), n("b", 300, 0, "2024-05-01"), n("c", 0, 300, "2022-01-01")];
    const p = placeNewNode("2024-06-01", nodes);
    expect(placeNewNode("2024-06-01", nodes)).toEqual(p);
    for (const o of nodes) expect(Math.hypot(o.x - p.x, o.y - p.y)).toBeGreaterThanOrEqual(GAP);
  });

  it("el ancla es el de fecha más cercana", () => {
    const nodes = [n("a", 0, 0, "2020-01-01"), n("b", 300, 0, "2024-05-01")];
    expect(nearestByDate("2024-01-01", nodes)?.id).toBe("b");
    expect(nearestByDate("2019-01-01", nodes)?.id).toBe("a");
    expect(nearestByDate("2019-01-01", [])).toBeNull();
  });
});

describe("título del detalle", () => {
  it("separa la última palabra", () => {
    expect(splitLastWord("Viaje a Pucón")).toEqual(["Viaje a ", "Pucón"]);
    expect(splitLastWord("Pucón")).toEqual(["", "Pucón"]);
  });
});
