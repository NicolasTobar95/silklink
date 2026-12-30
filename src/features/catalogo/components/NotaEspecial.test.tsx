import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FueraDeEscala, leerNumero, Temporadas } from "./NotaEspecial";

describe("leerNumero (R-CA-27)", () => {
  it("acepta enteros, negativos y un decimal con coma o punto", () => {
    expect(leerNumero("10")).toBe(10);
    expect(leerNumero(" -10 ")).toBe(-10);
    expect(leerNumero("−10")).toBe(-10);
    expect(leerNumero("4,9")).toBe(4.9);
    expect(leerNumero("100")).toBe(100);
  });

  it("rechaza texto, dos decimales y números fuera de −1000..1000", () => {
    for (const malo of ["", "diez", "4,33", "1001", "-1000.5", "1e3"]) expect(leerNumero(malo), malo).toBeNull();
  });
});

describe("FueraDeEscala", () => {
  it("abre el campo, valida y guarda el número", () => {
    const onSave = vi.fn();
    render(<FueraDeEscala custom={null} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: "Nota fuera de escala" }));
    const campo = screen.getByLabelText("Tu número");
    fireEvent.change(campo, { target: { value: "4,33" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(screen.getByText("Escribe un número de −1000 a 1000, con un decimal como máximo.")).toBeTruthy();
    fireEvent.change(campo, { target: { value: "10" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSave).toHaveBeenCalledWith(10);
  });

  it("con nota especial explica cuánto cuenta en los promedios", () => {
    render(<FueraDeEscala custom={-10} onSave={vi.fn()} />);
    expect(screen.getByText("Fuera de escala: cuenta como 0,5 en los promedios.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cambiar número" })).toBeTruthy();
  });
});

describe("Temporadas (R-CA-28)", () => {
  it("muestra mis temporadas y agrega la siguiente sin nota", () => {
    const onRate = vi.fn();
    render(<Temporadas seasons={[{ season: 1, rating: 4 }]} onRate={onRate} />);
    expect(screen.getByRole("slider", { name: "Temporada 1" }).getAttribute("aria-valuenow")).toBe("4");
    fireEvent.click(screen.getByRole("button", { name: "Agregar temporada" }));
    const t2 = screen.getByRole("slider", { name: "Temporada 2" });
    expect(t2.getAttribute("aria-valuenow")).toBeNull();
    // Mientras la nueva no tenga nota no se agrega otra
    expect(screen.queryByRole("button", { name: "Agregar temporada" })).toBeNull();
    fireEvent.keyDown(t2, { key: "End" });
    expect(onRate).toHaveBeenCalledWith(2, 5);
    fireEvent.click(screen.getByRole("button", { name: "Quitar la nota de la temporada 1" }));
    expect(onRate).toHaveBeenCalledWith(1, null);
  });
});
