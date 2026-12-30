import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GroupAverage, RatingChip, StarRating } from "./StarRating";

// sistema-visual.md §7.16. jsdom no mide: cada estrella recibe una caja de 44 px con 4 px entre ellas.
const SIZE = 44;
const GAP = 4;

function medirEstrellas(container: HTMLElement) {
  container.querySelectorAll<HTMLElement>("[data-star]").forEach((el) => {
    const left = (Number(el.dataset.star) - 1) * (SIZE + GAP);
    el.getBoundingClientRect = () => ({ left, right: left + SIZE, width: SIZE, top: 0, bottom: SIZE, height: SIZE, x: left, y: 0, toJSON: () => ({}) });
  });
}

/** Toque (bajar y soltar) en una posición x */
function tocar(slider: HTMLElement, x: number) {
  fireEvent.pointerDown(slider, { clientX: x, button: 0, pointerId: 1 });
  fireEvent.pointerUp(slider, { clientX: x, button: 0, pointerId: 1 });
}

afterEach(cleanup);

describe("StarRating", () => {
  it("tocar la mitad izquierda de la 4.ª estrella = 3,5; la derecha = 4", () => {
    const onChange = vi.fn();
    const { container } = render(<StarRating value={null} onChange={onChange} label="Tu nota" />);
    medirEstrellas(container);
    const slider = screen.getByRole("slider", { name: "Tu nota" });
    const cuarta = 3 * (SIZE + GAP);
    tocar(slider, cuarta + 10);
    expect(onChange).toHaveBeenLastCalledWith(3.5);
    tocar(slider, cuarta + 30);
    expect(onChange).toHaveBeenLastCalledWith(4);
  });

  it("arrastrar ajusta en pasos de 0,5 y guarda una sola vez al soltar", () => {
    const onChange = vi.fn();
    const { container } = render(<StarRating value={2} onChange={onChange} label="Tu nota" />);
    medirEstrellas(container);
    const slider = screen.getByRole("slider");
    fireEvent.pointerDown(slider, { clientX: 10, button: 0, pointerId: 1 });
    fireEvent.pointerMove(slider, { clientX: 2 * (SIZE + GAP) + 10, pointerId: 1 });
    expect(slider.getAttribute("aria-valuenow")).toBe("2.5");
    fireEvent.pointerMove(slider, { clientX: 500, pointerId: 1 });
    expect(slider.getAttribute("aria-valuetext")).toBe("5 de 5 estrellas");
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(slider, { clientX: 500, pointerId: 1 });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(5);
  });

  it("teclado: flechas ±0,5, Inicio y Fin, sin pasarse de 0,5 a 5", () => {
    const onChange = vi.fn();
    const { rerender } = render(<StarRating value={4.5} onChange={onChange} label="Tu nota" />);
    const slider = screen.getByRole("slider");
    expect(slider.getAttribute("aria-valuemin")).toBe("0.5");
    expect(slider.getAttribute("aria-valuemax")).toBe("5");
    expect(slider.getAttribute("aria-valuetext")).toBe("4,5 de 5 estrellas");
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith(5);
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith(4);
    fireEvent.keyDown(slider, { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith(0.5);

    rerender(<StarRating value={5} onChange={onChange} label="Tu nota" />);
    onChange.mockClear();
    fireEvent.keyDown(slider, { key: "ArrowUp" });
    fireEvent.keyDown(slider, { key: "End" });
    expect(onChange).not.toHaveBeenCalled();

    rerender(<StarRating value={null} onChange={onChange} label="Tu nota" />);
    expect(slider.getAttribute("aria-valuenow")).toBeNull();
    expect(slider.getAttribute("aria-valuetext")).toBe("Sin nota");
    fireEvent.keyDown(slider, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith(0.5);
  });

  it("deshabilitada no cambia", () => {
    const onChange = vi.fn();
    const { container } = render(<StarRating value={3} onChange={onChange} label="Tu nota" disabled />);
    medirEstrellas(container);
    const slider = screen.getByRole("slider");
    tocar(slider, 10);
    fireEvent.keyDown(slider, { key: "End" });
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("chips de nota", () => {
  it("RatingChip con y sin nota, y promedio del grupo", () => {
    render(
      <>
        <RatingChip name="Vera" colorIndex={1} rating={4.5} />
        <RatingChip name="Noa" colorIndex={0} rating={null} />
        <GroupAverage value={4.3} />
      </>,
    );
    expect(screen.getByRole("img", { name: "Vera: 4,5 de 5 estrellas" }).textContent).toContain("4,5");
    expect(screen.getByRole("img", { name: "Noa: sin evaluar" }).textContent).toContain("n/a");
    expect(screen.getByRole("img", { name: "Promedio del grupo: 4,3 de 5 estrellas" }).textContent).toBe("Juntos 4,3 ★");
  });
});
