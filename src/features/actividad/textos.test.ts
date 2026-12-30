import { describe, expect, it, vi } from "vitest";
import { destino, textoActividad, type Actividad } from "./textos";

const base: Actividad = {
  id: 1,
  action: "memory.created",
  entityType: "memory",
  actor: { userId: "u", displayName: "Vera" },
  title: "Viaje a Pucón",
  other: null,
  count: null,
  status: null,
  mediaType: null,
  createdAt: 0,
  linkable: true,
  targetId: "m1",
};
const a = (p: Partial<Actividad>): Actividad => ({ ...base, ...p });

describe("textos de actividad (F6)", () => {
  it.each([
    ["memory.created", "agregó el recuerdo"],
    ["memory.updated", "editó el recuerdo"],
    ["memory.deleted", "borró el recuerdo"],
    ["memory.restored", "restauró el recuerdo"],
    ["group_item.created", "agregó a la lista"],
    ["plan.created", "propuso el plan"],
    ["plan.converted", "convirtió en recuerdo el plan"],
  ])("%s → %s {título}", (action, what) => {
    expect(textoActividad(a({ action }))).toEqual({ what, target: "Viaje a Pucón" });
  });

  it("edge.created: conectó {A} con {B}", () => {
    expect(textoActividad(a({ action: "edge.created", entityType: "edge", title: "Primer depto", other: "Viaje a Pucón" }))).toEqual({
      what: "conectó",
      target: "Primer depto con Viaje a Pucón",
    });
  });

  it("photo.created: agregó {n} fotos a (y 1 foto en singular)", () => {
    expect(textoActividad(a({ action: "photo.created", count: 3, title: "Año nuevo en Valpo" }))).toEqual({ what: "agregó 3 fotos a", target: "Año nuevo en Valpo" });
    expect(textoActividad(a({ action: "photo.created", count: 1 }))?.what).toBe("agregó 1 foto a");
  });

  it("group_item.status: marcó como {estado} según el tipo", () => {
    expect(textoActividad(a({ action: "group_item.status", entityType: "group_item", status: "done", mediaType: "movie", title: "Perfect Days" }))).toEqual({
      what: "marcó como vista",
      target: "Perfect Days",
    });
    expect(textoActividad(a({ action: "group_item.status", status: "in_progress", mediaType: "game" }))?.what).toBe("marcó como jugando");
    expect(textoActividad(a({ action: "group_item.status", status: null }))).toBeNull();
  });

  it("member.joined y member.left no tienen objeto", () => {
    expect(textoActividad(a({ action: "member.joined", entityType: "member" }))).toEqual({ what: "se unió al grupo", target: null });
    expect(textoActividad(a({ action: "member.left", entityType: "member" }))).toEqual({ what: "salió del grupo", target: null });
  });

  it("una acción desconocida no se muestra", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(textoActividad(a({ action: "group_item.deleted" }))).toBeNull();
    expect(textoActividad(a({ action: "member.removed" }))).toBeNull();
    warn.mockRestore();
  });

  it("destino: recuerdo, hilo, item y plan; nada si ya no está activo", () => {
    expect(destino(a({}), "g")).toBe("/g/g/mapa?r=m1");
    expect(destino(a({ entityType: "edge", targetId: "ma" }), "g")).toBe("/g/g/mapa?r=ma");
    expect(destino(a({ entityType: "group_item", targetId: "ci" }), "g")).toBe("/item/ci");
    expect(destino(a({ entityType: "plan", targetId: "p" }), "g")).toBe("/g/g/planes/p");
    expect(destino(a({ linkable: false, targetId: null }), "g")).toBeNull();
    expect(destino(a({ entityType: "member", targetId: null, linkable: false }), "g")).toBeNull();
  });
});
