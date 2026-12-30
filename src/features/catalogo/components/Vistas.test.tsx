import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GroupItem } from "../queries";
import { leerVista } from "../vista";
import { ItemCard, type Autor, type CardMember } from "./ItemCard";
import { AgregadoPorFiltro, ItemMini, ListaTabla, VistaSelector } from "./Vistas";

// T-95: vistas Miniaturas, Detalles y Lista; quién agregó cada item y el filtro "Agregado por" a la vista.

const members: CardMember[] = [
  { userId: "ana", name: "Ana", avatarUrl: null, colorIndex: 0 },
  { userId: "beto", name: "Beto", avatarUrl: null, colorIndex: 1 },
];
const autores = new Map<string, Autor>(members.map((m) => [m.userId, { ...m, deactivated: false }]));

const entry = (id: string, title: string, addedBy: string, groupAvg: number | null = null): GroupItem => ({
  id,
  status: "pending",
  doneAt: null,
    updatedAt: 1,
  customImageUrl: null,
  item: { id: `ci-${id}`, source: "tmdb", externalId: id, mediaType: "movie", title, year: 2003, genres: ["Drama"], globalRating5: null, imageUrl: null },
  ratings: groupAvg === null ? [] : [{ userId: "beto", rating: groupAvg, custom: null }],
  groupAvg,
  myRating: null,
  myCustom: null,
  tags: [],
  addedBy,
});

const noop = vi.fn();
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("vista guardada", () => {
  it("sin nada guardado o con un valor raro, Miniaturas", () => {
    expect(leerVista()).toBe("miniaturas");
    localStorage.setItem("silklink:vista-catalogo", "mosaico");
    expect(leerVista()).toBe("miniaturas");
    localStorage.setItem("silklink:vista-catalogo", "lista");
    expect(leerVista()).toBe("lista");
  });
});

describe("VistaSelector", () => {
  it("marca la vista activa y avisa la elegida", () => {
    const onChange = vi.fn();
    render(<VistaSelector value="miniaturas" onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Miniaturas" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Lista" }));
    expect(onChange).toHaveBeenCalledWith("lista");
  });
});

describe("AgregadoPorFiltro", () => {
  it("Todos y un botón por integrante; tocar el activo lo quita", () => {
    const onChange = vi.fn();
    render(<AgregadoPorFiltro members={members} value="beto" onChange={onChange} />);
    const grupo = screen.getByRole("group", { name: "Agregado por" });
    expect(within(grupo).getByRole("button", { name: "Beto" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(grupo).getByRole("button", { name: "Ana" }));
    expect(onChange).toHaveBeenLastCalledWith("ana");
    fireEvent.click(within(grupo).getByRole("button", { name: "Beto" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    fireEvent.click(within(grupo).getByRole("button", { name: "Todos" }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe("quién lo agregó", () => {
  it("Miniatura: título a la ficha, promedio sin año, autor para el lector y el menú de estado", () => {
    render(
      <MemoryRouter>
        <ItemMini entry={entry("1", "Oldboy", "beto", 4.5)} autor={autores.get("beto") ?? null} onStatus={noop} onRemove={noop} onTags={noop} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Oldboy" }).getAttribute("href")).toBe("/item/ci-1");
    expect(screen.getByText("Promedio del grupo: 4,5 de 5")).toBeTruthy();
    expect(screen.queryByText("2003")).toBeNull();
    expect(screen.getByText("Agregado por", { exact: false }).textContent).toBe("Agregado por Beto");
    expect(screen.getByRole("button", { name: "Estado: Pendiente. Opciones de Oldboy" })).toBeTruthy();
  });

  it("Detalles: la tarjeta dice \"Agregado por {nombre}\"", () => {
    render(
      <MemoryRouter>
        <ItemCard entry={entry("1", "Oldboy", "ana")} autor={autores.get("ana") ?? null} members={members} meId="ana" onRate={noop} onStatus={noop} onRemove={noop} onTags={noop} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Agregado por", { exact: false }).textContent).toBe("Agregado por Ana");
  });

  it("Lista: una fila por item con quien lo agregó y el estado", () => {
    render(
      <MemoryRouter>
        <ListaTabla
          items={[entry("1", "Oldboy", "ana", 4), entry("2", "Valheim", "beto")]}
          tz="America/Santiago"
          members={members}
          meId="ana"
          autores={autores}
          onRate={noop}
          onStatus={noop}
          onRemove={noop}
          onTags={noop}
        />
      </MemoryRouter>,
    );
    const [, oldboy, valheim] = screen.getAllByRole("row");
    if (!oldboy || !valheim) throw new Error("faltan filas");
    expect(within(oldboy).getByText("Ana")).toBeTruthy();
    expect(within(valheim).getByText("Beto")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Agregado por" })).toBeTruthy();
    expect(within(oldboy).getByRole("button", { name: "Estado: Pendiente. Cambiar estado de Oldboy" })).toBeTruthy();
  });
});
