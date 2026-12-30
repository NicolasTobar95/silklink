// Textos de notificaciones (R-PN-13..15) en la zona de cada destinatario, con un cambio de horario.
import { describe, expect, it } from "vitest";
import { cityOf, localToUtc } from "./fechas";
import { textoPlanNuevo, textoPrueba, textoRecordatorio, textoRecuerdoNuevo } from "./textos-notificaciones";

const plan = { groupId: "g1", groupName: "Ana y Beto", planId: "p1", title: "Cine" };

describe("textoRecordatorio (R-PN-13)", () => {
  // Sábado 4 de octubre de 2025, 21:00 en Santiago (UTC-3) = 00:00 UTC del domingo
  const startsAt = localToUtc("2025-10-04", "21:00", "America/Santiago");

  it("mismo día local → hoy", () => {
    const now = localToUtc("2025-10-04", "20:00", "America/Santiago");
    expect(textoRecordatorio({ ...plan, startsAt }, now, "America/Santiago")).toEqual({
      title: "Cine",
      body: "Ana y Beto · hoy a las 21:00",
      url: "/g/g1/planes/p1",
      tag: "plan:p1",
    });
  });

  it("día siguiente → mañana", () => {
    const now = localToUtc("2025-10-03", "21:00", "America/Santiago");
    expect(textoRecordatorio({ ...plan, startsAt }, now, "America/Santiago").body).toBe("Ana y Beto · mañana a las 21:00");
  });

  it("otro día → fecha completa", () => {
    const now = localToUtc("2025-09-27", "21:00", "America/Santiago");
    expect(textoRecordatorio({ ...plan, startsAt }, now, "America/Santiago").body).toBe("Ana y Beto · sábado 4 de octubre a las 21:00");
  });

  it("en Madrid el mismo instante es otro día y otra hora", () => {
    const now = localToUtc("2025-10-04", "22:00", "Europe/Madrid");
    // 00:00 UTC del 5 = 02:00 del domingo en Madrid (UTC+2)
    expect(textoRecordatorio({ ...plan, startsAt }, now, "Europe/Madrid").body).toBe("Ana y Beto · mañana a las 02:00");
  });

  it("cruzando el cambio de horario se usa la hora local correcta", () => {
    // Chile adelanta la hora el 7 de septiembre de 2025 (UTC-4 → UTC-3)
    const antes = localToUtc("2025-09-06", "12:00", "America/Santiago");
    const despues = localToUtc("2025-09-07", "12:00", "America/Santiago");
    expect(despues - antes).toBe(23 * 3600_000);
    expect(textoRecordatorio({ ...plan, startsAt: despues }, antes, "America/Santiago").body).toBe("Ana y Beto · mañana a las 12:00");
    // Madrid atrasa la hora el 26 de octubre de 2025
    const madrid = localToUtc("2025-10-26", "21:00", "Europe/Madrid");
    expect(textoRecordatorio({ ...plan, startsAt: madrid }, localToUtc("2025-10-25", "21:00", "Europe/Madrid"), "Europe/Madrid").body).toBe(
      "Ana y Beto · mañana a las 21:00",
    );
  });
});

describe("otros textos (R-PN-14, R-PN-15)", () => {
  it("nuevo plan con la fecha en la zona de quien lo recibe", () => {
    const startsAt = localToUtc("2025-10-04", "21:00", "America/Santiago");
    const now = localToUtc("2025-10-01", "10:00", "America/Santiago");
    expect(textoPlanNuevo({ ...plan, startsAt, autor: "Ana" }, now, "Europe/Madrid")).toEqual({
      title: "Ana propuso: Cine",
      body: "Ana y Beto · domingo 5 de octubre a las 02:00",
      url: "/g/g1/planes/p1",
      tag: "plan:p1",
    });
  });

  it("nuevo recuerdo abre el mapa en ese recuerdo", () => {
    expect(textoRecuerdoNuevo({ groupId: "g1", groupName: "Ana y Beto", memoryId: "m1", title: "Pucón", autor: "Beto" })).toEqual({
      title: "Beto agregó un recuerdo: Pucón",
      body: "Ana y Beto",
      url: "/g/g1/mapa?r=m1",
      tag: null,
    });
  });

  it("prueba", () => {
    expect(textoPrueba().title).toBe("Las notificaciones funcionan");
  });

  it("ciudad de la zona horaria", () => {
    expect(cityOf("America/Santiago")).toBe("Santiago");
    expect(cityOf("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
  });
});
