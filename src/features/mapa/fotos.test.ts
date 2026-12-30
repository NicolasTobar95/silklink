import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { withKnownThumbs } from "./fotos";
import type { Photo } from "./queries";

const foto = (id: string, position: number, thumbUrl: string | null): Photo => ({ id, memoryId: "m", thumbUrl, width: 400, height: 300, position });

describe("withKnownThumbs (T-53)", () => {
  it("la nueva portada toma la miniatura que ya pidió el detalle", () => {
    const qc = new QueryClient();
    qc.setQueryData(["group", "g", "fotos", "thumb", ["b", "c"]], { b: "url-b", c: "url-c" });
    qc.setQueryData(["group", "otro", "fotos", "thumb", ["d"]], { d: "url-d" });
    const fotos = [foto("b", 0, null), foto("a", 1, "url-a"), foto("d", 2, null)];
    expect(withKnownThumbs(qc, "g", fotos).map((p) => p.thumbUrl)).toEqual(["url-b", "url-a", null]);
  });

  it("sin miniaturas pendientes devuelve la misma lista", () => {
    const fotos = [foto("a", 0, "url-a")];
    expect(withKnownThumbs(new QueryClient(), "g", fotos)).toBe(fotos);
  });
});
