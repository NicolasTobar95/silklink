import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { promedio } from "../mutations";
import type { GroupItem } from "../queries";
import { ItemCard, type CardMember } from "./ItemCard";

// D1 / R-CA-18: una nota por integrante activo, "sin evaluar" si no tiene, y "Juntos" solo si hay notas.

const members: CardMember[] = [
  { userId: "ana", name: "Ana", avatarUrl: null, colorIndex: 0 },
  { userId: "beto", name: "Beto", avatarUrl: null, colorIndex: 1 },
];

function entry(ratings: GroupItem["ratings"], groupAvg: number | null, myRating = ratings.find((r) => r.userId === "ana")?.rating ?? null): GroupItem {
  return {
    id: "gi-1",
    status: "pending",
    doneAt: null,
    updatedAt: 1,
    customImageUrl: null,
    item: { id: "ci-1", source: "tmdb", externalId: "1924", mediaType: "movie", title: "Superman", year: 1978, genres: ["Acción"], globalRating5: 3.6, imageUrl: null },
    ratings,
    groupAvg,
    myRating,
    myCustom: null,
    tags: [],
    addedBy: "ana",
  };
}

const noop = vi.fn();
const onRate = vi.fn();
const tarjeta = (e: GroupItem) => render(
    <MemoryRouter>
      <ItemCard entry={e} members={members} meId="ana" onRate={onRate} onStatus={noop} onRemove={noop} onTags={noop} />
    </MemoryRouter>,
  );

afterEach(cleanup);

describe("ItemCard con notas", () => {
  it("sin notas: los dos sin evaluar, sin \"Juntos\", con la nota global", () => {
    tarjeta(entry([], null));
    expect(screen.getByRole("button", { name: "Tu nota de Superman: sin evaluar. Evaluar" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Beto: sin evaluar" })).toBeTruthy();
    expect(screen.queryByText(/Juntos/)).toBeNull();
    // T-99: sin promedio se ven las 5 estrellas vacías
    expect(screen.getByRole("img", { name: "Promedio del grupo: sin evaluar" })).toBeTruthy();
    expect(screen.getByText("3,6 mundial")).toBeTruthy();
  });

  it("el título lleva a la ficha", () => {
    tarjeta(entry([], null));
    expect(screen.getByRole("link", { name: "Superman" }).getAttribute("href")).toBe("/item/ci-1");
  });

  it("con notas: la mía es un botón, la otra un chip y aparece el promedio", () => {
    tarjeta(entry([{ userId: "beto", rating: 4, custom: null }, { userId: "ana", rating: 4.5, custom: null }], 4.3));
    expect(screen.getByRole("button", { name: "Tu nota de Superman: 4,5 de 5 estrellas. Evaluar" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Beto: 4 de 5 estrellas" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Promedio del grupo: 4,3 de 5 estrellas" })).toBeTruthy();
  });

  it("R-CA-26: mi nota previa que el grupo no ve dice \"sin evaluar\" y \"Mostrarla\" la vuelve a guardar", () => {
    tarjeta(entry([], null, 3.5));
    fireEvent.click(screen.getByRole("button", { name: "Tu nota de Superman: sin evaluar. Evaluar" }));
    expect(screen.getByText("Tu nota todavía no se ve en este grupo")).toBeTruthy();
    expect(screen.getByRole("slider", { name: "Tu nota de Superman" }).getAttribute("aria-valuenow")).toBe("3.5");
    fireEvent.click(screen.getByRole("button", { name: "Mostrarla" }));
    expect(onRate).toHaveBeenCalledWith(3.5);
  });
});

describe("promedio (optimista, igual que el Worker)", () => {
  it("un decimal y null sin notas", () => {
    expect(promedio([])).toBeNull();
    expect(promedio([{ rating: 4 }, { rating: 4.5 }])).toBe(4.3);
    expect(promedio([{ rating: 3.5 }, { rating: 4 }, { rating: 5 }])).toBe(4.2);
  });
});
