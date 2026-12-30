import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ItemDetailResponse, MeResponse } from "@shared/api";
import { qk } from "@/lib/query";
import { Ficha } from "./Ficha";

// D2: nota, estado de biblioteca (tocar el activo lo desmarca), grupos con su promedio y "Llevar a otro grupo"
// solo si queda algún grupo sin el item.

const detalle = (mine: Partial<ItemDetailResponse["mine"]> = {}): ItemDetailResponse => ({
  item: {
    id: "ci-1",
    source: "tmdb",
    externalId: "1924",
    mediaType: "movie",
    title: "Superman",
    year: 1978,
    genres: ["Ciencia ficción", "Acción", "Aventura"],
    globalRating5: 3.6,
    imageUrl: null,
    originalTitle: null,
    overview: "Un niño llega a la Tierra.",
    imageOptions: [],
  },
  mine: { inLibrary: true, status: "in_progress", notes: "La vimos en el cine", rating: 4.5, ratingCustom: null, seasons: [], customImageUrl: null, ...mine },
  groups: [{ groupId: "g-1", groupName: "Ana & Beto", groupItemId: "gi-1", status: "done", groupAvg: 4.3, doneAt: null }],
});

const me = (groups: string[]): MeResponse =>
  ({
    user: { id: "ana", email: "ana@silklink.test" },
    profile: { displayName: "Ana" },
    groups: groups.map((id, i) => ({ id, name: `Grupo ${i + 1}`, kind: "group", role: "member", lastActivityAt: 0 })),
  }) as unknown as MeResponse;

function ficha(data: ItemDetailResponse, groups = ["g-1"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(qk.item("ci-1"), data);
  qc.setQueryData(qk.me, me(groups));
  // Tras guardar se vuelve a pedir la ficha: el GET devuelve lo que quedó en la caché (lo optimista)
  vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) =>
    Promise.resolve(Response.json(init?.method && init.method !== "GET" ? { ok: true } : qc.getQueryData(qk.item("ci-1")))),
  );
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Ficha catalogItemId="ci-1" variant="page" onClose={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return qc;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Ficha del item", () => {
  it("muestra cabecera, mi nota, mi estado, el grupo y las notas privadas", () => {
    ficha(detalle());
    expect(screen.getByRole("heading", { level: 1, name: "Superman" })).toBeTruthy();
    expect(screen.getByText("1978")).toBeTruthy();
    // Géneros como etiquetas de color (T-69)
    const generos = screen.getByRole("list", { name: "Géneros" });
    expect(generos.textContent).toBe("Ciencia ficciónAcciónAventura");
    expect(screen.getByText("Acción").className).toContain("bg-genre-accion");
    expect(screen.getByRole("slider", { name: "Tu nota" }).getAttribute("aria-valuenow")).toBe("4.5");
    expect(screen.getByText("Tu nota se ve en todos tus grupos que tengan esta peli.")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Viendo" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("link", { name: /Ana & Beto/ }).getAttribute("href")).toBe("/g/g-1/catalogo?tipo=movie");
    expect(screen.getByLabelText("Notas privadas")).toHaveProperty("value", "La vimos en el cine");
    // Ya está en el único grupo: no hay a dónde llevarlo
    expect(screen.queryByRole("button", { name: "Llevar a otro grupo" })).toBeNull();
  });

  it("tocar el estado activo lo deja sin estado", async () => {
    ficha(detalle());
    fireEvent.click(screen.getByRole("radio", { name: "Viendo" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "Viendo" }).getAttribute("aria-checked")).toBe("false"));
    const body = vi.mocked(fetch).mock.calls.find((c) => c[1]?.method === "PUT")?.[1]?.body;
    expect(JSON.parse(String(body))).toEqual({ status: null });
  });

  it("sin nota no hay Quitar; con otro grupo libre aparece Llevar a otro grupo", () => {
    ficha(detalle({ rating: null, inLibrary: false, status: null, notes: null }), ["g-1", "g-2"]);
    expect(screen.queryByRole("button", { name: "Quitar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Más acciones" })).toBeNull();
    expect(screen.getByRole("button", { name: "Llevar a otro grupo" })).toBeTruthy();
  });
});
