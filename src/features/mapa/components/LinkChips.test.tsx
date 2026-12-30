import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GroupItemsResponse } from "@shared/api";
import { qk } from "@/lib/query";
import { LinksEditor } from "./LinkChips";

// Tarea 3.8: el buscador de vínculos muestra póster y año, y ofrece "Agregar algo nuevo a la lista" (D3).

type GI = GroupItemsResponse["items"][number];
const gi = (id: string, title: string, year: number | null): GI => ({
  id,
  status: "pending",
  doneAt: null,
    updatedAt: 1,
  customImageUrl: null,
  item: { id: `ci-${id}`, source: "manual", externalId: "", mediaType: "movie", title, year, genres: [], globalRating5: null, imageUrl: null },
  ratings: [],
  groupAvg: null,
  myRating: null,
  myCustom: null,
  tags: [],
  addedBy: "u1",
});

function editor(links: Parameters<typeof LinksEditor>[0]["links"] = []) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(qk.catalog("g-1"), { items: [gi("a", "Superman", 1978), gi("b", "Dark", null)] });
  const onChange = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <LinksEditor groupId="g-1" links={links} onChange={onChange} onSurface={false} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Agregar" }));
  return onChange;
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("buscador de vínculos", () => {
  it("cada item de la lista con su póster y año, sin los ya vinculados", () => {
    editor([{ kind: "item", groupItemId: "b", title: "Dark", mediaType: "movie" }]);
    const option = screen.getByRole("button", { name: /Superman/ });
    expect(option.textContent).toContain("· 1978");
    expect(option.querySelector('[aria-label="Póster de Superman"]')).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Dark/ })).toBeNull();
  });

  it("vincular un item de la lista", () => {
    const onChange = editor();
    fireEvent.click(screen.getByRole("button", { name: /Superman/ }));
    expect(onChange).toHaveBeenCalledWith([{ kind: "item", groupItemId: "a", title: "Superman", mediaType: "movie" }]);
  });

  it("\"Agregar algo nuevo a la lista\" abre el buscador del catálogo con la lista del grupo", () => {
    editor();
    fireEvent.click(screen.getByRole("button", { name: "Agregar algo nuevo a la lista" }));
    expect(screen.getByRole("dialog", { name: "Agregar" })).toBeTruthy();
  });
});
