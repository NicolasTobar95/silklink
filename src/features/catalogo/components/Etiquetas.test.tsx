import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EtiquetaChips, etiquetasDe } from "./Etiquetas";

const tag = (label: string) => ({ id: label, label });

describe("Etiquetas del grupo (R-CA-31)", () => {
  it("la tarjeta muestra hasta `max` etiquetas y cuenta el resto", () => {
    render(<EtiquetaChips tags={["SOLOS", "Remote Play", "4 jugadores", "Survival", "Steam"].map(tag)} max={4} />);
    const lista = screen.getByRole("list", { name: "Etiquetas" });
    expect(lista.textContent).toContain("# SOLOS");
    expect(lista.textContent).not.toContain("Steam");
    expect(screen.getByLabelText("y 1 más").textContent).toBe("+1");
  });

  it("sin etiquetas no dibuja nada", () => {
    const { container } = render(<EtiquetaChips tags={[]} />);
    expect(container.textContent).toBe("");
  });

  it("las sugerencias salen de la lista, sin repetir mayúsculas y por nombre", () => {
    expect(etiquetasDe([{ tags: [tag("SOLOS"), tag("Survival")] }, { tags: [tag("solos"), tag("Remote Play")] }])).toEqual(["Remote Play", "SOLOS", "Survival"]);
  });
});
