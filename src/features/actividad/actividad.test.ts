import { describe, expect, it } from "vitest";
import { etiquetaDia, horaActividad, porDia } from "./actividad";

const TZ = "America/Santiago";
// Martes 4 de noviembre de 2025, 15:00 en Santiago (UTC-3)
const NOW = Date.UTC(2025, 10, 4, 18, 0);
const H = 3_600_000;

describe("actividad por día en la zona del perfil (F6)", () => {
  it("Hoy, Ayer y la fecha con el día de la semana (con año si no es el actual)", () => {
    expect(etiquetaDia(NOW - 2 * H, TZ, NOW)).toBe("Hoy");
    expect(etiquetaDia(NOW - 20 * H, TZ, NOW)).toBe("Ayer");
    expect(etiquetaDia(NOW - 3 * 24 * H, TZ, NOW)).toBe("Sábado 1 de noviembre");
    expect(etiquetaDia(Date.UTC(2024, 1, 14, 15), TZ, NOW)).toBe("Miércoles 14 de febrero de 2024");
  });

  it("el corte de día es el de la zona del perfil, no UTC", () => {
    // 02:00 UTC del 4 de noviembre = 23:00 del 3 en Santiago
    expect(etiquetaDia(Date.UTC(2025, 10, 4, 2), TZ, NOW)).toBe("Ayer");
    expect(etiquetaDia(Date.UTC(2025, 10, 4, 2), "UTC", NOW)).toBe("Hoy");
  });

  it("agrupa filas consecutivas del mismo día manteniendo el orden", () => {
    const rows = [NOW - H, NOW - 2 * H, NOW - 22 * H, NOW - 23 * H, NOW - 50 * H].map((createdAt, id) => ({ id, createdAt }));
    const dias = porDia(rows, TZ, NOW);
    expect(dias.map((d) => [d.label, d.items.map((r) => r.id)])).toEqual([
      ["Hoy", [0, 1]],
      ["Ayer", [2, 3]],
      ["Domingo 2 de noviembre", [4]],
    ]);
  });

  it("hora relativa hoy y hora local los otros días", () => {
    expect(horaActividad(NOW - 20_000, TZ, NOW)).toBe("recién");
    expect(horaActividad(NOW - 12 * 60_000, TZ, NOW)).toBe("hace 12 min");
    expect(horaActividad(NOW - 3 * H, TZ, NOW)).toBe("hace 3 h");
    expect(horaActividad(NOW - 20 * H, TZ, NOW)).toBe("19:00");
  });
});
